"use client";

import { useState, useEffect } from "react";
import { Download, Search, CheckCircle2, Lock, ArrowLeft, ChevronDown, GraduationCap, RefreshCw } from "lucide-react";
import { DashboardSidebar } from "@/components/aureo/dashboard-sidebar";
import { SI50_CLASSES } from "@/lib/si-classes";
import { MOODLE_STUDENTS_BY_CLASS, LMS_ALPRO_METADATA, MoodleStudentGrade } from "@/data/moodle-alpro-students";
import { getAssistantCodeForStudent } from "@/data/alpro-schedule-plotting";
import { getAssistantByCode, ALPRO_ASSISTANTS } from "@/data/assistants-roster";
import { fetchStudentGradesFromDb, upsertStudentGradeToDb } from "@/lib/supabase/practicum-db";
import Link from "next/link";

interface GradeRow {
  nim: string;
  name: string;
  warmingUp: string;
  preTest: string;
  practice: string;
  jurnal: string;
  postTest: string;
  status: "saved" | "saving" | "error" | "idle";
  assistantCode?: string;
  group?: string;
  enrollLms?: "SUDAH" | "BELUM" | "";
  absensi?: string;
}

// Convert Moodle student data to GradeRow
const getStudentsByClassCode = (classCode: string, emptyScores = false): GradeRow[] => {
  const students = MOODLE_STUDENTS_BY_CLASS[classCode] || [];
  return students.map((s) => ({
    nim: s.nim,
    name: s.name,
    warmingUp: !emptyScores && s.warmingUp !== null && s.warmingUp !== undefined ? s.warmingUp.toString() : "",
    preTest: !emptyScores && s.preTest !== null && s.preTest !== undefined ? s.preTest.toString() : "",
    practice: !emptyScores && s.practice !== null && s.practice !== undefined ? s.practice.toString() : "",
    jurnal: !emptyScores && s.jurnal !== null && s.jurnal !== undefined ? s.jurnal.toString() : "",
    postTest: !emptyScores && s.postTest !== null && s.postTest !== undefined ? s.postTest.toString() : "",
    status: "idle",
    assistantCode: s.assistantCode,
    group: s.group,
    enrollLms: s.enrollLms || "",
    absensi: s.absensi || "",
  }));
};

export default function GradingDashboard() {
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [selectedModul, setSelectedModul] = useState<1 | 2 | 3>(1);
  const [selectedClass, setSelectedClass] = useState("SI5001");
  const [modulDataStore, setModulDataStore] = useState<
    Record<1 | 2 | 3, Record<string, GradeRow[]>>
  >({
    1: { SI5001: getStudentsByClassCode("SI5001", false) },
    2: { SI5001: getStudentsByClassCode("SI5001", true) },
    3: { SI5001: getStudentsByClassCode("SI5001", true) },
  });
  const [locked, setLocked] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);

  useEffect(() => {
    fetchStudentGradesFromDb().then((rows) => {
      if (!rows || rows.length === 0) return;
      setModulDataStore((prev) => {
        const next: Record<1 | 2 | 3, Record<string, GradeRow[]>> = {
          1: { ...prev[1] },
          2: { ...prev[2] },
          3: { ...prev[3] },
        };
        for (const r of rows) {
          const m = (r.modul === 2 ? 2 : r.modul === 3 ? 3 : 1) as 1 | 2 | 3;
          const list = [
            ...(next[m][r.classCode] || getStudentsByClassCode(r.classCode, m !== 1)),
          ];
          const i = list.findIndex((s) => s.nim === r.nim);
          if (i >= 0) {
            list[i] = {
              ...list[i],
              enrollLms: r.enrollLms ?? list[i].enrollLms,
              absensi: r.absensi ?? list[i].absensi,
              warmingUp: m === 1 ? r.warmingUp || list[i].warmingUp : r.warmingUp,
              preTest: m === 1 ? r.preTest || list[i].preTest : r.preTest,
              practice: m === 1 ? r.practice || list[i].practice : r.practice,
              jurnal: m === 1 ? r.jurnal || list[i].jurnal : r.jurnal,
              postTest: m === 1 ? r.postTest || list[i].postTest : r.postTest,
            };
            next[m][r.classCode] = list;
          }
        }
        return next;
      });
    });
  }, []);

  const handleSyncLMS = async () => {
    setIsSyncing(true);
    setSyncStatus(`Menarik nilai Modul ${selectedModul} dari LMS...`);
    try {
      const rawStoredToken =
        typeof window !== "undefined" ? localStorage.getItem("EDM_LMS_TOKEN") || undefined : undefined;
      const storedToken =
        rawStoredToken === "fc6d5658f31cb68d90907134703b5694" ? undefined : rawStoredToken;
      const res = await fetch("/api/lms/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classCode: selectedClass,
          modul: selectedModul,
          token: storedToken,
        }),
      });
      const data = await res.json();
      if (data.success && data.updatedGrades && data.updatedGrades[selectedClass]) {
        const incomingRows: any[] = data.updatedGrades[selectedClass];
        const byNim = new Map(incomingRows.map((r) => [String(r.nim).trim(), r]));
        setModulDataStore((prev) => {
          const baseList =
            prev[selectedModul][selectedClass] ||
            getStudentsByClassCode(selectedClass, selectedModul !== 1);
          const merged = baseList.map((row) => {
            const inc = byNim.get(String(row.nim).trim());
            if (!inc) return row;
            return {
              ...row,
              enrollLms: inc.enrollLms || row.enrollLms,
              warmingUp: inc.warmingUp ?? row.warmingUp,
              preTest: inc.preTest ?? row.preTest,
              practice:
                selectedModul === 2
                  ? inc.practice !== "" && inc.practice !== undefined
                    ? inc.practice
                    : row.practice
                  : inc.practice ?? row.practice,
              jurnal: inc.jurnal ?? row.jurnal,
              postTest: inc.postTest ?? row.postTest,
              status: "saved" as const,
            };
          });
          return {
            ...prev,
            [selectedModul]: {
              ...prev[selectedModul],
              [selectedClass]: merged,
            },
          };
        });
        setSyncStatus(`✓ Modul ${selectedModul} berhasil disinkronkan`);
        setTimeout(() => setSyncStatus(null), 3500);
      } else {
        setSyncStatus(data.error || "Gagal sinkronisasi");
      }
    } catch (e) {
      setSyncStatus("Koneksi gagal");
    } finally {
      setIsSyncing(false);
    }
  };

  const currentGrades =
    modulDataStore[selectedModul][selectedClass] ||
    getStudentsByClassCode(selectedClass, selectedModul !== 1);

  const handleClassChange = (newCode: string) => {
    setSelectedClass(newCode);
    setModulDataStore((prev) => {
      if (prev[selectedModul][newCode]) return prev;
      return {
        ...prev,
        [selectedModul]: {
          ...prev[selectedModul],
          [newCode]: getStudentsByClassCode(newCode, selectedModul !== 1),
        },
      };
    });
  };

  const calcFinal = (
    wu: string,
    pre: string,
    prac: string,
    jur: string,
    post: string,
    modul: 1 | 2 | 3 = selectedModul
  ) => {
    if (modul === 2) {
      const mtA = parseFloat(wu) || 0;
      const mtB = parseFloat(pre) || 0;
      // Modul 2: MT A (50%) + MT B (50%), Remedial (prac) tidak dikalkulasikan
      const avg = Math.round(((mtA + mtB) / 2 + Number.EPSILON) * 100) / 100;
      return avg.toFixed(2);
    }
    const vWU = parseFloat(wu) || 0;
    const vPre = parseFloat(pre) || 0;
    const vPrac = parseFloat(prac) || 0;
    const vJur = parseFloat(jur) || 0;
    const vPost = parseFloat(post) || 0;

    // Aturan Resmi EDM: Jika nilai Pre-Test <= 50, maka nilai Warming Up/TP menjadi 0
    const effectiveWU = vPre <= 50 ? 0 : vWU;

    // Bobot Resmi: Warming Up/TP (5%), Pre-Test (20%), Practice (15%), Jurnal (20%), Post-Test (40%)
    return ((effectiveWU * 0.05) + (vPre * 0.20) + (vPrac * 0.15) + (vJur * 0.20) + (vPost * 0.40)).toFixed(2);
  };

  const handleInputChange = (nim: string, field: keyof GradeRow, value: string) => {
    if (locked) return;
    if (value !== "" && isNaN(Number(value))) return;
    const num = Number(value);
    if (num > 100) return;

    const idx = currentGrades.findIndex((g) => g.nim === nim);
    if (idx < 0) return;

    const updated = [...currentGrades];
    updated[idx] = { ...updated[idx], [field]: value, status: "saving" };

    const activeModul = selectedModul;
    const activeCls = selectedClass;
    setModulDataStore((prev) => ({
      ...prev,
      [activeModul]: {
        ...prev[activeModul],
        [activeCls]: updated,
      },
    }));

    void upsertStudentGradeToDb({
      modul: activeModul,
      classCode: activeCls,
      nim: updated[idx].nim,
      name: updated[idx].name,
      assistantCode: updated[idx].assistantCode,
      group: updated[idx].group,
      enrollLms: updated[idx].enrollLms,
      absensi: updated[idx].absensi,
      warmingUp: updated[idx].warmingUp,
      preTest: updated[idx].preTest,
      practice: updated[idx].practice,
      jurnal: updated[idx].jurnal,
      postTest: updated[idx].postTest,
    });

    setTimeout(() => {
      setModulDataStore((prev) => {
        const list = [...(prev[activeModul][activeCls] || [])];
        const targetIdx = list.findIndex((g) => g.nim === nim);
        if (targetIdx >= 0 && list[targetIdx].status === "saving") {
          list[targetIdx] = { ...list[targetIdx], status: "saved" };
        }
        return {
          ...prev,
          [activeModul]: {
            ...prev[activeModul],
            [activeCls]: list,
          },
        };
      });
    }, 400);
  };

  const formatRawScoreFromPct = (pctStr: string, maxScore: number): string | null => {
    if (pctStr === "" || pctStr === undefined || pctStr === null) return null;
    const pct = parseFloat(pctStr);
    if (!Number.isFinite(pct)) return null;
    const raw = Math.round(((pct / 100) * maxScore) * 100) / 100;
    const cleanRaw = Number.isInteger(raw)
      ? String(raw)
      : raw.toFixed(2).replace(/\.?0+$/, "");
    return `${cleanRaw}/${maxScore}`;
  };

  const exportCSV = () => {
    if (selectedModul === 2) {
      const headers = [
        "NIM",
        "Nama Lengkap",
        "Kelas",
        "Asprak",
        "Grup",
        "Enroll LMS",
        "Absensi",
        "MT A (50%)",
        "MT A Asli (/21)",
        "MT B (50%)",
        "MT B Asli (/20)",
        "Nilai Total (MT A & MT B)",
        "Nilai Remedial (Tidak Dikalkulasi)",
      ];
      const rows = currentGrades.map((r) => {
        const asprakCode = r.assistantCode || getAssistantCodeForStudent(r.nim, r.name);
        return [
          `"${r.nim}"`,
          `"${r.name}"`,
          `"${selectedClass}"`,
          `"${asprakCode}"`,
          `"${r.group || "-"}"`,
          `"${r.enrollLms || "-"}"`,
          `"${r.absensi || "-"}"`,
          r.warmingUp || "0",
          `"${formatRawScoreFromPct(r.warmingUp, 21) || "-"}"`,
          r.preTest || "0",
          `"${formatRawScoreFromPct(r.preTest, 20) || "-"}"`,
          calcFinal(r.warmingUp, r.preTest, r.practice, r.jurnal, r.postTest, 2),
          r.practice || "-",
        ];
      });
      const csvContent =
        "data:text/csv;charset=utf-8," +
        [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `Nilai_Alpro_Modul2_MT_${selectedClass}_LMS_Telkom.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    const headers = [
      "NIM",
      "Nama Lengkap",
      "Kelas",
      "Asprak",
      "Grup",
      "Enroll LMS",
      "Absensi",
      "Warming Up/TP (5%)",
      "Pre-Test (20%)",
      "Practice (15%)",
      "Jurnal (20%)",
      "Post-Test (40%)",
      "Nilai Akhir"
    ];
    const rows = currentGrades.map(r => {
      const vPre = parseFloat(r.preTest) || 0;
      const vWU = parseFloat(r.warmingUp) || 0;
      const effectiveWU = vPre <= 50 ? 0 : vWU;
      const asprakCode = r.assistantCode || getAssistantCodeForStudent(r.nim, r.name);
      return [
        `"${r.nim}"`,
        `"${r.name}"`,
        `"${selectedClass}"`,
        `"${asprakCode}"`,
        `"${r.group || "-"}"`,
        `"${r.enrollLms || "-"}"`,
        `"${r.absensi || "-"}"`,
        effectiveWU,
        r.preTest || "0",
        r.practice || "0",
        r.jurnal || "0",
        r.postTest || "0",
        calcFinal(r.warmingUp, r.preTest, r.practice, r.jurnal, r.postTest)
      ];
    });

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Nilai_Alpro_${selectedClass}_LMS_Telkom.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const currentClassInfo = SI50_CLASSES.find(c => c.code === selectedClass) || SI50_CLASSES[0];

  const filteredGrades = currentGrades.filter(g => {
    const asprak = (g.assistantCode || getAssistantCodeForStudent(g.nim, g.name)).toLowerCase();
    const q = searchQuery.toLowerCase();
    return (
      g.name.toLowerCase().includes(q) || 
      g.nim.includes(q) ||
      asprak.includes(q)
    );
  });

  return (
    <div className="flex flex-col lg:flex-row gap-6 items-start pb-12">
      <DashboardSidebar
        activeTab="penilaian"
        isMobileOpen={isMobileOpen}
        onCloseMobile={() => setIsMobileOpen(false)}
      />

      <div className="flex-1 w-full min-w-0 space-y-5">
        {/* Title & Sub-tabs matching Image 3 */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <Link href="/dashboard/assistant" className="text-xs font-semibold text-purple-700 dark:text-purple-400 hover:underline flex items-center gap-1">
                  <ArrowLeft size={13} /> Kembali ke Beranda
                </Link>
              </div>
              <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
                Praktikan<span className="text-orange-500">.</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-neutral-400 font-mono mt-1">
                {selectedModul === 2
                  ? "Bobot Resmi Modul 2 (Mid Test): MT A (50%) + MT B (50%) = Nilai Total (MT A & MT B) • Nilai Remedial tetap tercatat namun TIDAK masuk kalkulasi."
                  : "Bobot Resmi EDM: Warming Up/TP (5%), Pre-Test (20%), Practice (15%), Jurnal (20%), Post-Test (40%) • Ketentuan: Jika Pre-Test ≤ 50, maka nilai Warming Up = 0."}
              </p>
              {syncStatus && (
                <p className="text-xs font-mono font-bold text-purple-700 mt-1">{syncStatus}</p>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSyncLMS}
                disabled={isSyncing}
                className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-full text-xs font-bold font-mono shadow-xs transition-all cursor-pointer disabled:opacity-60"
                title="Tarik nilai terbaru langsung dari LMS CeLOE"
              >
                <RefreshCw size={13} className={isSyncing ? "animate-spin" : ""} />
                <span>{isSyncing ? "Menyinkronkan..." : "Sinkronkan LMS"}</span>
              </button>

              <button
                type="button"
                onClick={exportCSV}
                className="flex items-center gap-1.5 px-4 py-2 bg-purple-700 hover:bg-purple-800 text-white rounded-full text-xs font-bold font-mono shadow-xs transition-all cursor-pointer"
              >
                <Download size={13} />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {/* Sub-tabs matching Image 3 */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="px-4 py-2 rounded-full bg-white dark:bg-white/10 text-slate-900 dark:text-white text-xs font-bold shadow-xs border border-slate-200/80 dark:border-white/10 cursor-pointer"
            >
              Kelompok saya
            </button>
            <button
              type="button"
              className="px-4 py-2 rounded-full bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-neutral-400 text-xs font-medium hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <span>Praktikan pindahan</span>
              <span className="px-1.5 py-0.2 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 font-mono text-[10px] font-bold">
                3
              </span>
            </button>
          </div>
        </div>

        {/* Filter Bar matching Image 3 */}
        <div className="bg-white dark:bg-[#120824] rounded-2xl p-4 border border-slate-200/80 dark:border-purple-900/40 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            {/* Modul selector */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-slate-500 dark:text-neutral-400">Modul</span>
              <select
                value={selectedModul}
                onChange={(e) => setSelectedModul(Number(e.target.value) as 1 | 2 | 3)}
                className="bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-1.5 text-xs font-bold font-mono text-slate-800 dark:text-white focus:outline-none cursor-pointer"
              >
                <option value={1}>Modul 1</option>
                <option value={2}>Modul 2 (MT A &amp; MT B)</option>
                <option value={3}>Modul 3</option>
              </select>
            </div>

            {/* Kelas selector */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-slate-500 dark:text-neutral-400">Kelas</span>
              <select
                value={selectedClass}
                onChange={(e) => handleClassChange(e.target.value)}
                className="bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-1.5 text-xs font-bold font-mono text-slate-800 dark:text-white focus:outline-none cursor-pointer"
              >
                {SI50_CLASSES.map((cls) => (
                  <option key={cls.code} value={cls.code}>
                    {cls.name} ({cls.code})
                  </option>
                ))}
              </select>
            </div>

            {/* Grup selector */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-slate-500 dark:text-neutral-400">Grup</span>
              <select className="bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-1.5 text-xs font-bold font-mono text-slate-800 dark:text-white focus:outline-none cursor-pointer">
                <option value="A">A - DJDM</option>
                <option value="B">B - DJDM</option>
                <option value="C">C - DJDM</option>
                <option value="H">H - MACY</option>
              </select>
            </div>

            {/* LMS status telemetry */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/50 border border-purple-200/80 dark:border-purple-900/40 text-xs font-mono text-purple-700 dark:text-purple-300">
              <span className="w-2 h-2 rounded-full bg-purple-600 animate-pulse" />
              <span>LMS Memeriksa... 0/2 komponen</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleClassChange(selectedClass)}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-slate-200 flex items-center justify-center text-slate-600 dark:text-neutral-300 transition-colors cursor-pointer"
            title="Refresh nilai LMS"
          >
            <RefreshCw size={14} />
          </button>
        </div>

        {/* 15 CLASS QUICK SWITCHER STRIP */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {SI50_CLASSES.map((cls) => (
            <button
              key={cls.code}
              type="button"
              onClick={() => handleClassChange(cls.code)}
              className={`shrink-0 text-[11px] font-mono font-semibold px-2.5 py-1 rounded-lg transition-all ${
                selectedClass === cls.code
                  ? "bg-purple-700 text-white shadow-xs"
                  : cls.type === "Internasional"
                  ? "bg-purple-100 text-purple-900 border border-purple-300 hover:bg-purple-200"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
              }`}
            >
              {cls.code}
              <span className="text-[9px] opacity-75 ml-1">({cls.totalStudents})</span>
            </button>
          ))}
        </div>

        {/* Group Section Container matching Image 3 */}
        <div className="bg-white dark:bg-[#120824] rounded-2xl border border-slate-200/80 dark:border-purple-900/40 shadow-xs p-5 space-y-4">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Grup A</h2>
            <span className="w-5 h-5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-neutral-300 font-mono text-xs font-bold flex items-center justify-center">
              {filteredGrades.length}
            </span>
          </div>

          {/* Search bar matching Image 3 */}
          <div className="relative">
            <Search size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Cari nama / NIM"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-11 pr-4 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-full text-xs text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
            />
          </div>

          {/* Table matching Image 3 */}
          <div className="overflow-x-auto pt-1">
            <table className="w-full text-left text-xs whitespace-nowrap min-w-[820px]">
              <thead>
                <tr className="border-b border-slate-100 dark:border-white/10 text-[11px] font-mono text-slate-400">
                  <th className="pb-3 font-medium">Praktikan</th>
                  <th className="pb-3 text-center w-20">Asprak</th>
                  <th className="pb-3 text-center w-12">Grup</th>
                  <th className="pb-3 text-center w-20">Enroll</th>
                  <th className="pb-3 text-center w-24">Absensi</th>
                  {selectedModul === 2 ? (
                    <>
                      <th className="pb-3 text-center w-32">
                        MT A<br />
                        <span className="text-[10px] font-bold text-purple-600">50% • /21</span>
                      </th>
                      <th className="pb-3 text-center w-32">
                        MT B<br />
                        <span className="text-[10px] font-bold text-purple-600">50% • /20</span>
                      </th>
                      <th className="pb-3 text-center w-28">
                        Nilai Total<br />
                        <span className="text-[10px] font-bold text-emerald-600">MT A &amp; MT B</span>
                      </th>
                      <th className="pb-3 text-center w-28">
                        Remedial<br />
                        <span className="text-[10px] font-bold text-amber-600">Tdk Dikalkulasi</span>
                      </th>
                    </>
                  ) : (
                    <>
                      <th className="pb-3 text-center w-24">Warming Up<br /><span className="text-[10px] font-bold text-purple-600 dark:text-purple-400">5%</span></th>
                      <th className="pb-3 text-center w-20">Pre-Test<br /><span className="text-[10px] font-bold text-purple-600 dark:text-purple-400">20%</span></th>
                      <th className="pb-3 text-center w-20">Practice<br /><span className="text-[10px] font-bold text-purple-600 dark:text-purple-400">15%</span></th>
                      <th className="pb-3 text-center w-20">Jurnal<br /><span className="text-[10px] font-bold text-purple-600 dark:text-purple-400">20%</span></th>
                      <th className="pb-3 text-center w-20">Post-Test<br /><span className="text-[10px] font-bold text-purple-600 dark:text-purple-400">40%</span></th>
                      <th className="pb-3 text-center w-20">Akhir</th>
                    </>
                  )}
                  <th className="pb-3 text-center w-24">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {filteredGrades.map((row) => {
                  const finalScore = calcFinal(
                    row.warmingUp,
                    row.preTest,
                    row.practice,
                    row.jurnal,
                    row.postTest,
                    selectedModul
                  );
                  const inisial = row.name.split(" ").map(w => w[0]).slice(0, 2).join("");
                  const vPre = parseFloat(row.preTest) || 0;
                  const vWU = parseFloat(row.warmingUp) || 0;
                  const isWuVoid = selectedModul !== 2 && vPre <= 50 && vWU > 0;
                  const asprakCode = row.assistantCode || getAssistantCodeForStudent(row.nim, row.name);
                  const asstProfile = getAssistantByCode(asprakCode);

                  return (
                    <tr key={row.nim} className="hover:bg-slate-50/80 dark:hover:bg-white/5 transition-colors">
                      <td className="py-3.5 pr-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-neutral-300 font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                            {inisial}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 dark:text-white text-xs">
                              {row.name}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                              {row.nim}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Asprak Pengampu */}
                      <td className="py-3.5 px-2 text-center">
                        <span
                          className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-extrabold bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 border border-purple-200/80 dark:border-purple-800/60 shadow-2xs"
                          title={asstProfile ? `${asstProfile.name} (${asstProfile.position})` : `Asprak Pengampu: ${asprakCode}`}
                        >
                          {asprakCode}
                        </span>
                      </td>

                      {/* Grup */}
                      <td className="py-3.5 px-2 text-center font-mono font-bold text-slate-600 dark:text-neutral-300">
                        {row.group || "-"}
                      </td>

                      {/* Enroll LMS */}
                      <td className="py-3.5 px-2 text-center">
                        <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                          row.enrollLms === "SUDAH"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
                            : row.enrollLms === "BELUM"
                            ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800"
                            : "bg-slate-50 text-slate-400 border-slate-200 dark:bg-neutral-900 dark:border-neutral-800"
                        }`}>
                          {row.enrollLms || "-"}
                        </span>
                      </td>

                      {/* Absensi */}
                      <td className="py-3.5 px-2 text-center">
                        <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                          row.absensi === "HADIR"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
                            : row.absensi === "GANTI JADWAL"
                            ? "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800"
                            : row.absensi === "TIDAK HADIR"
                            ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800"
                            : "bg-slate-50 text-slate-400 border-slate-200 dark:bg-neutral-900 dark:border-neutral-800"
                        }`}>
                          {row.absensi || "-"}
                        </span>
                      </td>

                      {selectedModul === 2 ? (
                        <>
                          {/* MT A (50%) — skala 0-100 & skor asli /21 */}
                          <td className="py-3.5 px-2 text-center">
                            <div className="inline-flex items-center justify-center gap-1.5">
                              <input
                                type="text"
                                value={row.warmingUp}
                                placeholder="-"
                                onChange={(e) => handleInputChange(row.nim, "warmingUp", e.target.value)}
                                className="w-14 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-center font-mono text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-purple-500"
                                title="Nilai MT A skala 0–100 (Bobot 50%)"
                              />
                              {formatRawScoreFromPct(row.warmingUp, 21) && (
                                <span
                                  className="px-1.5 py-0.5 rounded bg-purple-50 border border-purple-200 text-[10px] font-mono font-bold text-purple-700 whitespace-nowrap"
                                  title="Skor asli di CeLOE (maks 21)"
                                >
                                  {formatRawScoreFromPct(row.warmingUp, 21)}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* MT B (50%) — skala 0-100 & skor asli /20 */}
                          <td className="py-3.5 px-2 text-center">
                            <div className="inline-flex items-center justify-center gap-1.5">
                              <input
                                type="text"
                                value={row.preTest}
                                placeholder="-"
                                onChange={(e) => handleInputChange(row.nim, "preTest", e.target.value)}
                                className="w-14 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-center font-mono text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-purple-500"
                                title="Nilai MT B skala 0–100 (Bobot 50%)"
                              />
                              {formatRawScoreFromPct(row.preTest, 20) && (
                                <span
                                  className="px-1.5 py-0.5 rounded bg-purple-50 border border-purple-200 text-[10px] font-mono font-bold text-purple-700 whitespace-nowrap"
                                  title="Skor asli di CeLOE (maks 20)"
                                >
                                  {formatRawScoreFromPct(row.preTest, 20)}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Nilai Total MT A & MT B */}
                          <td className="py-3.5 px-2 text-center">
                            <span className="inline-block px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-mono font-bold text-xs">
                              {row.warmingUp === "" && row.preTest === "" ? "-" : finalScore}
                            </span>
                          </td>

                          {/* Remedial (Tidak Dikalkulasi) */}
                          <td className="py-3.5 px-2 text-center">
                            <input
                              type="text"
                              value={row.practice}
                              placeholder="-"
                              onChange={(e) => handleInputChange(row.nim, "practice", e.target.value)}
                              className="w-16 py-1.5 bg-amber-50/60 border border-amber-200 rounded-xl text-center font-mono text-xs font-semibold text-amber-900 focus:outline-none focus:ring-1 focus:ring-amber-500"
                              title="Nilai Remedial (Tidak masuk kalkulasi Nilai Total MT A & MT B)"
                            />
                          </td>
                        </>
                      ) : (
                        <>
                          {/* Warming Up / TP */}
                          <td className="py-3.5 px-2 text-center">
                            <input
                              type="text"
                              value={row.warmingUp}
                              placeholder="-"
                              onChange={(e) => handleInputChange(row.nim, "warmingUp", e.target.value)}
                              className={`w-14 py-1.5 bg-slate-50 dark:bg-white/5 border rounded-xl text-center font-mono text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-purple-500 ${
                                isWuVoid
                                  ? "border-amber-400 dark:border-amber-600/80 line-through text-slate-400 dark:text-neutral-500 bg-amber-50/50 dark:bg-amber-950/20"
                                  : "border-slate-200 dark:border-white/10 text-slate-800 dark:text-white"
                              }`}
                              title={isWuVoid ? "Nilai Warming Up dihitung 0 karena nilai Pre-Test ≤ 50" : undefined}
                            />
                            {isWuVoid && (
                              <span className="block text-[9px] font-mono text-amber-600 dark:text-amber-400 font-bold mt-0.5">
                                Hangus
                              </span>
                            )}
                          </td>

                          {/* Pre-Test */}
                          <td className="py-3.5 px-2 text-center">
                            <input
                              type="text"
                              value={row.preTest}
                              placeholder="-"
                              onChange={(e) => handleInputChange(row.nim, "preTest", e.target.value)}
                              className="w-14 py-1.5 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-center font-mono text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-purple-500"
                            />
                          </td>

                          {/* Practice */}
                          <td className="py-3.5 px-2 text-center">
                            <input
                              type="text"
                              value={row.practice}
                              placeholder="-"
                              onChange={(e) => handleInputChange(row.nim, "practice", e.target.value)}
                              className="w-14 py-1.5 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-center font-mono text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-purple-500"
                            />
                          </td>

                          {/* Jurnal */}
                          <td className="py-3.5 px-2 text-center">
                            <input
                              type="text"
                              value={row.jurnal}
                              placeholder="-"
                              onChange={(e) => handleInputChange(row.nim, "jurnal", e.target.value)}
                              className="w-14 py-1.5 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-center font-mono text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-purple-500"
                            />
                          </td>

                          {/* Post-test */}
                          <td className="py-3.5 px-2 text-center">
                            <input
                              type="text"
                              value={row.postTest}
                              placeholder="-"
                              onChange={(e) => handleInputChange(row.nim, "postTest", e.target.value)}
                              className="w-14 py-1.5 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-center font-mono text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-purple-500"
                            />
                          </td>

                          {/* Akhir */}
                          <td className="py-3.5 px-2 text-center">
                            <span className="inline-block px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 font-mono font-bold text-xs">
                              {finalScore}
                            </span>
                          </td>
                        </>
                      )}

                      {/* Aksi matching Image 3 */}
                      <td className="py-3.5 pl-2 text-center">
                        <button
                          type="button"
                          onClick={() => alert(`Review nilai ${row.name}`)}
                          className="px-3 py-1 rounded-full border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-neutral-200 text-[11px] font-medium transition-colors cursor-pointer"
                        >
                          Review
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
