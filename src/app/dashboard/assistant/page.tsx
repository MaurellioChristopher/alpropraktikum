"use client";

import React, { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { DashboardSidebar } from "@/components/aureo/dashboard-sidebar";
import { DashboardHeader } from "@/components/aureo/dashboard-header";
import { BroadcastBanner } from "@/components/aureo/broadcast-banner";
import { EditSwapModal } from "@/components/aureo/edit-swap-modal";
import { SI50_CLASSES, SIClass } from "@/lib/si-classes";
import { MOODLE_STUDENTS_BY_CLASS, LMS_ALPRO_METADATA } from "@/data/moodle-alpro-students";
import {
  ALPRO_ASSISTANTS,
  ALPRO_DIVISIONS,
  getAssistantByCode,
  getAssistantAccessLevel,
  getExpectedPassword,
  isComplianceAndIntegrity,
  isExecutiveBoard,
  AssistantProfile,
} from "@/data/assistants-roster";
import {
  ALPRO_15_SHIFTS,
  ShiftSchedule,
  getCurrentOngoingShift,
  getAssistantDutyStatus,
  getAssistantShifts,
  ALL_SHIFT_PLOTTINGS,
  getAssistantCodeForStudent,
} from "@/data/alpro-schedule-plotting";
import {
  fetchStudentGradesFromDb,
  upsertStudentGradeToDb,
  fetchLabDocumentationFromDb,
  fetchAllLabDocumentationFromDb,
  upsertLabDocumentationWithStatus,
  fetchShiftSwapsFromDb,
  upsertShiftSwapToDb,
  deleteShiftSwapFromDb,
  fetchCheatingReportsFromDb,
  upsertCheatingReportToDb,
  deleteCheatingReportFromDb,
  subscribePracticumTables,
} from "@/lib/supabase/practicum-db";
import { compressDataUrl, compressImageFile } from "@/lib/image-compress";
import { motion, AnimatePresence } from "motion/react";
import Link from "next/link";
import {
  Lock,
  ArrowLeft,
  Pencil,
  FileText,
  Edit3,
  Play,
  Pause,
  RotateCcw,
  MessageSquare,
  Clock,
  Users,
  Check,
  X,
  ChevronRight,
  TrendingUp,
  Award,
  Sparkles,
  ArrowUpRight,
  ShieldCheck,
  Info,
  CheckCircle2,
  GraduationCap,
  ChevronDown,
  Camera,
  SwitchCamera,
  Upload,
  CheckSquare,
  BarChart3,
  ArrowLeftRight,
  UserCheck,
  AlertTriangle,
  Download,
  Shield,
  FileSpreadsheet,
  AlertCircle,
  Plus,
  Menu,
  Home,
  BookOpen,
  Package,
  Cpu,
  Activity,
  Layers,
  Search,
  Mail,
  Phone,
  MapPin,
  User,
  Calendar,
  Key,
  KeyRound,
  Filter,
  Flag,
  RotateCw,
  Image as ImageIcon,
  Trash2,
  Eye,
  EyeOff,
  Copy,
  Gift,
  Paperclip,
  XCircle,
} from "lucide-react";
import {
  PraktikanCardIllustration,
  DokumentasiCardIllustration,
  JadwalCardIllustration,
  SlideModulCardIllustration,
} from "@/components/aureo/akses-cepat-illustrations";

interface StudentGradeRow {
  nim: string;
  name: string;
  warmingUp: string;
  preTest: string;
  practice: string;
  jurnal: string;
  postTest: string;
  assistantCode?: string;
  group?: string;
  enrollLms?: "SUDAH" | "BELUM" | "";
  absensi?: string;
  abnormalStatus?: "" | "TIDAK_MENGUMPULKAN" | "KECURANGAN";
}

const getStudentsByClass = (classCode: string, emptyGrades = false): StudentGradeRow[] => {
  const list = MOODLE_STUDENTS_BY_CLASS[classCode] || [];
  return list.map((s) => ({
    nim: s.nim,
    name: s.name,
    warmingUp: !emptyGrades && s.warmingUp !== null && s.warmingUp !== undefined ? s.warmingUp.toString() : "",
    preTest: !emptyGrades && s.preTest !== null && s.preTest !== undefined ? s.preTest.toString() : "",
    practice: !emptyGrades && s.practice !== null && s.practice !== undefined ? s.practice.toString() : "",
    jurnal: !emptyGrades && s.jurnal !== null && s.jurnal !== undefined ? s.jurnal.toString() : "",
    postTest: !emptyGrades && s.postTest !== null && s.postTest !== undefined ? s.postTest.toString() : "",
    assistantCode: s.assistantCode,
    group: s.group,
    enrollLms: s.enrollLms || "",
    absensi: emptyGrades ? "" : (s.absensi || ""),
    abnormalStatus: "",
  }));
};


export interface OfficialSwapItem {
  id: string | number;
  requesterName: string;
  requesterCode: string;
  shiftSource: number;
  shiftTarget?: number;
  replacementName: string;
  replacementCode: string;
  status: "APPROVED" | "PENDING" | "REJECTED";
  note?: string;
  date?: string;
  modul?: 1 | 2 | 3;
  swapType?: "SWAP" | "HIBAH";
  hibahCategory?: string;
  hibahProofUrl?: string;
  hibahProofName?: string;
}

export const INITIAL_OFFICIAL_SWAPS: OfficialSwapItem[] = [];

export default function AssistantDashboard() {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [tabHistory, setTabHistory] = useState<string[]>(["dashboard"]);
  const [selectedClassCode, setSelectedClassCode] = useState<string>("SI5001");
  const [currentRole, setCurrentRole] = useState<"ASPRAK" | "KOMDIS" | "SEKBEN" | "ADMIN" | "SUPER_ADMIN">("SUPER_ADMIN");
  const [sessionUser, setSessionUser] = useState<string>("MACY");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [perizinanApproved, setPerizinanApproved] = useState(false);
  const [activeAsprakTask, setActiveAsprakTask] = useState(false);
  const [rosterSearch, setRosterSearch] = useState("");
  const [rosterDivisionFilter, setRosterDivisionFilter] = useState("ALL");

  React.useEffect(() => {
    if (typeof document !== "undefined") {
      const rawCookies = document.cookie ? document.cookie.split("; ") : [];
      const parsed: Record<string, string> = {};
      for (const c of rawCookies) {
        const [k, v] = c.split("=");
        if (k && v) parsed[k] = decodeURIComponent(v);
      }
      const user = parsed.mock_session || "MACY";
      setSessionUser(user);
      setRequesterCode(user);
      const asst = getAssistantByCode(user);
      if (
        parsed.mock_role &&
        (parsed.mock_role === "ASPRAK" ||
          parsed.mock_role === "KOMDIS" ||
          parsed.mock_role === "SEKBEN" ||
          parsed.mock_role === "ADMIN" ||
          parsed.mock_role === "SUPER_ADMIN")
      ) {
        setCurrentRole(parsed.mock_role as any);
      } else if (asst) {
        setCurrentRole(asst.role);
      } else {
        setCurrentRole("SUPER_ADMIN");
      }
    }

    if (typeof window !== "undefined") {
      try {
        const savedReports = localStorage.getItem("alpro_cheating_reports");
        if (savedReports) {
          setCheatingReports(JSON.parse(savedReports));
        }
      } catch (e) {}

      try {
        const savedSwaps = localStorage.getItem("alpro_official_swaps");
        if (savedSwaps) {
          setSwaps(JSON.parse(savedSwaps));
        }
      } catch (e) {}

      // Sinkronkan Penilaian, Laporan Kecurangan, dan Pertukaran Shift dari Supabase
      try {
        const savedAttendance = localStorage.getItem("EDM_STUDENT_ATTENDANCE_v1");
        if (savedAttendance) {
          setAttendance(JSON.parse(savedAttendance));
        }
      } catch {}

      const syncStudentGradesAndAttendance = () => {
        fetchStudentGradesFromDb().then((rows) => {
          if (!rows || rows.length === 0) return;

          const attFromDb: Record<string, "Hadir" | "Terlambat" | "Izin" | "Sakit" | "Alpa"> = {};
          for (const r of rows.filter((x) => x.modul === 1)) {
            if (
              r.absensi === "Hadir" ||
              r.absensi === "Terlambat" ||
              r.absensi === "Izin" ||
              r.absensi === "Sakit" ||
              r.absensi === "Alpa"
            ) {
              attFromDb[r.nim] = r.absensi;
            }
          }
          if (Object.keys(attFromDb).length > 0) {
            setAttendance((prev) => {
              const merged = { ...prev, ...attFromDb };
              try {
                localStorage.setItem("EDM_STUDENT_ATTENDANCE_v1", JSON.stringify(merged));
              } catch {}
              return merged;
            });
          }

          setGradesByClass((prev) => {
            const next = { ...prev };
            for (const r of rows.filter((x) => x.modul === 1)) {
              const list = [...(next[r.classCode] || getStudentsByClass(r.classCode, false))];
              const i = list.findIndex((s) => s.nim === r.nim);
              if (i >= 0) {
                list[i] = {
                  ...list[i],
                  enrollLms: r.enrollLms ?? list[i].enrollLms,
                  absensi: r.absensi ?? list[i].absensi,
                  warmingUp: r.warmingUp || list[i].warmingUp,
                  preTest: r.preTest || list[i].preTest,
                  practice: r.practice || list[i].practice,
                  jurnal: r.jurnal || list[i].jurnal,
                  postTest: r.postTest || list[i].postTest,
                  abnormalStatus: r.abnormalStatus ?? list[i].abnormalStatus,
                };
                next[r.classCode] = list;
              }
            }
            return next;
          });

          setGradesByModul((prev) => {
            const next = { 2: { ...prev[2] }, 3: { ...prev[3] } };
            for (const r of rows.filter((x) => x.modul === 2 || x.modul === 3)) {
              const m = r.modul as 2 | 3;
              const list = [...(next[m][r.classCode] || getStudentsByClass(r.classCode, true))];
              const i = list.findIndex((s) => s.nim === r.nim);
              if (i >= 0) {
                list[i] = {
                  ...list[i],
                  enrollLms: r.enrollLms ?? list[i].enrollLms,
                  absensi: r.absensi ?? list[i].absensi,
                  warmingUp: r.warmingUp,
                  preTest: r.preTest,
                  practice: r.practice,
                  jurnal: r.jurnal,
                  postTest: r.postTest,
                  abnormalStatus: r.abnormalStatus ?? "",
                };
                next[m][r.classCode] = list;
              }
            }
            return next;
          });
        });
      };

      syncStudentGradesAndAttendance();

      const refreshSharedOps = () => {
        fetchCheatingReportsFromDb().then((dbReports) => {
          if (dbReports && dbReports.length > 0) {
            setCheatingReports(dbReports);
            try {
              localStorage.setItem("alpro_cheating_reports", JSON.stringify(dbReports));
            } catch {}
          }
        });

        fetchShiftSwapsFromDb().then((dbSwaps) => {
          if (dbSwaps) {
            setSwaps(dbSwaps);
            try {
              localStorage.setItem("alpro_official_swaps", JSON.stringify(dbSwaps));
            } catch {}
          }
        });
      };

      refreshSharedOps();
      const unsubscribeOps = subscribePracticumTables(
        ["shift_swaps", "cheating_reports", "student_grades"],
        (table) => {
          if (table === "student_grades") {
            syncStudentGradesAndAttendance();
          } else {
            refreshSharedOps();
          }
        }
      );

      const handlePop = () => {
        const params = new URLSearchParams(window.location.search);
        const t = params.get("tab") || "dashboard";
        setActiveTab(t);
      };
      window.addEventListener("popstate", handlePop);
      const params = new URLSearchParams(window.location.search);
      const initialTab = params.get("tab");
      if (initialTab) {
        setActiveTab(initialTab);
        setTabHistory(["dashboard", initialTab]);
      }
      return () => {
        window.removeEventListener("popstate", handlePop);
        unsubscribeOps();
      };
    }
  }, []);

  React.useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  }, [activeTab]);

  const switchTab = (tab: string, skipHistoryPush = false) => {
    if (tab === activeTab) return;
    if (!skipHistoryPush) {
      setTabHistory((prev) => [...prev, activeTab]);
    }
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (tab === "dashboard" || tab === "beranda") {
        url.searchParams.delete("tab");
      } else {
        url.searchParams.set("tab", tab);
      }
      window.history.pushState({ tab }, "", url.toString());
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  };

  const handleBackNavigation = () => {
    if (tabHistory.length > 1) {
      const prev = tabHistory[tabHistory.length - 1];
      setTabHistory((history) => history.slice(0, -1));
      setActiveTab(prev || "dashboard");
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        if (!prev || prev === "dashboard" || prev === "beranda") {
          url.searchParams.delete("tab");
        } else {
          url.searchParams.set("tab", prev);
        }
        window.history.pushState({ tab: prev || "dashboard" }, "", url.toString());
      }
    } else {
      switchTab("dashboard");
    }
  };

  const currentAssistantProfile = getAssistantByCode(sessionUser) || ALPRO_ASSISTANTS[4];
  const duty = getAssistantDutyStatus(sessionUser);
  const ongoingShift = getCurrentOngoingShift();

  // Dynamic Jadwal Saya per Asisten
  const myAssistantShifts = getAssistantShifts(sessionUser).map((item) => {
    const shift = item.shift;
    const dayAbbrMap: Record<string, string> = {
      Senin: "SEN",
      Selasa: "SEL",
      Rabu: "RAB",
      Kamis: "KAM",
      Jumat: "JUM",
      Sabtu: "SAB",
      Minggu: "MIN",
    };
    const dayAbbr = dayAbbrMap[shift.day] || shift.day.slice(0, 3).toUpperCase();
    const startTime = shift.startTime.replace(":", ".");
    let pillColor = "bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800";
    if (shift.day === "Rabu" || shift.day === "Kamis") {
      pillColor = "bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800";
    } else if (shift.day === "Jumat" || shift.day === "Sabtu") {
      pillColor = "bg-rose-100 text-rose-900 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800";
    }

    const shiftPlot = ALL_SHIFT_PLOTTINGS[shift.shiftNumber];
    const groupStudents = (item.students && item.students.length > 0)
      ? item.students
      : (shiftPlot?.students.filter((s) => s.assistantCode === sessionUser || s.group === item.group) || []);
    const allShiftStudents = shiftPlot?.students || [];

    return {
      shiftNum: shift.shiftNumber,
      classCode: shift.className,
      rawClassCode: shift.classCode,
      day: shift.day,
      dayAbbr,
      startTime,
      timeDisplay: shift.timeDisplay,
      room: shift.room.startsWith("Ruang") ? shift.room : `Ruang ${shift.room}`,
      group: item.group,
      studentCount: groupStudents.length || item.studentCount,
      students: groupStudents,
      allShiftStudents,
      status: "Terjadwal",
      isPindahan: false,
      pillColor,
    };
  });

  // Informasi Praktikan & Laporan Kecurangan States (Clean & Real, No Fake Demo)
  const [studentInfoRecords, setStudentInfoRecords] = useState<any[]>([]);
  const [studentInfoSearch, setStudentInfoSearch] = useState("");
  const [cheatingReports, setCheatingReports] = useState<any[]>([]);
  const [cheatingSearchQuery, setCheatingSearchQuery] = useState("");
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportForm, setReportForm] = useState({
    nim: "",
    name: "",
    classCode: "SI5004",
    module: "Modul 1",
    violationType: "Plagiarisme Kode Program",
    description: "",
    sanction: "Peringatan 1 (SP1)",
  });

  // Super Admin Password & Account Management States
  const [showAllPasswords, setShowAllPasswords] = useState(false);
  const [visiblePasswordCodes, setVisiblePasswordCodes] = useState<Record<string, boolean>>({});
  const [passwordSearchQuery, setPasswordSearchQuery] = useState("");
  const [passwordRoleFilter, setPasswordRoleFilter] = useState<"ALL" | "SUPER_ADMIN" | "ADMIN" | "ASPRAK">("ALL");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [showMyPassword, setShowMyPassword] = useState(false);

  const [selectedShiftForModal, setSelectedShiftForModal] = useState<number | null>(null);
  const [selectedModalGroup, setSelectedModalGroup] = useState<string | null>(null);

  // Absensi sub-tab: 'praktikan' | 'asprak'
  const [absensiSubTab, setAbsensiSubTab] = useState<"praktikan" | "asprak">("praktikan");
  const [attendanceSearchQuery, setAttendanceSearchQuery] = useState("");
  const [gradeSearchQuery, setGradeSearchQuery] = useState("");
  const [selectedGradeAsprak, setSelectedGradeAsprak] = useState<string>("ALL");
  const [selectedGradeModul, setSelectedGradeModul] = useState<1 | 2 | 3>(1);
  const [showRekapAngkatan, setShowRekapAngkatan] = useState<boolean>(false);

  // State Absensi Praktikan per class (key: NIM)
  const [attendance, setAttendance] = useState<Record<string, "Hadir" | "Terlambat" | "Izin" | "Sakit" | "Alpa">>({});

  // State Penilaian Praktikan per class (Modul 1 = gradesByClass, Modul 2 & 3 = gradesByModul)
  const [gradesByClass, setGradesByClass] = useState<Record<string, StudentGradeRow[]>>(() => {
    const initial: Record<string, StudentGradeRow[]> = {};
    for (const cls of SI50_CLASSES) {
      initial[cls.code] = getStudentsByClass(cls.code, false);
    }
    return initial;
  });
  const [gradesByModul, setGradesByModul] = useState<Record<2 | 3, Record<string, StudentGradeRow[]>>>(() => {
    const m2: Record<string, StudentGradeRow[]> = {};
    const m3: Record<string, StudentGradeRow[]> = {};
    for (const cls of SI50_CLASSES) {
      m2[cls.code] = getStudentsByClass(cls.code, true);
      m3[cls.code] = getStudentsByClass(cls.code, true);
    }
    return { 2: m2, 3: m3 };
  });
  const [gradeLocked, setGradeLocked] = useState(false);

  // Live LMS Sync & Token Management
  const [lmsToken, setLmsToken] = useState<string>("6c38aa62b4d58e4fee194f849e1d7562");
  const [isLmsSyncing, setIsLmsSyncing] = useState<boolean>(false);
  const [lmsLastSyncTime, setLmsLastSyncTime] = useState<string>("Tersinkronisasi");
  const [lmsSyncMessage, setLmsSyncMessage] = useState<string | null>(null);
  const [isLmsTokenModalOpen, setIsLmsTokenModalOpen] = useState<boolean>(false);
  const [inputToken, setInputToken] = useState<string>("6c38aa62b4d58e4fee194f849e1d7562");

  // State Dokumentasi 3 Section: Sebelum, Sedang, Sesudah
  const [docPhase, setDocPhase] = useState<"sebelum" | "sedang" | "sesudah">("sebelum");
  const [docShiftNumber, setDocShiftNumber] = useState<number>(4);
  const [docRoomNumber, setDocRoomNumber] = useState<string>("Ruang R1 Lantai 8 TULT");
  const [docZoomPhoto, setDocZoomPhoto] = useState<string | null>(null);
  const [isDocCameraOpen, setIsDocCameraOpen] = useState<boolean>(false);
  const [docCameraFacing, setDocCameraFacing] = useState<"environment" | "user">("environment");
  const [docCameraError, setDocCameraError] = useState<string | null>(null);
  const docVideoRef = useRef<HTMLVideoElement | null>(null);
  const docStreamRef = useRef<MediaStream | null>(null);

  const [docNotes, setDocNotes] = useState({
    sebelum: "",
    sedang: "",
    sesudah: "",
  });

  const [docPhotos, setDocPhotos] = useState<{
    sebelum: { id: string; url: string; time: string; note: string }[];
    sedang: { id: string; url: string; time: string; note: string }[];
    sesudah: { id: string; url: string; time: string; note: string }[];
  }>({
    sebelum: [],
    sedang: [],
    sesudah: [],
  });
  const [docSyncStatus, setDocSyncStatus] = useState<"idle" | "syncing" | "synced" | "error">("idle");
  const [docSyncError, setDocSyncError] = useState<string | null>(null);
  const [docSubTab, setDocSubTab] = useState<"formulir" | "rekap">("formulir");
  const [allLabDocs, setAllLabDocs] = useState<
    {
      shift_number: number;
      phase: "sebelum" | "sedang" | "sesudah";
      notes: string;
      photos: { id: string; url: string; time: string; note: string }[];
      updated_by?: string;
      updated_at?: string;
    }[]
  >([]);

  const saveDocPhaseToCloud = async (
    shiftNumber: number,
    phase: "sebelum" | "sedang" | "sesudah",
    notesText: string,
    photosList: { id: string; url: string; time: string; note: string }[]
  ) => {
    setDocSyncStatus("syncing");
    const res = await upsertLabDocumentationWithStatus(
      shiftNumber,
      phase,
      notesText,
      photosList,
      sessionUser
    );
    if (res.ok) {
      setDocSyncStatus("synced");
      setDocSyncError(null);
      void fetchAllLabDocumentationFromDb().then((all) => {
        if (all) setAllLabDocs(all);
      });
    } else {
      setDocSyncStatus("error");
      setDocSyncError(res.error || "Gagal menyimpan dokumentasi ke Supabase.");
    }
  };

  // Helper untuk menambah foto dokumentasi
  const handleAddDocPhoto = async (file: File, phase: "sebelum" | "sedang" | "sesudah") => {
    if (file.size > 10 * 1024 * 1024) {
      alert("Ukuran foto maksimal 10 MB.");
      return;
    }
    try {
      const compressed = await compressImageFile(file, 1080, 0.76);
      const now = new Date();
      const timeStr = `${now.getHours().toString().padStart(2, "0")}.${now.getMinutes().toString().padStart(2, "0")} WIB`;
      const newPhoto = {
        id: `photo-${Date.now()}`,
        url: compressed,
        time: timeStr,
        note: `Dokumentasi ${phase} praktikum Shift ${docShiftNumber}`,
      };
      const nextList = [newPhoto, ...docPhotos[phase]];
      setDocPhotos((prev) => ({
        ...prev,
        [phase]: nextList,
      }));
      void saveDocPhaseToCloud(docShiftNumber, phase, docNotes[phase], nextList);
    } catch {
      alert("Gagal memproses foto dokumentasi.");
    }
  };

  const handleDeleteDocPhoto = (phase: "sebelum" | "sedang" | "sesudah", photoId: string) => {
    const nextList = docPhotos[phase].filter((p) => p.id !== photoId);
    setDocPhotos((prev) => ({
      ...prev,
      [phase]: nextList,
    }));
    void saveDocPhaseToCloud(docShiftNumber, phase, docNotes[phase], nextList);
  };

  const setDocVideoElement = (node: HTMLVideoElement | null) => {
    docVideoRef.current = node;
    if (node && docStreamRef.current) {
      node.srcObject = docStreamRef.current;
      node.play().catch(() => {});
    }
  };

  const stopDocCamera = () => {
    if (docStreamRef.current) {
      docStreamRef.current.getTracks().forEach((t) => t.stop());
      docStreamRef.current = null;
    }
    setIsDocCameraOpen(false);
  };

  const startDocCamera = async (targetFacing?: "environment" | "user") => {
    setDocCameraError(null);
    const mode = targetFacing || docCameraFacing;
    try {
      if (docStreamRef.current) {
        docStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: mode,
        },
        audio: false,
      });
      docStreamRef.current = stream;
      setIsDocCameraOpen(true);
      if (docVideoRef.current) {
        docVideoRef.current.srcObject = stream;
        docVideoRef.current.play().catch(() => {});
      }
    } catch {
      setDocCameraError("Kamera tidak dapat diakses. Pastikan izin kamera telah diizinkan di browser.");
      setIsDocCameraOpen(false);
    }
  };

  const captureDocPhoto = () => {
    const video = docVideoRef.current;
    if (!video || video.readyState < 2) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (docCameraFacing === "user") {
      ctx.save();
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      ctx.restore();
    } else {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    }
    const rawDataUrl = canvas.toDataURL("image/jpeg", 0.85);
    stopDocCamera();
    void compressDataUrl(rawDataUrl, 1080, 0.76).then((compressed) => {
      const now = new Date();
      const timeStr = `${now.getHours().toString().padStart(2, "0")}.${now.getMinutes().toString().padStart(2, "0")} WIB`;
      const nextList = [
        {
          id: `cam-${Date.now()}`,
          url: compressed,
          time: timeStr,
          note: `Dokumentasi ${docPhase} praktikum Shift ${docShiftNumber}`,
        },
        ...docPhotos[docPhase],
      ];
      setDocPhotos((prev) => ({
        ...prev,
        [docPhase]: nextList,
      }));
      void saveDocPhaseToCloud(docShiftNumber, docPhase, docNotes[docPhase], nextList);
    });
  };

  useEffect(() => {
    if (activeTab !== "dokumentasi" && docStreamRef.current) {
      stopDocCamera();
    }
  }, [activeTab]);

  useEffect(() => {
    let cancelled = false;
    const syncLabDocFromCloud = async () => {
      const [docs, allDocs] = await Promise.all([
        fetchLabDocumentationFromDb(docShiftNumber),
        fetchAllLabDocumentationFromDb(),
      ]);
      if (cancelled) return;
      if (allDocs) setAllLabDocs(allDocs);
      if (!docs) {
        setDocSyncStatus("error");
        setDocSyncError("Tidak dapat terhubung ke Supabase. Cek status project Supabase.");
        return;
      }
      setDocSyncStatus("synced");
      setDocSyncError(null);
      const nextNotes = { sebelum: "", sedang: "", sesudah: "" };
      const nextPhotos: {
        sebelum: { id: string; url: string; time: string; note: string }[];
        sedang: { id: string; url: string; time: string; note: string }[];
        sesudah: { id: string; url: string; time: string; note: string }[];
      } = { sebelum: [], sedang: [], sesudah: [] };
      for (const d of docs) {
        nextNotes[d.phase] = d.notes || "";
        nextPhotos[d.phase] = Array.isArray(d.photos) ? d.photos : [];
      }
      setDocNotes(nextNotes);
      setDocPhotos(nextPhotos);
    };

    void syncLabDocFromCloud();
    const unsubscribe = subscribePracticumTables(["lab_documentation"], () => {
      void syncLabDocFromCloud();
    });
    const onFocus = () => void syncLabDocFromCloud();
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      unsubscribe();
      window.removeEventListener("focus", onFocus);
    };
  }, [docShiftNumber]);

  // Fungsi Sinkronisasi Nilai LMS (Mendukung Modul 1, Modul 2 [MT A, MT B, Remedial], dan Modul 3)
  const syncLiveGrades = async (targetClass?: string) => {
    setIsLmsSyncing(true);
    setLmsSyncMessage(`Menarik nilai Modul ${selectedGradeModul} dari LMS Telkom University...`);
    try {
      const cls = targetClass || selectedClassCode;
      const res = await fetch("/api/lms/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: lmsToken, classCode: cls, modul: selectedGradeModul }),
      });
      const data = await res.json();
      if (data.success && data.updatedGrades) {
        if (selectedGradeModul === 1) {
          setGradesByClass((prev) => {
            const next = { ...prev };
            for (const [cCode, incomingRows] of Object.entries(data.updatedGrades) as [string, any[]][]) {
              const baseList = [...(next[cCode] || getStudentsByClass(cCode, false))];
              const byNim = new Map(incomingRows.map((r) => [String(r.nim).trim(), r]));
              next[cCode] = baseList.map((row) => {
                const inc = byNim.get(String(row.nim).trim());
                if (!inc) return row;
                return {
                  ...row,
                  enrollLms: inc.enrollLms || row.enrollLms,
                  warmingUp: inc.warmingUp ?? row.warmingUp,
                  preTest: inc.preTest ?? row.preTest,
                  practice: inc.practice ?? row.practice,
                  jurnal: inc.jurnal ?? row.jurnal,
                  postTest: inc.postTest ?? row.postTest,
                };
              });
            }
            if (typeof window !== "undefined") {
              try {
                localStorage.setItem("EDM_LIVE_GRADES_CACHE", JSON.stringify(next));
              } catch (e) {}
            }
            return next;
          });
        } else {
          const m = selectedGradeModul;
          setGradesByModul((prev) => {
            const modMap = { ...prev[m] };
            for (const [cCode, incomingRows] of Object.entries(data.updatedGrades) as [string, any[]][]) {
              const baseList = [...(modMap[cCode] || getStudentsByClass(cCode, true))];
              const byNim = new Map(incomingRows.map((r) => [String(r.nim).trim(), r]));
              modMap[cCode] = baseList.map((row) => {
                const inc = byNim.get(String(row.nim).trim());
                if (!inc) return row;
                return {
                  ...row,
                  enrollLms: inc.enrollLms || row.enrollLms,
                  warmingUp: inc.warmingUp ?? row.warmingUp,
                  preTest: inc.preTest ?? row.preTest,
                  practice:
                    m === 2
                      ? inc.practice !== "" && inc.practice !== undefined
                        ? inc.practice
                        : row.practice
                      : inc.practice ?? row.practice,
                  jurnal: inc.jurnal ?? row.jurnal,
                  postTest: inc.postTest ?? row.postTest,
                };
              });
            }
            return { ...prev, [m]: modMap };
          });
        }
        const now = new Date();
        const timeStr = `${now.getHours().toString().padStart(2, "0")}.${now.getMinutes().toString().padStart(2, "0")} WIB`;
        setLmsLastSyncTime(timeStr);
        setLmsSyncMessage(`✓ Nilai Modul ${selectedGradeModul} berhasil diperbarui (${timeStr})`);
        setTimeout(() => setLmsSyncMessage(null), 4000);
      } else {
        setLmsSyncMessage(data.error || "Gagal memperbarui nilai dari LMS.");
      }
    } catch (err: any) {
      setLmsSyncMessage("Koneksi ke API LMS terputus.");
    } finally {
      setIsLmsSyncing(false);
    }
  };

  // State Pertukaran Jadwal & Hibah (Official EDM Shift Swap & Hibah Engine)
  const [swaps, setSwaps] = useState<OfficialSwapItem[]>(INITIAL_OFFICIAL_SWAPS);
  const [swapType, setSwapType] = useState<"SWAP" | "HIBAH">("SWAP");
  const [swapModul, setSwapModul] = useState<1 | 2 | 3>(1);
  const [swapFilterModul, setSwapFilterModul] = useState<"ALL" | 1 | 2 | 3>("ALL");
  const [swapFilterStatus, setSwapFilterStatus] = useState<"ALL" | "APPROVED" | "PENDING" | "REJECTED">("ALL");
  const [requesterCode, setRequesterCode] = useState("MACY");
  const [shiftSourceNum, setShiftSourceNum] = useState<number>(6);
  const [shiftTargetNum, setShiftTargetNum] = useState<number>(15);
  const [replacementCode, setReplacementCode] = useState("MAYR");
  const [swapNote, setSwapNote] = useState("");
  // Hibah specific state:
  const [hibahCategory, setHibahCategory] = useState("Sakit (Surat Keterangan Dokter)");
  const [hibahProofPreview, setHibahProofPreview] = useState<string | null>(null);
  const [hibahProofFileName, setHibahProofFileName] = useState("");
  const [activeProofModal, setActiveProofModal] = useState<OfficialSwapItem | null>(null);
  const [editingSwap, setEditingSwap] = useState<OfficialSwapItem | null>(null);
  const [expandedShiftId, setExpandedShiftId] = useState<number | null>(null);
  const [showAllStudentsInShift, setShowAllStudentsInShift] = useState<Record<number, boolean>>({});

  // Hak Akses Wewenang:
  // 1. Yang berwenang lapor kecurangan: Admin dan Komdis
  const isUserKomdis =
    currentAssistantProfile.division === "Compliance & Integrity" ||
    currentAssistantProfile.code === "MACY" ||
    currentAssistantProfile.code === "DEVO" ||
    isComplianceAndIntegrity(sessionUser);

  const isUserAdmin =
    currentRole === "SUPER_ADMIN" ||
    currentRole === "ADMIN" ||
    getAssistantAccessLevel(sessionUser) === "SUPER_ADMIN" ||
    getAssistantAccessLevel(sessionUser) === "ADMIN_BESAR" ||
    getAssistantAccessLevel(sessionUser) === "ADMIN";

  const canReportCheating = isUserKomdis || isUserAdmin;

  // 2. Hak Akses Super Admin: Melihat akun dan password seluruh asisten (MACY & DEVO)
  // Admin biasa (ADMIN) tidak bisa melihat!
  const isSuperAdmin =
    (sessionUser === "MACY" ||
      sessionUser === "DEVO" ||
      currentRole === "SUPER_ADMIN" ||
      getAssistantAccessLevel(sessionUser) === "SUPER_ADMIN" ||
      getAssistantAccessLevel(sessionUser) === "ADMIN_BESAR") &&
    currentRole !== "ADMIN" &&
    currentRole !== "ASPRAK";

  const isAdminBesar = isSuperAdmin;

  const handleCopyPassword = (code: string, pass: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(pass);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    }
  };

  const togglePasswordVisibility = (code: string) => {
    setVisiblePasswordCodes((prev) => ({
      ...prev,
      [code]: !prev[code],
    }));
  };

  const handleSubmitCheatingReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportForm.name.trim() || !reportForm.description.trim()) {
      alert("Harap lengkapi nama mahasiswa dan deskripsi indikasi pelanggaran.");
      return;
    }
    const newReport = {
      id: `CR-${Date.now()}`,
      nim: reportForm.nim.trim() || "-",
      name: reportForm.name.trim().toUpperCase(),
      cls: reportForm.classCode,
      mod: reportForm.module,
      viol: reportForm.violationType,
      desc: reportForm.description.trim(),
      sanction: reportForm.sanction,
      status: "Investigasi Komdis",
      reporter: `[${currentAssistantProfile.code}] ${currentAssistantProfile.name}`,
      time:
        new Date().toLocaleDateString("id-ID", {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }) + " WIB",
    };

    const updated = [newReport, ...cheatingReports];
    setCheatingReports(updated);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("alpro_cheating_reports", JSON.stringify(updated));
      } catch (err) {}
    }
    void upsertCheatingReportToDb(newReport);
    setIsReportModalOpen(false);
    setReportForm({
      nim: "",
      name: "",
      classCode: "SI5004",
      module: "Modul 1",
      violationType: "Plagiarisme Kode Program",
      description: "",
      sanction: "Peringatan 1 (SP1)",
    });
  };

  const handleDeleteCheatingReport = (id: string) => {
    if (!confirm("Hapus catatan laporan kecurangan ini?")) return;
    const updated = cheatingReports.filter((r) => r.id !== id);
    setCheatingReports(updated);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("alpro_cheating_reports", JSON.stringify(updated));
      } catch (err) {}
    }
    void deleteCheatingReportFromDb(id);
  };

  const getShiftDetails = (shiftNum?: number) => {
    if (!shiftNum || shiftNum === 0) {
      return { classCode: "Hibah Lepas", day: "1 Arah", time: "Tanpa Balasan" };
    }
    const s = ALPRO_15_SHIFTS.find((shift) => shift.shiftNumber === shiftNum);
    if (!s) return { classCode: `Shift ${shiftNum}`, day: "Senin", time: "07.30 - 09.30" };
    return { classCode: s.classCode, day: s.day, time: s.timeDisplay };
  };


  const selectedClass = SI50_CLASSES.find((c) => c.code === selectedClassCode) || SI50_CLASSES[0];

  const handleAttendanceChange = (nim: string, status: "Hadir" | "Terlambat" | "Izin" | "Sakit" | "Alpa") => {
    setAttendance((prev) => {
      const next = { ...prev, [nim]: status };
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("EDM_STUDENT_ATTENDANCE_v1", JSON.stringify(next));
        } catch {}
      }
      return next;
    });

    setGradesByClass((prev) => {
      const copy = [...(prev[selectedClassCode] || getStudentsByClass(selectedClassCode, false))];
      const idx = copy.findIndex((s) => s.nim === nim);
      if (idx >= 0) {
        copy[idx] = { ...copy[idx], absensi: status };
        void upsertStudentGradeToDb({ modul: 1, classCode: selectedClassCode, ...copy[idx] }, sessionUser);
      } else {
        const baseStudent = (MOODLE_STUDENTS_BY_CLASS[selectedClassCode] || []).find((s) => s.nim === nim);
        if (baseStudent) {
          void upsertStudentGradeToDb(
            {
              modul: 1,
              classCode: selectedClassCode,
              nim: baseStudent.nim,
              name: baseStudent.name,
              assistantCode: (baseStudent as any).assistantCode,
              group: (baseStudent as any).group,
              enrollLms: (baseStudent as any).enrollLms || "SUDAH",
              absensi: status,
              warmingUp: baseStudent.warmingUp !== null ? String(baseStudent.warmingUp) : "",
              preTest: baseStudent.preTest !== null ? String(baseStudent.preTest) : "",
              practice: baseStudent.practice !== null ? String(baseStudent.practice) : "",
              jurnal: baseStudent.jurnal !== null ? String(baseStudent.jurnal) : "",
              postTest: baseStudent.postTest !== null ? String(baseStudent.postTest) : "",
              abnormalStatus: "",
            },
            sessionUser
          );
        }
      }
      return { ...prev, [selectedClassCode]: copy };
    });
  };

  const getActiveModuleGrades = (classCode: string, modul: 1 | 2 | 3 = selectedGradeModul): StudentGradeRow[] => {
    if (modul === 1) {
      return gradesByClass[classCode] || getStudentsByClass(classCode, false);
    }
    return gradesByModul[modul][classCode] || getStudentsByClass(classCode, true);
  };

  const handleGradeChange = (
    idx: number,
    field: "warmingUp" | "preTest" | "practice" | "jurnal" | "postTest",
    val: string
  ) => {
    if (gradeLocked) return;
    if (val !== "" && isNaN(Number(val))) return;
    const num = Number(val);
    if (num > 100) return;

    if (selectedGradeModul === 1) {
      setGradesByClass((prev) => {
        const copy = [...(prev[selectedClassCode] || getStudentsByClass(selectedClassCode, false))];
        if (copy[idx]) {
          copy[idx] = { ...copy[idx], [field]: val };
          void upsertStudentGradeToDb({ modul: 1, classCode: selectedClassCode, ...copy[idx] }, sessionUser);
        }
        return { ...prev, [selectedClassCode]: copy };
      });
    } else {
      const m = selectedGradeModul;
      setGradesByModul((prev) => {
        const modMap = { ...prev[m] };
        const copy = [...(modMap[selectedClassCode] || getStudentsByClass(selectedClassCode, true))];
        if (copy[idx]) {
          copy[idx] = { ...copy[idx], [field]: val };
          void upsertStudentGradeToDb({ modul: m, classCode: selectedClassCode, ...copy[idx] }, sessionUser);
        }
        modMap[selectedClassCode] = copy;
        return { ...prev, [m]: modMap };
      });
    }
  };

  const handleGradeMetaChange = (
    idx: number,
    field: "enrollLms" | "absensi" | "abnormalStatus",
    val: string
  ) => {
    if (gradeLocked) return;
    if (selectedGradeModul === 1) {
      setGradesByClass((prev) => {
        const copy = [...(prev[selectedClassCode] || getStudentsByClass(selectedClassCode, false))];
        if (copy[idx]) {
          copy[idx] = { ...copy[idx], [field]: val as any };
          void upsertStudentGradeToDb({ modul: 1, classCode: selectedClassCode, ...copy[idx] }, sessionUser);
        }
        return { ...prev, [selectedClassCode]: copy };
      });
    } else {
      const m = selectedGradeModul;
      setGradesByModul((prev) => {
        const modMap = { ...prev[m] };
        const copy = [...(modMap[selectedClassCode] || getStudentsByClass(selectedClassCode, true))];
        if (copy[idx]) {
          copy[idx] = { ...copy[idx], [field]: val as any };
          void upsertStudentGradeToDb({ modul: m, classCode: selectedClassCode, ...copy[idx] }, sessionUser);
        }
        modMap[selectedClassCode] = copy;
        return { ...prev, [m]: modMap };
      });
    }
  };

  const calcFinalScore = (row: StudentGradeRow, modul: 1 | 2 | 3 = selectedGradeModul) => {
    if (row.abnormalStatus === "TIDAK_MENGUMPULKAN" || row.abnormalStatus === "KECURANGAN") {
      return "0.00";
    }
    if (modul === 2) {
      // Modul 2 (Micro Tutoring): MT A (50%) + MT B (50%). Nilai Remedial (row.practice) TIDAK dikalkulasikan.
      const mtA = parseFloat(row.warmingUp) || 0;
      const mtB = parseFloat(row.preTest) || 0;
      const avg = Math.round(((mtA + mtB) / 2 + Number.EPSILON) * 100) / 100;
      return avg.toFixed(2);
    }
    const wu = parseFloat(row.warmingUp) || 0;
    const pre = parseFloat(row.preTest) || 0;
    const prac = parseFloat(row.practice) || 0;
    const jur = parseFloat(row.jurnal) || 0;
    const post = parseFloat(row.postTest) || 0;

    // Aturan Resmi EDM: Jika nilai Pre-Test <= 50, maka nilai Warming Up/TP menjadi 0
    const effectiveWU = pre <= 50 ? 0 : wu;

    // Bobot Resmi: Warming Up/TP (5%), Pre-Test (20%), Practice (15%), Jurnal (20%), Post-Test (40%)
    return ((effectiveWU * 0.05) + (pre * 0.20) + (prac * 0.15) + (jur * 0.20) + (post * 0.40)).toFixed(2);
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

  const handleExportCSV = () => {
    const list = getActiveModuleGrades(selectedClassCode, selectedGradeModul);
    if (selectedGradeModul === 2) {
      const headers = [
        "NIM",
        "Nama Lengkap",
        "Kelas",
        "Kode Asisten",
        "Grup",
        "Enroll LMS",
        "Absensi",
        "MT A (50%)",
        "MT A Asli (/21)",
        "MT B (50%)",
        "MT B Asli (/20)",
        "Nilai Total (MT A & MT B)",
        "Nilai Remedial (Tidak Dikalkulasi)",
        "Keterangan",
      ];
      const rows = list.map((r) => {
        const asprakCode = r.assistantCode || getAssistantCodeForStudent(r.nim, r.name);
        return [
          `"${r.nim}"`,
          `"${r.name}"`,
          `"${selectedClassCode}"`,
          `"${asprakCode}"`,
          `"${r.group || "-"}"`,
          `"${r.enrollLms || "-"}"`,
          `"${r.absensi || "-"}"`,
          r.warmingUp || "0",
          `"${formatRawScoreFromPct(r.warmingUp, 21) || "-"}"`,
          r.preTest || "0",
          `"${formatRawScoreFromPct(r.preTest, 20) || "-"}"`,
          calcFinalScore(r, 2),
          r.practice || "-",
          `"${r.abnormalStatus === "TIDAK_MENGUMPULKAN" ? "Tidak Mengumpulkan (0%)" : r.abnormalStatus === "KECURANGAN" ? "Kecurangan (0%)" : "Normal"}"`,
        ];
      });
      const csvContent =
        "data:text/csv;charset=utf-8," +
        [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `Rekap_Nilai_Alpro_Modul2_MT_${selectedClassCode}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    const headers = [
      "NIM",
      "Nama Lengkap",
      "Kelas",
      "Kode Asisten",
      "Grup",
      "Enroll LMS",
      "Absensi",
      "Warming Up/TP (5%)",
      "Pre-Test (20%)",
      "Practice (15%)",
      "Jurnal (20%)",
      "Post-Test (40%)",
      "Nilai Akhir",
      "Keterangan",
    ];
    const rows = list.map((r) => {
      const preVal = parseFloat(r.preTest) || 0;
      const wuVal = parseFloat(r.warmingUp) || 0;
      const effectiveWU = preVal <= 50 ? 0 : wuVal;
      const asprakCode = r.assistantCode || getAssistantCodeForStudent(r.nim, r.name);
      return [
        `"${r.nim}"`,
        `"${r.name}"`,
        `"${selectedClassCode}"`,
        `"${asprakCode}"`,
        `"${r.group || "-"}"`,
        `"${r.enrollLms || "-"}"`,
        `"${r.absensi || "-"}"`,
        effectiveWU,
        r.preTest || "0",
        r.practice || "0",
        r.jurnal || "0",
        r.postTest || "0",
        calcFinalScore(r),
        `"${r.abnormalStatus === "TIDAK_MENGUMPULKAN" ? "Tidak Mengumpulkan (0%)" : r.abnormalStatus === "KECURANGAN" ? "Kecurangan (0%)" : "Normal"}"`,
      ];
    });
    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Rekap_Nilai_Alpro_Modul${selectedGradeModul}_${selectedClassCode}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleProofUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setHibahProofFileName(file.name);
      const reader = new FileReader();
      reader.onload = (event) => {
        setHibahProofPreview(event.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAddSwap = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replacementCode || !shiftSourceNum) return;
    if (swapType === "SWAP" && !shiftTargetNum) return;

    const effectiveRequester = isUserAdmin ? requesterCode : sessionUser;
    const reqObj = getAssistantByCode(effectiveRequester) || currentAssistantProfile;
    const repObj = getAssistantByCode(replacementCode);
    const isHibah = swapType === "HIBAH";

    const newRecord: OfficialSwapItem = {
      id: Date.now(),
      requesterName: reqObj.name,
      requesterCode: reqObj.code,
      shiftSource: Number(shiftSourceNum),
      shiftTarget: isHibah ? 0 : Number(shiftTargetNum),
      replacementName: repObj ? repObj.name : replacementCode,
      replacementCode: repObj ? repObj.code : replacementCode,
      status: isComplianceAndIntegrity(sessionUser) ? "APPROVED" : "PENDING",
      note: swapNote.trim() || (isHibah ? `Hibah resmi jadwal praktikum (${hibahCategory})` : "Pertukaran resmi jadwal praktikum"),
      date: new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" }),
      modul: swapModul,
      swapType: isHibah ? "HIBAH" : "SWAP",
      hibahCategory: isHibah ? hibahCategory : undefined,
      hibahProofUrl: isHibah ? (hibahProofPreview || "/images/asprak-draft-2.jpg") : undefined,
      hibahProofName: isHibah ? (hibahProofFileName || "Bukti_Hibah_Shift.jpg") : undefined,
    };

    const updated = [newRecord, ...swaps];
    setSwaps(updated);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("alpro_official_swaps", JSON.stringify(updated));
      } catch (err) {}
    }
    void upsertShiftSwapToDb(newRecord);
    setSwapNote("");
    setHibahProofPreview(null);
    setHibahProofFileName("");
  };

  const handleSetSwapStatus = (
    id: string | number,
    newStatus: "APPROVED" | "PENDING" | "REJECTED"
  ) => {
    if (!isComplianceAndIntegrity(sessionUser)) return;
    setSwaps((prev) => {
      const updated = prev.map((s) => {
        if (s.id === id) {
          const nextSwap = { ...s, status: newStatus };
          void upsertShiftSwapToDb(nextSwap);
          return nextSwap;
        }
        return s;
      });
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("alpro_official_swaps", JSON.stringify(updated));
        } catch (err) {}
      }
      return updated;
    });
  };

  const handleToggleSwapStatus = (id: string | number) => {
    if (!isComplianceAndIntegrity(sessionUser)) return;
    setSwaps((prev) => {
      const updated = prev.map((s) => {
        if (s.id === id) {
          const nextStatus = s.status === "APPROVED" ? "PENDING" : "APPROVED";
          const nextSwap = { ...s, status: nextStatus as any };
          void upsertShiftSwapToDb(nextSwap);
          return nextSwap;
        }
        return s;
      });
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("alpro_official_swaps", JSON.stringify(updated));
        } catch (err) {}
      }
      return updated;
    });
  };

  const handleDeleteSwap = (id: string | number) => {
    if (!isComplianceAndIntegrity(sessionUser)) return;
    setSwaps((prev) => {
      const updated = prev.filter((s) => s.id !== id);
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("alpro_official_swaps", JSON.stringify(updated));
        } catch (err) {}
      }
      return updated;
    });
    void deleteShiftSwapFromDb(id);
  };

  const handleSaveEditedSwap = (updatedSwap: OfficialSwapItem) => {
    if (!isUserAdmin && !isUserKomdis) return;
    setSwaps((prev) => {
      const updated = prev.map((s) => (s.id === updatedSwap.id ? updatedSwap : s));
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("alpro_official_swaps", JSON.stringify(updated));
        } catch (err) {}
      }
      return updated;
    });
    void upsertShiftSwapToDb(updatedSwap);
    setEditingSwap(null);
  };

  return (
    <div className="flex flex-col lg:flex-row gap-6 items-start">
      {/* LEFT SIDEBAR — sticky, never scrolls with content */}
      <DashboardSidebar
        role={currentRole}
        activeTab={activeTab}
        onTabChange={(tab) => switchTab(tab)}
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
      />

      {/* RIGHT MAIN CONTENT AREA — only this column scrolls */}
      <div className="flex-1 w-full min-w-0 space-y-5 pb-28 sm:pb-8">
        
        {/* TOP SUB-HEADER (Matching Image 1) */}
        <DashboardHeader
          assistantCode={sessionUser}
          currentRole={currentRole}
          onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
        />

        {/* GLOBAL BACK NAVIGATION & BREADCRUMB (When inside any feature tab) */}
        {activeTab !== "dashboard" && activeTab !== "beranda" && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0e071a] p-3.5 sm:px-5 rounded-2xl border border-slate-200/80 dark:border-purple-950/60 shadow-xs transition-colors">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleBackNavigation}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/70 dark:hover:bg-purple-900 text-xs font-mono font-bold text-purple-700 dark:text-purple-300 border border-purple-200/80 dark:border-purple-800/60 transition-all cursor-pointer group shadow-2xs"
                title="Kembali ke layar sebelumnya"
              >
                <ArrowLeft size={15} className="group-hover:-translate-x-0.5 transition-transform" />
                <span>Kembali ke Beranda</span>
              </button>
              <span className="text-slate-300 dark:text-neutral-700 font-mono text-xs">/</span>
              <span className="text-xs font-mono font-bold text-slate-800 dark:text-neutral-200">
                {activeTab === "absensi" || activeTab === "praktikan" ? "Presensi & Nilai Praktikan" :
                 activeTab === "dokumentasi" ? "Dokumentasi Praktikum Lab EDM" :
                 activeTab === "jadwal_saya" ? "Jadwal Saya" :
                 activeTab === "pertukaran_shift" || activeTab === "swap" ? "Pertukaran Shift" :
                 activeTab === "jadwal_praktikum" ? "Jadwal Praktikum ALPRO 26/27" :
                 activeTab === "penilaian" ? "Penilaian Praktikan" :
                 activeTab === "modul" || activeTab === "informasi" ? "Modul & Silabus" :
                 activeTab === "komdis" ? "Laporan Pelanggaran Komdis" :
                 activeTab === "inventaris" ? "Inventaris & Hardware Lab" : "Profil Akun"}
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs font-mono text-slate-500 dark:text-neutral-400">
              <span className="hidden sm:inline">Shift Saat Ini:</span>
              <span className="font-bold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/60 px-2.5 py-1 rounded-lg border border-purple-200/60 dark:border-purple-900/40">
                Shift {ongoingShift.activeShift?.shiftNumber || 4} • {ongoingShift.activeShift?.className || "SI-50-04"}
              </span>
            </div>
          </div>
        )}

        {/* MOBILE & TABLET SLEEK TAB BAR (< lg) - Clean single-row, no duplicate clutter */}
        <div className="lg:hidden bg-white/95 dark:bg-[#0e071a]/95 backdrop-blur-md rounded-2xl p-2 border border-slate-200/80 dark:border-purple-950/60 shadow-xs transition-colors">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none touch-pan-x px-1">
            {[
              { id: "dashboard", label: "Beranda", icon: Home },
              { id: "absensi", label: "Praktikan", icon: CheckSquare },
              { id: "penilaian", label: "Penilaian", icon: Award },
              { id: "dokumentasi", label: "Dokumentasi", icon: Camera },
              { id: "jadwal_saya", label: "Jadwal Saya", icon: Calendar },
              { id: "modul", label: "Informasi", icon: Users },
              { id: "komdis", label: "Laporan", icon: Flag },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id || (tab.id === "dashboard" && activeTab === "beranda");
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchTab(tab.id)}
                  className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    isActive
                      ? "bg-purple-700 text-white shadow-xs font-bold"
                      : "bg-slate-100 dark:bg-neutral-800 text-slate-600 dark:text-neutral-400 hover:bg-slate-200"
                  }`}
                >
                  <Icon size={13} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
        
        {/* 1. BERANDA / DASHBOARD TAB */}
        {(activeTab === "dashboard" || activeTab === "beranda") && (
          <div className="space-y-6">

            {/* HERO GREETING BANNER WITH OFFICIAL EDM 3 MASCOTS */}
            <div className="relative rounded-[2rem] lg:rounded-[2.5rem] border border-purple-200/80 dark:border-purple-900/40 bg-gradient-to-br from-[#EFEAFF] via-[#F4EEFF] to-[#FCEEF8] p-5 sm:p-7 lg:p-8 shadow-sm overflow-hidden flex flex-col lg:flex-row lg:items-center justify-between gap-4 lg:gap-5 min-h-[240px] transition-all">
              
              {/* FULL PANORAMIC BACKGROUND — Desktop only (untouched!) */}
              <div className="hidden lg:block absolute inset-0 z-0 pointer-events-none select-none">
                <Image
                  src="/images/hero-bg-edm-3maskot.png"
                  alt="EDM Hero Background"
                  fill
                  priority
                  className="object-cover object-center"
                />
                <div className="absolute inset-0 bg-white/10 dark:bg-[#0e071a]/55" />
              </div>

              {/* Left Column: Greeting, Real SI'50 Class Chips & Action Button */}
              <div className="space-y-3 lg:space-y-3.5 max-w-md relative z-10">
                <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                  ALPRO • Peringatan • Modul 1
                </div>

                <div className="space-y-1">
                  <h1 className="text-2xl sm:text-3xl lg:text-[2.2rem] font-black text-slate-900 dark:text-white tracking-tight leading-[1.15]">
                    Semangat, {currentAssistantProfile.name.split(" ")[0]}!<br />
                    <span className="font-extrabold text-slate-800 dark:text-neutral-100 text-lg sm:text-2xl lg:text-[1.8rem]">
                      {duty.allMyShifts.reduce((acc, s) => acc + s.studentCount, 0) || 24} praktikan di kelas binaanmu.
                    </span>
                  </h1>
                </div>

                {/* Real Class Chips for current assistant */}
                <div className="flex flex-wrap items-center gap-2 pt-0.5 lg:pt-1">
                  {(duty.allMyShifts.length > 0
                    ? duty.allMyShifts.map((s) => ({ code: s.shift.classCode, name: s.shift.className }))
                    : [
                        { code: "SI5004", name: "SI-50-04" },
                        { code: "SI5005", name: "SI-50-05" },
                        { code: "SI5014", name: "SI-50-14" },
                      ]
                  ).map((cls) => (
                    <button
                      key={cls.code}
                      type="button"
                      onClick={() => {
                        setSelectedClassCode(cls.code);
                        switchTab("absensi");
                      }}
                      className="px-3.5 py-1.5 rounded-full bg-white dark:bg-white/10 hover:bg-purple-50 dark:hover:bg-white/20 text-slate-700 dark:text-neutral-200 text-xs font-mono font-bold border border-purple-200/80 dark:border-purple-800/60 shadow-2xs transition-all hover:scale-105 active:scale-95 cursor-pointer"
                    >
                      {cls.name}
                    </button>
                  ))}
                </div>

                {/* Primary Action Button + Carousel Dots Indicator */}
                <div className="flex items-center justify-between lg:justify-start gap-3 pt-1 lg:pt-2">
                  <button
                    type="button"
                    onClick={() => switchTab("absensi")}
                    className="px-6 py-2.5 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white text-xs sm:text-sm font-bold shadow-md hover:shadow-lg hover:scale-105 active:scale-95 transition-all cursor-pointer flex items-center gap-2"
                  >
                    <span>Isi penilaian</span>
                    <span className="text-base leading-none">→</span>
                  </button>

                  <div className="flex items-center gap-1.5 px-2">
                    <span className="w-2.5 h-1.5 rounded-full bg-purple-700 dark:bg-purple-400" />
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-300 dark:bg-neutral-600" />
                  </div>
                </div>
              </div>

              {/* Mobile / PWA Shortcut Mascot Frame (< lg only) — Shows all 3 mascots cleanly without cropping */}
              <div className="lg:hidden relative z-10 w-full -mx-1 px-1">
                <div className="relative w-full aspect-[16/8.2] rounded-2xl overflow-hidden bg-gradient-to-b from-[#EDE6FF]/40 to-[#FFFFFF]/40">
                  <Image
                    src="/images/edm-3maskot-cutout.png"
                    alt="3 Maskot EDM Laboratory"
                    fill
                    priority
                    className="object-contain object-bottom scale-[1.04]"
                  />
                </div>
              </div>

              {/* Spacer — mascots visible through panoramic background image on desktop */}
              <div className="hidden lg:block flex-1 min-h-[160px] pointer-events-none select-none" />

              {/* Right: Floating Status Card with Real Duty Telemetry */}
              <div className="relative z-10 w-full lg:w-72 rounded-3xl bg-white/95 dark:bg-[#120824]/90 backdrop-blur-md p-4 sm:p-5 border border-white/80 dark:border-purple-900/50 shadow-[0_10px_30px_rgba(109,40,217,0.06)] space-y-3 lg:self-center shrink-0">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-purple-700 dark:text-purple-300 font-bold">
                    MINGGU INI • MODUL 1
                  </span>
                  <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    {duty.isCurrentlyOnDuty ? "Sedang Shift" : "Aktif"}
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] text-slate-400 dark:text-neutral-400 font-medium">
                    Praktikum berikutnya:
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    {duty.isCurrentlyOnDuty
                      ? `Shift ${duty.activeShiftDetails?.shift.shiftNumber} (${duty.activeShiftDetails?.shift.className})`
                      : duty.nextUpcomingShift
                      ? `Shift ${duty.nextUpcomingShift.shift.shiftNumber} (${duty.nextUpcomingShift.shift.className})`
                      : "Jadwal modul selesai"}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-neutral-400">
                    {duty.nextUpcomingShift
                      ? `${duty.nextUpcomingShift.shift.day}, ${duty.nextUpcomingShift.shift.timeDisplay} WIB • ${duty.nextUpcomingShift.studentCount} praktikan`
                      : "Semua shift modul terlaksana"}
                  </div>
                </div>

                {/* Progress 1: Kelas terlaksana */}
                <div className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-neutral-800">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-slate-500 dark:text-neutral-400">Kelas terjadwal</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      <strong className="text-emerald-600 dark:text-emerald-400">{duty.allMyShifts.length || 3}</strong> / 15 shift SI&apos;50
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-500 rounded-full w-[80%]" />
                  </div>
                </div>

                {/* Progress 2: Praktikan dinilai */}
                <div className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-neutral-800">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-slate-500 dark:text-neutral-400">Praktikan terdaftar</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      <strong className="text-purple-600 dark:text-purple-400">{duty.allMyShifts.reduce((acc, s) => acc + s.studentCount, 0) || 24}</strong> praktikan
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                    <div className="h-full bg-purple-600 rounded-full w-[25%]" />
                  </div>
                </div>
              </div>
            </div>

            {/* PAPAN PENGUMUMAN RESMI (BROADCAST BPH / KOOR / KOMDIS) */}
            <BroadcastBanner canBroadcast={isUserAdmin} />

            {/* AKSES CEPAT (4 Illustrated Bento Cards with Real Metrics) */}
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                  Akses cepat
                </h3>
                <span className="text-xs font-mono text-slate-400 dark:text-neutral-500">
                  Quick Access • Modul 1
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
                {/* Card 1: Praktikan */}
                <div
                  onClick={() => switchTab("absensi")}
                  className="rounded-[1.85rem] p-3 sm:p-3.5 bg-gradient-to-b from-[#EFF5FF] via-[#E8F1FE] to-[#DFECFE] dark:from-[#0F1836] dark:via-[#0B122B] dark:to-[#070C1E] border border-blue-200/80 dark:border-blue-900/40 shadow-xs hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer group flex flex-col justify-between min-h-[280px] sm:min-h-[300px] relative overflow-hidden"
                >
                  <div className="relative flex-1 min-h-[185px] sm:min-h-[205px] w-full flex items-center justify-center -mb-8 sm:-mb-10 pt-2 z-0 group-hover:scale-105 transition-transform duration-300">
                    <PraktikanCardIllustration />
                  </div>

                  <div className="bg-white dark:bg-[#121B38] rounded-2xl p-3.5 shadow-[0_4px_18px_rgba(37,99,235,0.08)] dark:shadow-[0_4px_18px_rgba(0,0,0,0.4)] border border-blue-100/70 dark:border-blue-900/40 relative z-10 transition-colors">
                    <div className="flex items-center gap-2.5">
                      <div className="w-6 h-6 rounded-lg bg-[#2563EB] flex items-center justify-center text-white shrink-0 shadow-xs">
                        <CheckSquare size={13} strokeWidth={2.5} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white leading-tight">
                          Praktikan
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-neutral-400 mt-0.5 truncate">
                          {duty.allMyShifts.reduce((acc, s) => acc + s.studentCount, 0) || 24} praktikan · {duty.allMyShifts.length || 3} shift
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card 2: Dokumentasi */}
                <div
                  onClick={() => switchTab("dokumentasi")}
                  className="rounded-[1.85rem] p-3 sm:p-3.5 bg-gradient-to-b from-[#EEFAF3] via-[#E5F7EC] to-[#DCF3E5] dark:from-[#082216] dark:via-[#051A10] dark:to-[#03120B] border border-emerald-200/80 dark:border-emerald-900/40 shadow-xs hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer group flex flex-col justify-between min-h-[280px] sm:min-h-[300px] relative overflow-hidden"
                >
                  <div className="relative flex-1 min-h-[185px] sm:min-h-[205px] w-full flex items-center justify-center -mb-8 sm:-mb-10 pt-2 z-0 group-hover:scale-105 transition-transform duration-300">
                    <DokumentasiCardIllustration />
                  </div>

                  <div className="bg-white dark:bg-[#0E261B] rounded-2xl p-3.5 shadow-[0_4px_18px_rgba(16,185,129,0.08)] dark:shadow-[0_4px_18px_rgba(0,0,0,0.4)] border border-emerald-100/70 dark:border-emerald-900/40 relative z-10 transition-colors">
                    <div className="flex items-center gap-2.5">
                      <div className="w-6 h-6 rounded-lg bg-[#2563EB] flex items-center justify-center text-white shrink-0 shadow-xs">
                        <Camera size={13} strokeWidth={2.5} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white leading-tight">
                          Dokumentasi
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-neutral-400 mt-0.5 truncate">
                          Foto & video praktikum
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card 3: Jadwal Saya */}
                <div
                  onClick={() => switchTab("jadwal_saya")}
                  className="rounded-[1.85rem] p-3 sm:p-3.5 bg-gradient-to-b from-[#FFF3E8] via-[#FFEBD7] to-[#FFE2C5] dark:from-[#291708] dark:via-[#1F1105] dark:to-[#140A02] border border-amber-200/80 dark:border-amber-900/40 shadow-xs hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer group flex flex-col justify-between min-h-[280px] sm:min-h-[300px] relative overflow-hidden"
                >
                  <div className="relative flex-1 min-h-[185px] sm:min-h-[205px] w-full flex items-center justify-center -mb-8 sm:-mb-10 pt-2 z-0 group-hover:scale-105 transition-transform duration-300">
                    <JadwalCardIllustration />
                  </div>

                  <div className="bg-white dark:bg-[#2C190D] rounded-2xl p-3.5 shadow-[0_4px_18px_rgba(249,115,22,0.08)] dark:shadow-[0_4px_18px_rgba(0,0,0,0.4)] border border-amber-100/70 dark:border-amber-900/40 relative z-10 transition-colors">
                    <div className="flex items-center gap-2.5">
                      <div className="w-6 h-6 rounded-lg bg-[#2563EB] flex items-center justify-center text-white shrink-0 shadow-xs">
                        <Calendar size={13} strokeWidth={2.5} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white leading-tight">
                          Jadwal Saya
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-neutral-400 mt-0.5 truncate">
                          {duty.allMyShifts.length || 3} shift jaga ALPRO
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card 4: PPT Modul 1 */}
                <div className="rounded-[1.85rem] p-3 sm:p-3.5 bg-gradient-to-b from-[#F3EEFF] via-[#EAE2FD] to-[#DFD4FC] dark:from-[#1D1036] dark:via-[#150A29] dark:to-[#0D051C] border border-purple-200/80 dark:border-purple-900/40 shadow-xs hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between min-h-[280px] sm:min-h-[300px] relative overflow-hidden group">
                  <div className="relative flex-1 min-h-[185px] sm:min-h-[205px] w-full flex items-center justify-center -mb-8 sm:-mb-10 pt-2 z-0 group-hover:scale-105 transition-transform duration-300">
                    <SlideModulCardIllustration />
                  </div>

                  <div className="bg-white dark:bg-[#1A0E33] rounded-2xl p-3 shadow-[0_4px_18px_rgba(147,51,234,0.08)] dark:shadow-[0_4px_18px_rgba(0,0,0,0.4)] border border-purple-100/70 dark:border-purple-900/40 relative z-10 space-y-2 transition-colors">
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded-md bg-[#2563EB] flex items-center justify-center text-white shrink-0 shadow-xs">
                        <BookOpen size={11} strokeWidth={2.5} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-slate-900 dark:text-white leading-tight">
                          PPT Modul 1
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 dark:text-neutral-400 truncate">
                          Slide praktikum minggu ini
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 pt-0.5">
                      <a
                        href="https://drive.google.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 py-1 px-2.5 bg-[#1B64F2] hover:bg-blue-700 text-white rounded-full text-[11px] font-mono font-bold flex items-center justify-center gap-1 shadow-xs transition-colors cursor-pointer"
                        title="Unduh slide modul reguler"
                      >
                        <span>Reguler</span>
                        <span className="text-[10px]">↗</span>
                      </a>
                      <a
                        href="https://drive.google.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 py-1 px-2.5 bg-[#1B64F2] hover:bg-blue-700 text-white rounded-full text-[11px] font-mono font-bold flex items-center justify-center gap-1 shadow-xs transition-colors cursor-pointer"
                        title="Unduh slide modul kelas internasional"
                      >
                        <span>Inter</span>
                        <span className="text-[10px]">↗</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 2-COLUMN LOWER SECTION: PLOTTINGAN SAYA & KONTAK DOSEN (REAL DATA) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Plottingan saya with Real Assistant Duty Data */}
              <div className="lg:col-span-7 space-y-3">
                <div className="flex items-center justify-between pb-1">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                    Plottingan saya
                  </h3>
                  <button
                    type="button"
                    onClick={() => switchTab("jadwal_praktikum")}
                    className="text-xs font-mono font-semibold text-purple-700 dark:text-purple-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <span>Lihat semua</span>
                    <span>→</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {(duty.allMyShifts.length > 0
                    ? duty.allMyShifts
                    : ALPRO_15_SHIFTS.slice(0, 4).map((s) => ({
                        shift: s,
                        group: "A",
                        studentCount: 24,
                      }))
                  ).map((item) => (
                    <div
                      key={`my-shift-card-${item.shift.shiftNumber}`}
                      className="p-4 rounded-2xl bg-white dark:bg-[#120824] border border-slate-200/80 dark:border-purple-900/40 shadow-xs hover:shadow-md transition-all flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        {/* Green chalkboard/chart icon container matching Image 2 */}
                        <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/60 text-emerald-600 dark:text-emerald-400 flex flex-col items-center justify-center shrink-0 shadow-2xs">
                          <TrendingUp size={16} strokeWidth={2.5} />
                          <div className="flex items-center gap-0.5 text-[8px] font-mono font-bold mt-0.5">
                            <Users size={9} />
                            <span>{item.group}</span>
                          </div>
                        </div>

                        <div className="min-w-0">
                          <div className="font-bold text-sm sm:text-base text-slate-900 dark:text-white leading-tight">
                            {item.shift.className}
                          </div>
                          <div className="text-xs font-mono text-slate-500 dark:text-neutral-400 mt-0.5 flex items-center gap-1.5">
                            <Users size={11} className="text-slate-400" />
                            <span>Grup {item.group} • {item.studentCount} praktikan • {item.shift.day}, {item.shift.timeDisplay} WIB</span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedClassCode(item.shift.classCode);
                          switchTab("absensi");
                        }}
                        className="px-5 py-2 bg-[#2563EB] hover:bg-blue-700 text-white rounded-full text-xs font-bold font-mono shadow-xs hover:shadow-md transition-all active:scale-95 cursor-pointer shrink-0"
                      >
                        Buka
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right Column: Kontak dosen ALPRO Telkom University */}
              <div className="lg:col-span-5 space-y-3">
                <div className="flex items-center justify-between pb-1">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                    Kontak penting
                  </h3>
                  <button
                    type="button"
                    onClick={() => alert("Daftar Kontak Penting EDM Laboratory & Praktikum Algoritma & Pemrograman Telkom University")}
                    className="text-xs font-mono font-semibold text-purple-700 dark:text-purple-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <span>Lihat semua</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {[
                    {
                      initial: "MRT",
                      name: "Murahartawaty, S.T., M.T., Ph.D.",
                      classRange: "Pembina EDM Laboratory",
                      phone: "6281321275145",
                    },
                    {
                      initial: "DTP",
                      name: "Dita Pramesti, S.Si., M.Si.",
                      classRange: "Wakil Pembina EDM Laboratory",
                      phone: "628562034532",
                    },
                    {
                      initial: "ONP",
                      name: "Dr. Oktariani Nurul Pratiwi, S.Kom., M.T.",
                      classRange: "Dosen EDM",
                      phone: "6282121935060",
                    },
                    {
                      initial: "MAH",
                      name: "Muhammad Azani Hasibuan, S.Kom., M.T.I",
                      classRange: "Dosen EDM",
                      phone: "",
                    },
                    {
                      initial: "ALM",
                      name: "Andikanajmi Levi Maheswara",
                      classRange: "Koordinator Asisten EDM Laboratory",
                      phone: "628567867747",
                    },
                  ].map((d, idx) => (
                    <div
                      key={`dosen-${idx}-${d.initial}`}
                      className="p-3 sm:p-3.5 rounded-2xl bg-white dark:bg-[#120824] border border-slate-200/80 dark:border-purple-900/40 shadow-xs flex items-center justify-between gap-3 hover:border-purple-300 dark:hover:border-purple-700 transition-all"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Cyan/Blue Initial Bubble matching Image 2 */}
                        <div className="w-9 h-9 rounded-2xl bg-sky-100 dark:bg-sky-950/60 border border-sky-200/80 dark:border-sky-800/60 text-sky-700 dark:text-sky-300 font-mono font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs">
                          {d.initial}
                        </div>

                        <div className="min-w-0">
                          <div className="font-bold text-xs text-slate-900 dark:text-white truncate">
                            {d.name}
                          </div>
                          <div className="text-[10px] font-mono text-slate-500 dark:text-neutral-400 truncate mt-0.5">
                            {d.classRange}
                          </div>
                        </div>
                      </div>

                      {/* WhatsApp Circular Green Button (or muted state if no phone yet) */}
                      {d.phone ? (
                        <a
                          href={`https://wa.me/${d.phone}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-8 h-8 rounded-full bg-[#22C55E] hover:bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs transition-transform hover:scale-110 active:scale-95 cursor-pointer"
                          title={`Hubungi WhatsApp ${d.name}`}
                        >
                          <Phone size={14} className="fill-white" />
                        </a>
                      ) : (
                        <span
                          className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-400 font-mono text-[10px] font-medium shrink-0"
                          title="Nomor telepon belum tersedia"
                        >
                          Belum ada
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

          </div>
        )}

        {/* 2. ABSENSI TAB (DUAL: ABSENSI PRAKTIKAN & ABSENSI ASPRAK) */}
        {(activeTab === "absensi" || activeTab === "praktikan") && (
          <div className="bg-white dark:bg-[#0e071a] rounded-2xl p-6 sm:p-7 border border-slate-200/80 dark:border-purple-950/60 shadow-xs space-y-6 transition-colors">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-neutral-800 pb-5">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Manajemen Presensi & Absensi</h2>
                  <span className="text-[10px] font-mono font-bold bg-purple-100 dark:bg-purple-900/40 text-purple-900 dark:text-purple-300 px-2 py-0.5 rounded">
                    SI&apos;50
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-neutral-400 font-mono mt-1">
                  Pencatatan kehadiran mahasiswa dan presensi asisten yang bertugas pada shift.
                </p>
              </div>

              {/* Sub-tab switcher */}
              <div className="flex flex-wrap items-center bg-slate-100 dark:bg-neutral-900 p-1 rounded-xl border border-slate-200/60 dark:border-neutral-800 gap-1">
                <button
                  type="button"
                  onClick={() => setAbsensiSubTab("praktikan")}
                  className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    absensiSubTab === "praktikan" ? "bg-white dark:bg-neutral-800 text-slate-900 dark:text-white shadow-xs" : "text-slate-500 dark:text-neutral-400 hover:text-slate-800 dark:hover:text-white"
                  }`}
                >
                  Absensi Praktikan
                </button>
                <button
                  type="button"
                  onClick={() => setAbsensiSubTab("asprak")}
                  className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    absensiSubTab === "asprak" ? "bg-white dark:bg-neutral-800 text-slate-900 dark:text-white shadow-xs" : "text-slate-500 dark:text-neutral-400 hover:text-slate-800 dark:hover:text-white"
                  }`}
                >
                  Absensi Asprak & Komdis
                </button>
                <button
                  type="button"
                  onClick={() => switchTab("penilaian")}
                  className="px-3.5 py-2 rounded-lg text-xs font-bold font-mono text-purple-700 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/60 transition-all cursor-pointer"
                >
                  Penilaian LMS →
                </button>
              </div>
            </div>

            {/* SUB-VIEW 1: ABSENSI PRAKTIKAN */}
            {absensiSubTab === "praktikan" && (() => {
              const classStudents = MOODLE_STUDENTS_BY_CLASS[selectedClassCode] || [];
              const filteredStudents = classStudents.filter((std) => {
                const q = attendanceSearchQuery.toLowerCase();
                const asprakCode = ((std as any).assistantCode || getAssistantCodeForStudent(std.nim, std.name)).toLowerCase();
                return (
                  std.name.toLowerCase().includes(q) ||
                  std.nim.includes(q) ||
                  asprakCode.includes(q)
                );
              });
              const hadirCount = classStudents.filter((s) => (attendance[s.nim] || "Hadir") === "Hadir").length;
              const terlambatCount = classStudents.filter((s) => attendance[s.nim] === "Terlambat").length;
              const izinCount = classStudents.filter((s) => attendance[s.nim] === "Izin" || attendance[s.nim] === "Sakit").length;
              const alpaCount = classStudents.filter((s) => attendance[s.nim] === "Alpa").length;

              return (
                <div className="space-y-5">
                  {/* Class selector & telemetry bar */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 dark:bg-neutral-900/50 border border-slate-200/80 dark:border-neutral-800">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-xs font-mono font-bold text-slate-700 dark:text-neutral-300">Pilih Kelas:</span>
                      <select
                        value={selectedClassCode}
                        onChange={(e) => setSelectedClassCode(e.target.value)}
                        className="bg-white dark:bg-neutral-800 border border-slate-300 dark:border-neutral-700 rounded-lg px-3 py-1.5 text-xs font-mono font-bold text-purple-700 dark:text-purple-300 cursor-pointer"
                      >
                        {SI50_CLASSES.map((cls) => (
                          <option key={cls.code} value={cls.code}>
                            {cls.code} ({cls.defaultShift}) • {cls.totalStudents} Mhs
                          </option>
                        ))}
                      </select>

                      {/* Search in class */}
                      <div className="relative min-w-[200px]">
                        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          placeholder="Cari NIM / Nama / Kode Asprak..."
                          value={attendanceSearchQuery}
                          onChange={(e) => setAttendanceSearchQuery(e.target.value)}
                          className="w-full pl-8 pr-3 py-1 bg-white dark:bg-neutral-800 border border-slate-300 dark:border-neutral-700 rounded-lg text-xs font-mono placeholder:text-slate-400 focus:outline-none focus:border-purple-500"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">● Hadir: {hadirCount}</span>
                      <span className="text-amber-600 dark:text-amber-400 font-semibold">● Terlambat: {terlambatCount}</span>
                      <span className="text-purple-600 dark:text-purple-400 font-semibold">● Izin/Sakit: {izinCount}</span>
                      <span className="text-rose-600 dark:text-rose-400 font-semibold">● Alpa: {alpaCount}</span>
                    </div>
                  </div>

                  {/* Table Presensi Praktikan */}
                  <div className="border border-slate-200 dark:border-neutral-800 rounded-xl overflow-x-auto scrollbar-thin max-h-[500px]">
                    <table className="w-full text-left text-xs whitespace-nowrap min-w-[700px]">
                      <thead className="bg-[#0e071a] dark:bg-[#140826] text-white text-[10px] font-mono uppercase tracking-wider sticky top-0 z-10">
                        <tr>
                          <th className="px-5 py-3.5">NIM</th>
                          <th className="px-5 py-3.5">Nama Mahasiswa</th>
                          <th className="px-5 py-3.5">Kelas</th>
                          <th className="px-4 py-3.5 text-center">Asprak</th>
                          <th className="px-5 py-3.5">Status Kehadiran</th>
                          <th className="px-5 py-3.5 text-center">Catatan Komdis</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-neutral-800/80">
                        {filteredStudents.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="text-center py-8 text-slate-400 font-mono">
                              Tidak ada mahasiswa yang cocok dengan pencarian &quot;{attendanceSearchQuery}&quot;
                            </td>
                          </tr>
                        ) : (
                          filteredStudents.map((std) => {
                            const status = attendance[std.nim] || "Hadir";
                            const asprakCode = (std as any).assistantCode || getAssistantCodeForStudent(std.nim, std.name);
                            return (
                              <tr key={std.nim} className="hover:bg-slate-50 dark:hover:bg-neutral-900/60">
                                <td className="px-5 py-3 font-mono font-semibold text-slate-700 dark:text-neutral-300">{std.nim}</td>
                                <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">{std.name}</td>
                                <td className="px-5 py-3 font-mono text-purple-700 dark:text-purple-400 font-bold">{selectedClass.code}</td>
                                <td className="px-4 py-3 text-center">
                                  <span className="inline-flex items-center px-2.5 py-0.5 rounded text-[10px] font-mono font-extrabold bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 border border-purple-200/80 dark:border-purple-800/60">
                                    {asprakCode}
                                  </span>
                                </td>
                                <td className="px-5 py-3">
                                  <div className="flex gap-1.5">
                                    {(["Hadir", "Terlambat", "Izin", "Sakit", "Alpa"] as const).map((st) => (
                                      <button
                                        key={st}
                                        type="button"
                                        onClick={() => handleAttendanceChange(std.nim, st)}
                                        className={`px-2.5 py-1 rounded text-[10px] font-mono font-bold transition-all cursor-pointer ${
                                          status === st
                                            ? st === "Hadir"
                                              ? "bg-emerald-600 text-white"
                                              : st === "Terlambat"
                                              ? "bg-amber-600 text-white"
                                              : st === "Izin" || st === "Sakit"
                                              ? "bg-purple-600 text-white"
                                              : "bg-rose-600 text-white"
                                            : "bg-slate-100 dark:bg-neutral-800 text-slate-600 dark:text-neutral-400 hover:bg-slate-200 dark:hover:bg-neutral-700"
                                        }`}
                                      >
                                        {st}
                                      </button>
                                    ))}
                                  </div>
                                </td>
                                <td className="px-5 py-3 text-center">
                                  {status === "Terlambat" ? (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-mono text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800">
                                      <AlertTriangle size={11} /> Flag Komdis (+10m)
                                    </span>
                                  ) : (
                                    <span className="text-[10px] text-slate-400 font-mono">-</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}

            {/* SUB-VIEW 2: ABSENSI ASPRAK */}
            {absensiSubTab === "asprak" && (
              <div className="space-y-5">
                <div className="p-4 rounded-xl bg-purple-50/60 dark:bg-purple-950/30 border border-purple-200/60 dark:border-purple-900/40 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Shield size={20} className="text-purple-600 dark:text-purple-400" />
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white">Shift Asisten: {selectedClass.code} ({selectedClass.defaultShift})</h4>
                      <p className="text-[11px] text-slate-500 dark:text-neutral-400 font-mono">Diverifikasi oleh Komisi Disiplin (Komdis) & Koordinator Lab</p>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/60 px-3 py-1 rounded-full">
                    Sesi Berjalan
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(() => {
                    const shiftPlot = ALL_SHIFT_PLOTTINGS[selectedClass.shiftNumber];
                    const shiftAssistants = shiftPlot?.assistants || [];
                    if (shiftAssistants.length === 0) {
                      return (
                        <p className="text-xs text-slate-400 col-span-2 font-mono p-4">Belum ada asisten terplotting pada shift ini.</p>
                      );
                    }
                    return shiftAssistants.map((ast) => {
                      const profile = ALPRO_ASSISTANTS.find((a) => a.code === ast.assistantCode);
                      return (
                        <div key={ast.assistantCode} className="p-4 rounded-xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-[#0e071a] shadow-xs flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-purple-700 dark:bg-purple-900 text-white flex items-center justify-center font-mono font-bold text-sm">
                              {ast.assistantCode}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-900 dark:text-white">
                                  {profile?.name || ast.assistantCode}
                                </span>
                                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300 font-bold">
                                  Grup {ast.group}
                                </span>
                              </div>
                              <div className="text-[11px] font-mono text-slate-500 dark:text-neutral-400">
                                {ast.studentCount} Praktikan Binaan • {profile?.division || "Asisten Praktikum"}
                              </div>
                            </div>
                          </div>
                          <span className="text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded">
                            Tepat Waktu
                          </span>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 3. PENILAIAN PRAKTIKAN TAB (FORMAT REKAP EXCEL: MODUL 1-3, ENROLL LMS, ABSENSI, 5 KOMPONEN, COLORCODING) */}
        {activeTab === "penilaian" && (() => {
          const currentGrades = getActiveModuleGrades(selectedClassCode, selectedGradeModul);

          // List asprak yang mengampu di kelas ini
          const currentClassAspraks = Array.from(
            new Set(
              currentGrades
                .map((r) => r.assistantCode || getAssistantCodeForStudent(r.nim, r.name))
                .filter((c) => c && c !== "-")
            )
          ).sort();

          const filteredRows = currentGrades.filter((r) => {
            const asprakCode = r.assistantCode || getAssistantCodeForStudent(r.nim, r.name);
            if (selectedGradeAsprak !== "ALL" && asprakCode !== selectedGradeAsprak) {
              return false;
            }
            const q = gradeSearchQuery.toLowerCase();
            return (
              r.name.toLowerCase().includes(q) ||
              r.nim.includes(q) ||
              asprakCode.toLowerCase().includes(q) ||
              (r.group || "").toLowerCase().includes(q)
            );
          });

          // Statistik Kelas untuk Modul aktif
          const isModul2 = selectedGradeModul === 2;
          const hasGradedValue = (r: StudentGradeRow, m: 1 | 2 | 3) =>
            m === 2
              ? Boolean(r.warmingUp !== "" || r.preTest !== "" || r.abnormalStatus)
              : Boolean(
                  r.warmingUp !== "" ||
                    r.preTest !== "" ||
                    r.practice !== "" ||
                    r.jurnal !== "" ||
                    r.postTest !== "" ||
                    r.abnormalStatus
                );

          const gradedScores = filteredRows
            .filter((r) => hasGradedValue(r, selectedGradeModul))
            .map((r) => parseFloat(calcFinalScore(r, selectedGradeModul)) || 0);
          const classAverage = gradedScores.length > 0
            ? (gradedScores.reduce((acc, v) => acc + v, 0) / gradedScores.length).toFixed(2)
            : "0.00";
          const totalHadirCount = filteredRows.filter((r) => {
            const ab = (r.absensi || "").toUpperCase();
            return ab === "HADIR" || ab === "GANTI JADWAL";
          }).length;

          return (
            <div className="bg-white dark:bg-[#0e071a] rounded-2xl p-6 sm:p-7 border border-slate-200/80 dark:border-purple-950/60 shadow-xs space-y-5 transition-colors">
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-100 dark:border-neutral-800 pb-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Rekap &amp; Penilaian Praktikan</h2>
                    <span className="text-[10px] font-mono font-bold bg-purple-100 dark:bg-purple-900/40 text-purple-900 dark:text-purple-300 px-2 py-0.5 rounded">
                      LMS Telkom University
                    </span>
                    <span className="text-[10px] font-mono font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      <span>Course {LMS_ALPRO_METADATA.courseId} Synced ({lmsLastSyncTime})</span>
                    </span>
                    {lmsSyncMessage && (
                      <span className="text-[10px] font-mono font-bold bg-purple-50 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 px-2 py-0.5 rounded border border-purple-200 dark:border-purple-800 animate-fade-in">
                        {lmsSyncMessage}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-neutral-400 font-mono mt-1">
                    {isModul2
                      ? "Bobot Resmi Modul 2 (Mid Test): MT A (50%) + MT B (50%) = Nilai Total (MT A & MT B). Nilai Remedial tetap dicatat per praktikan namun TIDAK masuk kalkulasi Nilai Total."
                      : "Bobot Resmi EDM: Warming Up/TP (5%), Pre-Test (20%), Practice (15%), Jurnal (20%), Post-Test (40%). Ketentuan: Jika Pre-Test ≤ 50, maka nilai Warming Up = 0."}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Tombol Rekap Angkatan SI-50 */}
                  <button
                    type="button"
                    onClick={() => setShowRekapAngkatan((v) => !v)}
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer border ${
                      showRekapAngkatan
                        ? "bg-purple-600 text-white border-purple-600 shadow-xs"
                        : "bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800 hover:bg-purple-100"
                    }`}
                  >
                    <span>{showRekapAngkatan ? "Tutup Rekap SI-50" : "Rekap Angkatan SI-50"}</span>
                  </button>

                  {/* Tombol Sinkronisasi Live LMS */}
                  <button
                    type="button"
                    onClick={() => syncLiveGrades(selectedClassCode)}
                    disabled={isLmsSyncing}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-mono font-bold shadow-xs transition-all cursor-pointer disabled:opacity-60"
                    title="Tarik nilai terbaru langsung dari LMS CeLOE Telkom University"
                  >
                    <RotateCw size={13} className={isLmsSyncing ? "animate-spin" : ""} />
                    <span>{isLmsSyncing ? "Menyinkronkan..." : "Sinkronkan LMS"}</span>
                  </button>

                  {/* Tombol Pengaturan Token LMS */}
                  <button
                    type="button"
                    onClick={() => setIsLmsTokenModalOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 dark:bg-neutral-800 text-slate-700 dark:text-neutral-300 hover:bg-slate-200 dark:hover:bg-neutral-700 rounded-xl text-xs font-mono font-bold transition-colors cursor-pointer"
                    title="Atur token Moodle LMS"
                  >
                    <KeyRound size={13} className="text-purple-600 dark:text-purple-400" />
                    <span>Token LMS</span>
                  </button>

                  <Link
                    href="/dashboard/assistant/grading"
                    className="flex items-center gap-1.5 px-3 py-2 bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/60 rounded-xl text-xs font-mono font-bold border border-purple-200 dark:border-purple-800/60 transition-colors"
                  >
                    <span>Spreadsheet Lengkap</span>
                    <ArrowUpRight size={14} />
                  </Link>

                  <button
                    type="button"
                    onClick={() => setGradeLocked(!gradeLocked)}
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold font-mono uppercase transition-colors cursor-pointer ${
                      gradeLocked
                        ? "bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-200"
                        : "bg-slate-100 dark:bg-neutral-800 text-slate-700 dark:text-neutral-300 hover:bg-slate-200 dark:hover:bg-neutral-700"
                    }`}
                  >
                    <Lock size={13} />
                    {gradeLocked ? "Terkunci" : "Kunci"}
                  </button>

                  <button
                    type="button"
                    onClick={handleExportCSV}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-[#7C3AED] hover:bg-[#6D28D9] text-white rounded-xl text-xs font-bold font-mono uppercase shadow-sm cursor-pointer transition-all"
                  >
                    <Download size={13} />
                    Export .csv
                  </button>
                </div>
              </div>

              {/* Panel Rekap Angkatan SI-50 (Sesuai Sheet Rekap Utama Excel) */}
              {showRekapAngkatan && (
                <div className="bg-slate-50 dark:bg-neutral-900/70 border border-purple-200 dark:border-purple-900/60 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-purple-800 dark:text-purple-300">
                        Rata-Rata Nilai &amp; Kehadiran Praktikum Alpro 2026 — Angkatan SI-50 (Modul {selectedGradeModul})
                      </h3>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-neutral-400">
                        Klik kelas untuk langsung membuka lembar penilaian kelas tersebut.
                      </p>
                    </div>
                    <span className="text-xs font-mono font-bold bg-purple-600 text-white px-2.5 py-1 rounded-lg">
                      Total 576 Praktikan (15 Kelas)
                    </span>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-8 gap-2">
                    {SI50_CLASSES.map((cls) => {
                      const clsRows = getActiveModuleGrades(cls.code, selectedGradeModul);
                      const clsScored = clsRows
                        .filter((r) => hasGradedValue(r, selectedGradeModul))
                        .map((r) => parseFloat(calcFinalScore(r, selectedGradeModul)) || 0);
                      const clsAvg = clsScored.length > 0
                        ? (clsScored.reduce((a, b) => a + b, 0) / clsScored.length).toFixed(2)
                        : "-";
                      const clsHadir = clsRows.filter((r) => {
                        const ab = (r.absensi || "").toUpperCase();
                        return ab === "HADIR" || ab === "GANTI JADWAL";
                      }).length;
                      const isActive = cls.code === selectedClassCode;
                      return (
                        <button
                          key={cls.code}
                          type="button"
                          onClick={() => {
                            setSelectedClassCode(cls.code);
                            setSelectedGradeAsprak("ALL");
                          }}
                          className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                            isActive
                              ? "bg-purple-600 text-white border-purple-600 shadow-xs"
                              : "bg-white dark:bg-neutral-900 border-slate-200 dark:border-neutral-800 hover:border-purple-400"
                          }`}
                        >
                          <div className={`text-[10px] font-mono font-bold ${isActive ? "text-purple-100" : "text-slate-500 dark:text-neutral-400"}`}>
                            {cls.name}
                          </div>
                          <div className={`text-sm font-mono font-extrabold mt-0.5 ${isActive ? "text-white" : "text-purple-700 dark:text-purple-300"}`}>
                            {clsAvg}
                          </div>
                          <div className={`text-[10px] font-mono ${isActive ? "text-purple-200" : "text-slate-400 dark:text-neutral-500"}`}>
                            Hadir: {clsHadir}/{clsRows.length}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Modul Selector + Class switcher & search bar & Asprak filter */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-neutral-900/50 border border-slate-200 dark:border-neutral-800">
                <div className="flex flex-wrap items-center gap-3">
                  {/* Selector Modul 1 / 2 / 3 */}
                  <div className="inline-flex rounded-lg bg-white dark:bg-neutral-800 border border-slate-300 dark:border-neutral-700 p-0.5">
                    {([1, 2, 3] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setSelectedGradeModul(m)}
                        className={`px-2.5 py-1 rounded-md text-xs font-mono font-bold transition-all cursor-pointer ${
                          selectedGradeModul === m
                            ? "bg-purple-600 text-white shadow-2xs"
                            : "text-slate-600 dark:text-neutral-400 hover:text-purple-700"
                        }`}
                      >
                        MODUL {m}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-slate-700 dark:text-neutral-300 shrink-0">Kelas:</span>
                    <select
                      value={selectedClassCode}
                      onChange={(e) => {
                        setSelectedClassCode(e.target.value);
                        setSelectedGradeAsprak("ALL");
                      }}
                      className="bg-white dark:bg-neutral-800 border border-slate-300 dark:border-neutral-700 rounded-lg px-3 py-1.5 text-xs font-mono font-bold text-purple-700 dark:text-purple-300 cursor-pointer"
                    >
                      {SI50_CLASSES.map((cls) => (
                        <option key={cls.code} value={cls.code}>
                          {cls.code} ({cls.name}) • {cls.totalStudents} Mhs
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Filter Asprak Pengampu */}
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-slate-700 dark:text-neutral-300 shrink-0">Asprak:</span>
                    <select
                      value={selectedGradeAsprak}
                      onChange={(e) => setSelectedGradeAsprak(e.target.value)}
                      className="bg-white dark:bg-neutral-800 border border-slate-300 dark:border-neutral-700 rounded-lg px-3 py-1.5 text-xs font-mono font-bold text-purple-700 dark:text-purple-300 cursor-pointer"
                    >
                      <option value="ALL">Semua Asprak ({currentGrades.length} Mhs)</option>
                      {currentClassAspraks.map((code) => {
                        const asst = getAssistantByCode(code);
                        const count = currentGrades.filter(
                          (r) => (r.assistantCode || getAssistantCodeForStudent(r.nim, r.name)) === code
                        ).length;
                        return (
                          <option key={code} value={code}>
                            [{code}] {asst ? asst.name.split(" ").slice(0, 2).join(" ") : code} ({count} Mhs)
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {/* Quick Filter: Binaan Saya */}
                  {currentClassAspraks.includes(sessionUser) && (
                    <button
                      type="button"
                      onClick={() => setSelectedGradeAsprak(selectedGradeAsprak === sessionUser ? "ALL" : sessionUser)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                        selectedGradeAsprak === sessionUser
                          ? "bg-purple-600 text-white shadow-xs"
                          : "bg-purple-100 hover:bg-purple-200 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300 border border-purple-200 dark:border-purple-800"
                      }`}
                      title={`Tampilkan hanya praktikan binaan ${sessionUser}`}
                    >
                      Binaan Saya ({sessionUser})
                    </button>
                  )}
                </div>

                <div className="relative min-w-[210px]">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Cari praktikan / asprak / grup..."
                    value={gradeSearchQuery}
                    onChange={(e) => setGradeSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-neutral-800 border border-slate-300 dark:border-neutral-700 rounded-lg text-xs font-mono placeholder:text-slate-400 focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              {/* Spreadsheet Table Format Rekap Excel: NIM, NAMA, ASISTEN, GRUP, ENROLL LMS, ABSENSI, 5 KOMPONEN, NILAI AKHIR, KET */}
              <div className="border border-slate-200 dark:border-neutral-800 rounded-xl overflow-x-auto scrollbar-thin max-h-[540px]">
                <table className="w-full text-left text-xs whitespace-nowrap min-w-[1180px]">
                  <thead className="bg-[#0e071a] dark:bg-[#140826] text-white text-[10px] font-mono uppercase tracking-wider sticky top-0 z-10">
                    <tr>
                      <th className="px-4 py-3.5">NIM</th>
                      <th className="px-4 py-3.5">Nama Lengkap</th>
                      <th className="px-2.5 py-3.5 text-center text-purple-200">Asprak</th>
                      <th className="px-2 py-3.5 text-center text-purple-200">Grup</th>
                      <th className="px-2.5 py-3.5 text-center text-purple-200">Enroll LMS</th>
                      <th className="px-2.5 py-3.5 text-center text-purple-200">Absensi M{selectedGradeModul}</th>
                      {isModul2 ? (
                        <>
                          <th className="px-3 py-3.5 text-right w-40 text-purple-200">MT A (50% • /21)</th>
                          <th className="px-3 py-3.5 text-right w-40 text-purple-200">MT B (50% • /20)</th>
                          <th className="px-4 py-3.5 text-right text-emerald-300">Nilai Total (MT A &amp; MT B)</th>
                          <th className="px-3 py-3.5 text-right w-32 text-amber-200">Remedial (Tdk Dikalkulasi)</th>
                        </>
                      ) : (
                        <>
                          <th className="px-2 py-3.5 text-right w-22 text-purple-200">Warming Up (5%)</th>
                          <th className="px-2 py-3.5 text-right w-20 text-purple-200">Pre-Test (20%)</th>
                          <th className="px-2 py-3.5 text-right w-20 text-purple-200">Practice (15%)</th>
                          <th className="px-2 py-3.5 text-right w-20 text-purple-200">Jurnal (20%)</th>
                          <th className="px-2 py-3.5 text-right w-20 text-purple-200">Post-Test (40%)</th>
                          <th className="px-4 py-3.5 text-right text-purple-300">Nilai Akhir</th>
                        </>
                      )}
                      <th className="px-3 py-3.5 text-center text-purple-200">Ket</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-neutral-800/80">
                    {filteredRows.length === 0 ? (
                      <tr>
                        <td colSpan={isModul2 ? 11 : 13} className="text-center py-8 text-slate-400 font-mono">
                          Tidak ada mahasiswa yang cocok dengan filter pencarian &quot;{gradeSearchQuery}&quot;
                        </td>
                      </tr>
                    ) : (
                      filteredRows.map((row) => {
                        const originalIdx = currentGrades.findIndex((g) => g.nim === row.nim);
                        const vPre = parseFloat(row.preTest) || 0;
                        const vWU = parseFloat(row.warmingUp) || 0;
                        const isWuVoid = !isModul2 && vPre <= 50 && vWU > 0;
                        const asprakCode = row.assistantCode || getAssistantCodeForStudent(row.nim, row.name);
                        const asstProfile = getAssistantByCode(asprakCode);
                        const enrollVal = row.enrollLms || "";
                        const absVal = (row.absensi || "").toUpperCase();
                        const isTidakMengumpulkan = row.abnormalStatus === "TIDAK_MENGUMPULKAN";
                        const isKecurangan = row.abnormalStatus === "KECURANGAN";

                        return (
                          <tr
                            key={row.nim}
                            className={
                              isKecurangan
                                ? "bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100/70"
                                : isTidakMengumpulkan
                                ? "bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100/70"
                                : "hover:bg-slate-50 dark:hover:bg-neutral-900/60"
                            }
                          >
                            <td className="px-4 py-2.5 font-mono font-semibold text-slate-700 dark:text-neutral-300">{row.nim}</td>
                            <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-white">{row.name}</td>
                            <td className="px-2.5 py-2.5 text-center">
                              <span
                                className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-extrabold bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 border border-purple-200/80 dark:border-purple-800/60 shadow-2xs"
                                title={asstProfile ? `${asstProfile.name} (${asstProfile.position})` : `Asprak Pengampu: ${asprakCode}`}
                              >
                                {asprakCode}
                              </span>
                            </td>
                            <td className="px-2 py-2.5 text-center font-mono font-bold text-slate-600 dark:text-neutral-300">
                              {row.group || "-"}
                            </td>
                            <td className="px-2.5 py-2.5 text-center">
                              <select
                                value={enrollVal}
                                disabled={gradeLocked}
                                onChange={(e) => handleGradeMetaChange(originalIdx, "enrollLms", e.target.value)}
                                className={`text-[10px] font-mono font-bold px-2 py-1 rounded border cursor-pointer ${
                                  enrollVal === "SUDAH"
                                    ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                                    : enrollVal === "BELUM"
                                    ? "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                                    : "bg-slate-50 dark:bg-neutral-900 text-slate-500 dark:text-neutral-400 border-slate-200 dark:border-neutral-700"
                                }`}
                              >
                                <option value="">-</option>
                                <option value="SUDAH">SUDAH</option>
                                <option value="BELUM">BELUM</option>
                              </select>
                            </td>
                            <td className="px-2.5 py-2.5 text-center">
                              <select
                                value={absVal}
                                disabled={gradeLocked}
                                onChange={(e) => handleGradeMetaChange(originalIdx, "absensi", e.target.value)}
                                className={`text-[10px] font-mono font-bold px-2 py-1 rounded border cursor-pointer ${
                                  absVal === "HADIR"
                                    ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                                    : absVal === "GANTI JADWAL"
                                    ? "bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800"
                                    : absVal === "TIDAK HADIR"
                                    ? "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                                    : absVal === "IZIN" || absVal === "SAKIT"
                                    ? "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                                    : "bg-slate-50 dark:bg-neutral-900 text-slate-500 dark:text-neutral-400 border-slate-200 dark:border-neutral-700"
                                }`}
                              >
                                <option value="">-</option>
                                <option value="HADIR">HADIR</option>
                                <option value="GANTI JADWAL">GANTI JADWAL</option>
                                <option value="TIDAK HADIR">TIDAK HADIR</option>
                                <option value="IZIN">IZIN</option>
                                <option value="SAKIT">SAKIT</option>
                              </select>
                            </td>
                            {isModul2 ? (
                              <>
                                {/* MT A (50%) -> disimpan di row.warmingUp untuk Modul 2 (skala asli CeLOE /21) */}
                                <td className="px-3 py-2">
                                  <div className="flex items-center justify-end gap-1.5">
                                    <input
                                      type="text"
                                      value={row.warmingUp}
                                      disabled={gradeLocked}
                                      onChange={(e) => handleGradeChange(originalIdx, "warmingUp", e.target.value)}
                                      placeholder="-"
                                      className="w-16 bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 rounded px-2 py-1 text-right font-mono text-xs text-slate-900 dark:text-white focus:border-purple-500"
                                      title="Nilai MT A skala 0–100 (Bobot 50%)"
                                    />
                                    {formatRawScoreFromPct(row.warmingUp, 21) && (
                                      <span
                                        className="shrink-0 px-1.5 py-0.5 rounded bg-purple-50 dark:bg-purple-950/60 border border-purple-200/80 dark:border-purple-800/60 text-[10px] font-mono font-bold text-purple-700 dark:text-purple-300 whitespace-nowrap"
                                        title="Skor asli di CeLOE (maks 21)"
                                      >
                                        {formatRawScoreFromPct(row.warmingUp, 21)}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                {/* MT B (50%) -> disimpan di row.preTest untuk Modul 2 (skala asli CeLOE /20) */}
                                <td className="px-3 py-2">
                                  <div className="flex items-center justify-end gap-1.5">
                                    <input
                                      type="text"
                                      value={row.preTest}
                                      disabled={gradeLocked}
                                      onChange={(e) => handleGradeChange(originalIdx, "preTest", e.target.value)}
                                      placeholder="-"
                                      className="w-16 bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 rounded px-2 py-1 text-right font-mono text-xs text-slate-900 dark:text-white focus:border-purple-500"
                                      title="Nilai MT B skala 0–100 (Bobot 50%)"
                                    />
                                    {formatRawScoreFromPct(row.preTest, 20) && (
                                      <span
                                        className="shrink-0 px-1.5 py-0.5 rounded bg-purple-50 dark:bg-purple-950/60 border border-purple-200/80 dark:border-purple-800/60 text-[10px] font-mono font-bold text-purple-700 dark:text-purple-300 whitespace-nowrap"
                                        title="Skor asli di CeLOE (maks 20)"
                                      >
                                        {formatRawScoreFromPct(row.preTest, 20)}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                {/* Nilai Total MT A & MT B (50:50, Remedial TIDAK dihitung) */}
                                <td
                                  className={`px-4 py-2.5 text-right font-mono font-extrabold text-sm ${
                                    isKecurangan
                                      ? "text-rose-600 dark:text-rose-400"
                                      : isTidakMengumpulkan
                                      ? "text-amber-600 dark:text-amber-400"
                                      : "text-emerald-700 dark:text-emerald-400"
                                  }`}
                                  title="50% MT A + 50% MT B (Nilai Remedial tidak dikalkulasikan)"
                                >
                                  {row.warmingUp === "" && row.preTest === "" && !row.abnormalStatus
                                    ? "-"
                                    : calcFinalScore(row, 2)}
                                </td>
                                {/* Nilai Remedial -> disimpan di row.practice untuk Modul 2, TIDAK dikalkulasikan */}
                                <td className="px-3 py-2">
                                  <input
                                    type="text"
                                    value={row.practice}
                                    disabled={gradeLocked}
                                    onChange={(e) => handleGradeChange(originalIdx, "practice", e.target.value)}
                                    placeholder="-"
                                    className="w-full bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 rounded px-2.5 py-1 text-right font-mono text-xs text-amber-900 dark:text-amber-200 focus:border-amber-500"
                                    title="Nilai Remedial (Hanya pencatatan, tidak masuk kalkulasi Nilai Total MT A & MT B)"
                                  />
                                </td>
                              </>
                            ) : (
                              <>
                                <td className="px-2 py-2">
                                  <input
                                    type="text"
                                    value={row.warmingUp}
                                    disabled={gradeLocked}
                                    onChange={(e) => handleGradeChange(originalIdx, "warmingUp", e.target.value)}
                                    placeholder="0"
                                    className={`w-full bg-slate-50 dark:bg-neutral-900 border rounded px-2 py-1 text-right font-mono text-xs focus:border-purple-500 ${
                                      isWuVoid
                                        ? "border-amber-400 dark:border-amber-600/80 line-through text-slate-400 dark:text-neutral-500 bg-amber-50/50 dark:bg-amber-950/20"
                                        : "border-slate-200 dark:border-neutral-700 text-slate-900 dark:text-white"
                                    }`}
                                    title={isWuVoid ? "Nilai Warming Up dihitung 0 karena nilai Pre-Test ≤ 50" : undefined}
                                  />
                                  {isWuVoid && (
                                    <span className="block text-[9px] font-mono text-amber-600 dark:text-amber-400 font-bold text-right mt-0.5 leading-none">
                                      Hangus (Pre ≤ 50)
                                    </span>
                                  )}
                                </td>
                                <td className="px-2 py-2">
                                  <input
                                    type="text"
                                    value={row.preTest}
                                    disabled={gradeLocked}
                                    onChange={(e) => handleGradeChange(originalIdx, "preTest", e.target.value)}
                                    placeholder="0"
                                    className="w-full bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 rounded px-2 py-1 text-right font-mono text-xs text-slate-900 dark:text-white focus:border-purple-500"
                                  />
                                </td>
                                <td className="px-2 py-2">
                                  <input
                                    type="text"
                                    value={row.practice}
                                    disabled={gradeLocked}
                                    onChange={(e) => handleGradeChange(originalIdx, "practice", e.target.value)}
                                    placeholder="0"
                                    className="w-full bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 rounded px-2 py-1 text-right font-mono text-xs text-slate-900 dark:text-white focus:border-purple-500"
                                  />
                                </td>
                                <td className="px-2 py-2">
                                  <input
                                    type="text"
                                    value={row.jurnal}
                                    disabled={gradeLocked}
                                    onChange={(e) => handleGradeChange(originalIdx, "jurnal", e.target.value)}
                                    placeholder="0"
                                    className="w-full bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 rounded px-2 py-1 text-right font-mono text-xs text-slate-900 dark:text-white focus:border-purple-500"
                                  />
                                </td>
                                <td className="px-2 py-2">
                                  <input
                                    type="text"
                                    value={row.postTest}
                                    disabled={gradeLocked}
                                    onChange={(e) => handleGradeChange(originalIdx, "postTest", e.target.value)}
                                    placeholder="0"
                                    className="w-full bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 rounded px-2 py-1 text-right font-mono text-xs text-slate-900 dark:text-white focus:border-purple-500"
                                  />
                                </td>
                                <td className={`px-4 py-2.5 text-right font-mono font-bold text-sm ${
                                  isKecurangan
                                    ? "text-rose-600 dark:text-rose-400"
                                    : isTidakMengumpulkan
                                    ? "text-amber-600 dark:text-amber-400"
                                    : "text-purple-700 dark:text-purple-400"
                                }`}>
                                  {calcFinalScore(row, selectedGradeModul)}
                                </td>
                              </>
                            )}
                            <td className="px-3 py-2.5 text-center">
                              <select
                                value={row.abnormalStatus || ""}
                                disabled={gradeLocked}
                                onChange={(e) => handleGradeMetaChange(originalIdx, "abnormalStatus", e.target.value)}
                                className={`text-[10px] font-mono font-bold px-1.5 py-1 rounded border cursor-pointer ${
                                  isKecurangan
                                    ? "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/70 dark:text-rose-300"
                                    : isTidakMengumpulkan
                                    ? "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-300"
                                    : "bg-slate-50 dark:bg-neutral-900 text-slate-500 dark:text-neutral-400 border-slate-200 dark:border-neutral-700"
                                }`}
                                title="Colorcoding Nilai Abnormal"
                              >
                                <option value="">Normal</option>
                                <option value="TIDAK_MENGUMPULKAN">Tdk Kumpul (0%)</option>
                                <option value="KECURANGAN">Kecurangan (0%)</option>
                              </select>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Footer Ringkasan Kelas & Colorcoding Nilai Abnormal (Sesuai Format Excel) */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-neutral-800">
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
                  <div className="flex items-center gap-2 bg-purple-50 dark:bg-purple-950/50 border border-purple-200 dark:border-purple-800 px-3 py-1.5 rounded-lg">
                    <span className="text-slate-600 dark:text-neutral-400 font-bold">RATA-RATA MODUL {selectedGradeModul}:</span>
                    <span className="text-sm font-extrabold text-purple-700 dark:text-purple-300">{classAverage}</span>
                  </div>
                  <div className="flex items-center gap-2 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 rounded-lg">
                    <span className="text-slate-600 dark:text-neutral-400 font-bold">TOTAL KEHADIRAN MODUL {selectedGradeModul}:</span>
                    <span className="text-sm font-extrabold text-emerald-700 dark:text-emerald-300">
                      {totalHadirCount} / {filteredRows.length}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                  <span className="font-bold text-slate-500 dark:text-neutral-400 uppercase">Colorcoding Nilai Abnormal:</span>
                  <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 font-bold">
                    Tidak Mengumpulkan → Final 0%
                  </span>
                  <span className="px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800 font-bold">
                    Kecurangan → Final 0%
                  </span>
                </div>
              </div>
            </div>
          );
        })()}

        {/* 4. DOKUMENTASI RUANGAN TAB - FORMULIR & REKAP 15 SHIFT */}
        {activeTab === "dokumentasi" && (
          <div className="bg-white rounded-2xl p-5 sm:p-7 border border-slate-200/80 shadow-xs space-y-6 transition-colors">
            
            {/* Header Dokumentasi */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                    Dokumentasi Standarisasi Ruang Lab
                  </h2>
                  <span className="text-[10px] font-mono font-bold bg-purple-100 text-purple-700 px-2.5 py-0.5 rounded-full border border-purple-200">
                    3 Fase Operasional
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-mono mt-1">
                  Pencatatan kondisi fisik &amp; aktivitas lab R1 Lantai 8 TULT: Sebelum, Sedang, dan Sesudah praktikum.
                </p>
              </div>

              {/* Lab Location & Cloud Status */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono font-medium text-slate-700">
                  <MapPin size={13} className="text-purple-600" />
                  <span>R1 Lt. 8 TULT</span>
                </div>

                <span
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-mono font-semibold border ${
                    docSyncStatus === "error"
                      ? "bg-amber-50 border-amber-200 text-amber-700"
                      : docSyncStatus === "syncing"
                        ? "bg-blue-50 border-blue-200 text-blue-700"
                        : "bg-emerald-50 border-emerald-200 text-emerald-700"
                  }`}
                >
                  {docSyncStatus === "syncing"
                    ? "Menyinkronkan..."
                    : docSyncStatus === "error"
                      ? "Offline / Gagal Cloud"
                      : "Cloud Terhubung"}
                </span>
              </div>
            </div>

            {/* Sub-Tab Switcher: Formulir vs Rekap 15 Shift */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200/80 gap-1">
                <button
                  type="button"
                  onClick={() => setDocSubTab("formulir")}
                  className={`px-4 py-2 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                    docSubTab === "formulir"
                      ? "bg-white text-purple-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Formulir Dokumentasi
                </button>
                <button
                  type="button"
                  onClick={() => setDocSubTab("rekap")}
                  className={`px-4 py-2 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                    docSubTab === "rekap"
                      ? "bg-white text-purple-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Rekap Dokumentasi (15 Shift)
                </button>
              </div>

              {docSubTab === "formulir" && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-slate-500 font-semibold">
                    Pilih Shift:
                  </span>
                  <select
                    value={docShiftNumber}
                    onChange={(e) => setDocShiftNumber(Number(e.target.value))}
                    className="px-3.5 py-2 rounded-xl bg-purple-50 border border-purple-200 text-xs font-mono font-bold text-purple-800 cursor-pointer"
                  >
                    {ALPRO_15_SHIFTS.map((s) => (
                      <option key={s.shiftNumber} value={s.shiftNumber}>
                        Shift {s.shiftNumber} ({s.className}) — {s.day} {s.timeDisplay}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {docSyncStatus === "error" && docSyncError && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium">
                {docSyncError}
              </div>
            )}

            {docSubTab === "formulir" ? (
              <div className="space-y-6">
                {/* 3 Section Selector Tabs: Sebelum, Sedang, Sesudah */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    {
                      id: "sebelum" as const,
                      title: "1. SEBELUM PRAKTIKUM",
                      subtitle: "Kesiapan Lab & 45 PC",
                      badge: `${docPhotos.sebelum.length} Foto`,
                      hasPhoto: docPhotos.sebelum.length > 0,
                      icon: Sparkles,
                    },
                    {
                      id: "sedang" as const,
                      title: "2. SEDANG PRAKTIKUM",
                      subtitle: "Asistensi & Modul",
                      badge: `${docPhotos.sedang.length} Foto`,
                      hasPhoto: docPhotos.sedang.length > 0,
                      icon: Users,
                    },
                    {
                      id: "sesudah" as const,
                      title: "3. SESUDAH PRAKTIKUM",
                      subtitle: "Penutupan & Audit Lab",
                      badge: `${docPhotos.sesudah.length} Foto`,
                      hasPhoto: docPhotos.sesudah.length > 0,
                      icon: CheckSquare,
                    },
                  ].map((phase) => {
                    const Icon = phase.icon;
                    const isActive = docPhase === phase.id;
                    return (
                      <button
                        key={phase.id}
                        type="button"
                        onClick={() => setDocPhase(phase.id)}
                        className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer relative ${
                          isActive
                            ? "bg-purple-50/80 border-purple-400 shadow-sm"
                            : "bg-slate-50/60 border-slate-200/80 hover:border-slate-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <div
                              className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                                isActive
                                  ? "bg-purple-600 text-white"
                                  : "bg-slate-200 text-slate-600"
                              }`}
                            >
                              <Icon size={14} />
                            </div>
                            <span className="font-bold text-xs text-slate-900 font-mono">
                              {phase.title}
                            </span>
                          </div>
                          <span
                            className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                              phase.hasPhoto
                                ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                                : "bg-white border-slate-200 text-slate-500"
                            }`}
                          >
                            {phase.badge}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 font-sans mt-2 pl-9">
                          {phase.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Active Section Content (Catatan + Photo Camera Zone) */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start pt-1">
                  {/* Left Column: Catatan Fase (5 Cols) */}
                  <div className="lg:col-span-5 space-y-4">
                    <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-3">
                      <label className="text-xs font-mono uppercase tracking-wider text-slate-700 font-bold block">
                        Catatan Fase {docPhase.toUpperCase()} (Shift {docShiftNumber}):
                      </label>
                      <textarea
                        rows={5}
                        value={docNotes[docPhase]}
                        onChange={(e) =>
                          setDocNotes((prev) => ({ ...prev, [docPhase]: e.target.value }))
                        }
                        onBlur={(e) =>
                          void saveDocPhaseToCloud(
                            docShiftNumber,
                            docPhase,
                            e.target.value,
                            docPhotos[docPhase]
                          )
                        }
                        className="w-full bg-white border border-slate-200 rounded-xl p-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500/30"
                        placeholder={`Tambahkan catatan kondisi lab untuk fase ${docPhase}...`}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          void saveDocPhaseToCloud(
                            docShiftNumber,
                            docPhase,
                            docNotes[docPhase],
                            docPhotos[docPhase]
                          )
                        }
                        className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-mono font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle2 size={14} />
                        <span>Simpan Catatan &amp; Dokumentasi</span>
                      </button>
                    </div>

                    {/* Info SOP Lab Standar */}
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 space-y-1">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5 font-mono text-[11px]">
                        <ShieldCheck size={14} className="text-emerald-500" />
                        <span>Standar Audit Dokumentasi Shift EDM</span>
                      </div>
                      <p className="text-[11px] leading-relaxed">
                        Setiap shift praktikum wajib melampirkan minimal 1 foto kesiapan awal, 1 foto asistensi aktif, dan 1 foto penutupan lab sebelum shift asisten berikutnya dimulai.
                      </p>
                    </div>
                  </div>

                  {/* Right Column: Kamera & Galeri Foto (7 Cols) */}
                  <div className="lg:col-span-7 space-y-4">
                    {/* Action Bar: Buka Kamera & Upload */}
                    <div className="p-4 rounded-2xl bg-purple-50/50 border border-purple-100 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h4 className="text-xs font-bold font-mono text-purple-950 uppercase tracking-wide flex items-center gap-1.5">
                            <Camera size={14} className="text-purple-600" />
                            <span>Bukti Foto: {docPhase.toUpperCase()} PRAKTIKUM</span>
                          </h4>
                          <p className="text-[11px] text-slate-500 font-sans mt-0.5">
                            Ambil langsung via kamera atau unggah dari galeri perangkat.
                          </p>
                        </div>

                        <span className="text-[10px] font-mono text-purple-700 font-bold">
                          {docPhotos[docPhase].length} Foto Tersimpan
                        </span>
                      </div>

                      {/* Buttons: Buka Kamera + Galeri / File */}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => (isDocCameraOpen ? stopDocCamera() : startDocCamera())}
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-md hover:shadow-lg cursor-pointer transition-all active:scale-95"
                        >
                          <Camera size={15} />
                          <span>{isDocCameraOpen ? "Tutup Kamera" : "Buka Kamera"}</span>
                        </button>

                        <label className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 text-xs font-bold shadow-2xs cursor-pointer transition-all">
                          <Upload size={14} />
                          <span>Galeri / File</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleAddDocPhoto(file, docPhase);
                            }}
                          />
                        </label>
                      </div>

                      {docCameraError && (
                        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                          <AlertCircle size={14} className="shrink-0" />
                          <span>{docCameraError}</span>
                        </div>
                      )}

                      {isDocCameraOpen && (
                        <div className="relative w-full h-72 sm:h-80 bg-black rounded-2xl overflow-hidden border border-purple-300/60 shadow-lg">
                          <video
                            ref={setDocVideoElement}
                            autoPlay
                            playsInline
                            muted
                            style={{
                              transform: docCameraFacing === "user" ? "scaleX(-1)" : "none",
                            }}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute bottom-3 inset-x-0 flex items-center justify-center gap-3 z-20">
                            <button
                              type="button"
                              onClick={() => {
                                const next = docCameraFacing === "environment" ? "user" : "environment";
                                setDocCameraFacing(next);
                                startDocCamera(next);
                              }}
                              className="w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-md flex items-center justify-center cursor-pointer border border-white/20 shadow-md"
                              title="Balik Kamera Depan / Belakang"
                            >
                              <SwitchCamera size={17} />
                            </button>
                            <button
                              type="button"
                              onClick={captureDocPhoto}
                              className="px-5 py-2.5 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-xl flex items-center gap-2 cursor-pointer transition-transform hover:scale-105 active:scale-95"
                            >
                              <Camera size={16} />
                              <span>Ambil Foto</span>
                            </button>
                            <button
                              type="button"
                              onClick={stopDocCamera}
                              className="w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-md flex items-center justify-center cursor-pointer border border-white/20 shadow-md"
                              title="Tutup Kamera"
                            >
                              <X size={17} />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Grid Foto Bukti untuk Fase Ini */}
                    {docPhotos[docPhase].length === 0 ? (
                      <div className="p-8 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 text-center space-y-2">
                        <Camera size={28} className="text-slate-400 mx-auto" />
                        <p className="text-xs font-bold text-slate-700">
                          Belum ada foto bukti untuk fase {docPhase}
                        </p>
                        <p className="text-[11px] text-slate-400 font-sans max-w-xs mx-auto">
                          Gunakan tombol <strong>Buka Kamera</strong> di atas untuk memotret kondisi laboratorium.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {docPhotos[docPhase].map((photo) => (
                          <div
                            key={photo.id}
                            className="group relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-video shadow-xs"
                          >
                            <img
                              src={photo.url}
                              alt={photo.note}
                              onClick={() => setDocZoomPhoto(photo.url)}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 cursor-pointer"
                            />
                            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-2 text-white flex items-center justify-between text-[10px] font-mono">
                              <span className="truncate pr-1">{photo.time}</span>
                              <button
                                type="button"
                                onClick={() => handleDeleteDocPhoto(docPhase, photo.id)}
                                className="p-1 rounded bg-rose-600/80 hover:bg-rose-600 text-white shrink-0 transition-colors cursor-pointer"
                                title="Hapus foto ini"
                              >
                                <Trash2 size={11} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              /* REKAP DOKUMENTASI 15 SHIFT */
              (() => {
                const shiftSummaries = ALPRO_15_SHIFTS.map((shift) => {
                  const rows = allLabDocs.filter((d) => d.shift_number === shift.shiftNumber);
                  const seb = rows.find((r) => r.phase === "sebelum");
                  const sed = rows.find((r) => r.phase === "sedang");
                  const ses = rows.find((r) => r.phase === "sesudah");
                  const sebCount = seb?.photos?.length || 0;
                  const sedCount = sed?.photos?.length || 0;
                  const sesCount = ses?.photos?.length || 0;
                  const phasesDone =
                    (sebCount > 0 ? 1 : 0) + (sedCount > 0 ? 1 : 0) + (sesCount > 0 ? 1 : 0);
                  const latestRow = rows
                    .filter((r) => r.updated_at)
                    .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))[0];

                  return {
                    shift,
                    sebCount,
                    sedCount,
                    sesCount,
                    phasesDone,
                    totalPhotos: sebCount + sedCount + sesCount,
                    updatedBy: latestRow?.updated_by || "-",
                  };
                });

                const completeCount = shiftSummaries.filter((s) => s.phasesDone === 3).length;
                const partialCount = shiftSummaries.filter(
                  (s) => s.phasesDone > 0 && s.phasesDone < 3
                ).length;
                const emptyCount = shiftSummaries.filter((s) => s.phasesDone === 0).length;

                return (
                  <div className="space-y-5">
                    {/* KPI Summary Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-1">
                        <div className="text-[11px] font-mono font-bold text-emerald-700 uppercase">
                          Lengkap (3/3 Fase)
                        </div>
                        <div className="text-2xl font-extrabold text-emerald-900">
                          {completeCount} <span className="text-xs font-mono font-normal">Shift</span>
                        </div>
                      </div>
                      <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-1">
                        <div className="text-[11px] font-mono font-bold text-amber-700 uppercase">
                          Sebagian Terisi
                        </div>
                        <div className="text-2xl font-extrabold text-amber-900">
                          {partialCount} <span className="text-xs font-mono font-normal">Shift</span>
                        </div>
                      </div>
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                        <div className="text-[11px] font-mono font-bold text-slate-600 uppercase">
                          Belum Ada Foto
                        </div>
                        <div className="text-2xl font-extrabold text-slate-900">
                          {emptyCount} <span className="text-xs font-mono font-normal">Shift</span>
                        </div>
                      </div>
                    </div>

                    {/* Clean Recap Table */}
                    <div className="overflow-x-auto rounded-2xl border border-slate-200">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-mono uppercase text-slate-600">
                            <th className="py-3 px-4">Shift &amp; Kelas</th>
                            <th className="py-3 px-3">Jadwal</th>
                            <th className="py-3 px-3 text-center">1. Sebelum</th>
                            <th className="py-3 px-3 text-center">2. Sedang</th>
                            <th className="py-3 px-3 text-center">3. Sesudah</th>
                            <th className="py-3 px-3 text-center">Status</th>
                            <th className="py-3 px-3 text-center">Diisi Oleh</th>
                            <th className="py-3 px-4 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {shiftSummaries.map((item) => (
                            <tr key={item.shift.shiftNumber} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                                Shift {item.shift.shiftNumber}{" "}
                                <span className="font-mono text-purple-700">({item.shift.className})</span>
                              </td>
                              <td className="py-3 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                                {item.shift.day}, {item.shift.timeDisplay}
                              </td>
                              <td className="py-3 px-3 text-center font-mono">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                    item.sebCount > 0
                                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                      : "bg-slate-100 text-slate-400"
                                  }`}
                                >
                                  {item.sebCount} Foto
                                </span>
                              </td>
                              <td className="py-3 px-3 text-center font-mono">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                    item.sedCount > 0
                                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                      : "bg-slate-100 text-slate-400"
                                  }`}
                                >
                                  {item.sedCount} Foto
                                </span>
                              </td>
                              <td className="py-3 px-3 text-center font-mono">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                    item.sesCount > 0
                                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                      : "bg-slate-100 text-slate-400"
                                  }`}
                                >
                                  {item.sesCount} Foto
                                </span>
                              </td>
                              <td className="py-3 px-3 text-center whitespace-nowrap">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                                    item.phasesDone === 3
                                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                      : item.phasesDone > 0
                                        ? "bg-amber-50 text-amber-700 border-amber-200"
                                        : "bg-slate-100 text-slate-500 border-slate-200"
                                  }`}
                                >
                                  {item.phasesDone === 3
                                    ? "Lengkap (3/3)"
                                    : item.phasesDone > 0
                                      ? `Sebagian (${item.phasesDone}/3)`
                                      : "Kosong (0/3)"}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-center font-mono text-[11px] text-slate-600">
                                {item.updatedBy}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDocShiftNumber(item.shift.shiftNumber);
                                    setDocSubTab("formulir");
                                  }}
                                  className="px-3 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 text-[11px] font-mono font-bold cursor-pointer transition-colors"
                                >
                                  Buka / Edit
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()
            )}

            {/* Modal Zoom Foto */}
            {docZoomPhoto && (
              <div
                className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
                onClick={() => setDocZoomPhoto(null)}
              >
                <div className="relative max-w-4xl max-h-[90vh] bg-slate-950 rounded-2xl overflow-hidden border border-white/20 p-2">
                  <button
                    type="button"
                    onClick={() => setDocZoomPhoto(null)}
                    className="absolute top-4 right-4 p-2 rounded-full bg-black/60 hover:bg-black text-white cursor-pointer z-10"
                  >
                    <X size={18} />
                  </button>
                  <img
                    src={docZoomPhoto}
                    alt="Zoom Dokumentasi"
                    className="max-w-full max-h-[85vh] object-contain rounded-xl"
                  />
                </div>
              </div>
            )}

          </div>
        )}

        {/* 5. PERTUKARAN JADWAL TAB (SHIFT SWAP ENGINE) */}
        {/* 5. JADWAL SAYA TAB (Clean & Simple Layout Matching Image 2) */}
        {activeTab === "jadwal_saya" && (
          <div className="space-y-6">
            {/* Header: Title & Sumber Button */}
            <div className="flex items-center justify-between">
              <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white flex items-center tracking-tight">
                Jadwal Saya<span className="text-[#F97316]">.</span>
              </h1>

              <button
                type="button"
                onClick={() => switchTab("jadwal_praktikum")}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white dark:bg-[#0e071a] border border-slate-200/80 dark:border-purple-950/60 text-xs font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-purple-950/30 transition-colors shadow-2xs font-mono cursor-pointer"
              >
                <span>Sumber</span>
                <ArrowUpRight size={14} className="text-slate-400" />
              </button>
            </div>

            {/* Main Card Container */}
            <div className="bg-white dark:bg-[#0e071a] rounded-3xl p-6 sm:p-8 border border-slate-200/80 dark:border-purple-950/60 shadow-xs space-y-6 transition-colors">
              {/* Card Sub-Header */}
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-neutral-800 pb-4">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Kelas penugasan
                  </h2>
                  <span className="w-5 h-5 rounded-full bg-sky-100 dark:bg-sky-950/80 text-sky-700 dark:text-sky-300 text-xs font-mono font-bold flex items-center justify-center">
                    {myAssistantShifts.length}
                  </span>
                </div>
                <div className="text-xs font-mono text-slate-400 dark:text-neutral-500">
                  Waktu mulai · WIB
                </div>
              </div>

              {/* Status Subtitle Banner */}
              <div className="inline-flex items-center gap-2 text-xs font-bold font-mono tracking-wider text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 size={16} className="text-emerald-500" />
                <span>SUDAH SELESAI MINGGU INI</span>
              </div>

              {/* List of Class Rows (Matching Image 2) */}
              <div className="space-y-3">
                {myAssistantShifts.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-slate-50 dark:bg-neutral-900/40 border border-slate-200 dark:border-neutral-800 text-center space-y-2">
                    <Calendar size={28} className="text-purple-500 mx-auto opacity-70" />
                    <p className="text-xs font-bold text-slate-800 dark:text-white">
                      Belum ada kelas penugasan untuk asisten {currentAssistantProfile.code}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-neutral-400 font-sans">
                      Silakan periksa jadwal keseluruhan di menu Jadwal Praktikum.
                    </p>
                  </div>
                ) : (
                  myAssistantShifts.map((item) => {
                    const isExpanded = expandedShiftId === item.shiftNum;
                    return (
                      <div
                        key={`${item.shiftNum}-${item.classCode}-${item.group}`}
                        className="rounded-2xl border border-slate-100 dark:border-neutral-800 bg-slate-50/50 dark:bg-neutral-900/30 hover:bg-white dark:hover:bg-neutral-900/80 hover:border-purple-200 dark:hover:border-purple-900/50 transition-all p-4 sm:p-5 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          {/* Left: Pill & Class Details */}
                          <div className="flex items-center gap-4">
                            {/* Day & Start Time Pill */}
                            <div
                              className={`w-14 h-14 rounded-2xl flex flex-col items-center justify-center shrink-0 border shadow-2xs ${item.pillColor}`}
                            >
                              <span className="text-[10px] font-mono font-bold uppercase tracking-wider">
                                {item.dayAbbr}
                              </span>
                              <span className="text-xs font-mono font-black">{item.startTime}</span>
                            </div>

                            {/* Class Info */}
                            <div>
                              <div className="flex items-center gap-2.5">
                                <span className="font-bold text-base text-slate-900 dark:text-white">
                                  {item.classCode}
                                </span>
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                  {item.status}
                                </span>
                              </div>

                              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-neutral-400 mt-1 font-mono">
                                <Clock size={13} className="text-slate-400" />
                                <span>
                                  {item.day} · SHIFT {item.shiftNum} · Grup {item.group}
                                </span>
                                {item.isPindahan && (
                                  <span className="text-[9px] font-mono font-extrabold uppercase bg-amber-100 text-amber-900 dark:bg-amber-950/80 dark:text-amber-300 px-1.5 py-0.5 rounded tracking-wider">
                                    PINDAHAN
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Right: Buka Button & Accordion Toggle */}
                          <div className="flex items-center gap-2 self-end sm:self-center">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedClassCode(item.rawClassCode || item.classCode.replace("-", ""));
                                switchTab("praktikan");
                              }}
                              className="bg-[#2563EB] hover:bg-[#1D4ED8] dark:bg-[#7C3AED] dark:hover:bg-[#6D28D9] text-white px-5 py-2 rounded-full font-semibold text-xs transition-colors shadow-2xs cursor-pointer"
                            >
                              Buka
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedShiftId(isExpanded ? null : item.shiftNum)
                              }
                              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                              title="Tampilkan detail sesi"
                            >
                              <ChevronDown
                                size={16}
                                className={`transition-transform duration-200 ${
                                  isExpanded ? "rotate-180" : ""
                                }`}
                              />
                            </button>
                          </div>
                        </div>

                        {/* Accordion Expansion Details */}
                        {isExpanded && (
                          <div className="pt-3 border-t border-slate-200/70 dark:border-neutral-800 text-xs text-slate-600 dark:text-neutral-300 space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-[11px]">
                              <div className="flex items-center gap-1.5">
                                <MapPin size={13} className="text-[#7C3AED]" />
                                <span>{item.room}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Clock size={13} className="text-[#7C3AED]" />
                                <span>{item.timeDisplay} WIB</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Users size={13} className="text-[#7C3AED]" />
                                <span>
                                  Grup {item.group} • {item.students.length} Praktikan Binaan
                                </span>
                              </div>
                            </div>

                            {/* DAFTAR NAMA PRAKTIKAN DI DROPDOWN */}
                            <div className="pt-3 border-t border-slate-200/60 dark:border-neutral-800/80 space-y-2.5">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                                    {showAllStudentsInShift[item.shiftNum]
                                      ? `Daftar Semua Praktikan Shift ${item.shiftNum}`
                                      : `Daftar Praktikan Binaan (Grup ${item.group})`}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-purple-100 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300">
                                    {showAllStudentsInShift[item.shiftNum]
                                      ? `${item.allShiftStudents.length} Mahasiswa`
                                      : `${item.students.length} Mahasiswa`}
                                  </span>
                                </div>

                                <div className="flex items-center gap-2">
                                  {item.allShiftStudents.length > item.students.length && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setShowAllStudentsInShift((prev) => ({
                                          ...prev,
                                          [item.shiftNum]: !prev[item.shiftNum],
                                        }))
                                      }
                                      className="text-[11px] font-mono font-bold text-purple-600 dark:text-purple-400 hover:underline cursor-pointer"
                                    >
                                      {showAllStudentsInShift[item.shiftNum]
                                        ? `← Tampilkan Hanya Grup Saya (${item.students.length})`
                                        : `Lihat Semua Shift (${item.allShiftStudents.length}) →`}
                                    </button>
                                  )}
                                  <span className="text-[10px] font-mono text-slate-400 dark:text-neutral-500">
                                    Asprak: [{sessionUser}]
                                  </span>
                                </div>
                              </div>

                              {/* Student Grid Cards */}
                              {(showAllStudentsInShift[item.shiftNum] ? item.allShiftStudents : item.students).length === 0 ? (
                                <p className="text-xs text-slate-400 dark:text-neutral-500 italic py-2">
                                  Belum ada data praktikan pada shift ini.
                                </p>
                              ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1 max-h-[360px] overflow-y-auto scrollbar-thin pr-1">
                                  {(showAllStudentsInShift[item.shiftNum] ? item.allShiftStudents : item.students).map((std, idx) => (
                                    <div
                                      key={std.nim}
                                      className="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-neutral-900/90 border border-slate-200/80 dark:border-neutral-800/80 hover:border-purple-300 dark:hover:border-purple-800 transition-all shadow-2xs"
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <span className="w-5 h-5 rounded-md bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
                                          {idx + 1}
                                        </span>
                                        <div className="min-w-0">
                                          <p className="text-xs font-bold text-slate-800 dark:text-neutral-200 truncate">
                                            {std.name}
                                          </p>
                                          <p className="text-[10px] font-mono text-slate-500 dark:text-neutral-400">
                                            {std.nim}
                                          </p>
                                        </div>
                                      </div>
                                      <span className="text-[9px] font-mono font-extrabold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-neutral-800 text-slate-600 dark:text-neutral-300 shrink-0">
                                        Grup {std.group} {std.assistantCode && std.assistantCode !== sessionUser ? `• ${std.assistantCode}` : ""}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* 6. PERTUKARAN JADWAL TAB (SHIFT SWAP & HIBAH ENGINE) */}
        {(activeTab === "pertukaran_shift" || activeTab === "swap") && (
          <div className="space-y-6">
            {/* Header Card */}
            <div className="bg-white dark:bg-[#0e071a] rounded-2xl p-6 border border-slate-200/80 dark:border-purple-950/60 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Pertukaran &amp; Hibah Jadwal Shift</h2>
                  <span className="text-[10px] font-mono font-bold bg-purple-100 dark:bg-purple-900/40 text-purple-900 dark:text-purple-300 px-2 py-0.5 rounded">
                    EDM LAB • SI&apos;50
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-neutral-400 font-mono mt-1">
                  Matriks resmi permohonan pertukaran jadwal (2 arah) dan pelimpahan tugas hibah shift jaga praktikum Algoritma &amp; Pemrograman 2026/2027.
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-mono px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-bold flex items-center gap-1.5">
                  <CheckCircle2 size={13} />
                  {swaps.filter((s) => s.status === "APPROVED").length} ACC Disetujui
                </span>
                <span className="text-xs font-mono px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 font-bold flex items-center gap-1.5">
                  <Clock size={13} />
                  {swaps.filter((s) => s.status === "PENDING").length} ON HOLD Menunggu
                </span>
                <span className="text-xs font-mono px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold flex items-center gap-1.5">
                  <XCircle size={13} />
                  {swaps.filter((s) => s.status === "REJECTED").length} REJECT Ditolak
                </span>
                <span className="text-xs font-mono px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 font-bold flex items-center gap-1.5">
                  <Gift size={13} />
                  {swaps.filter((s) => s.swapType === "HIBAH").length} Hibah Terdata
                </span>
              </div>
            </div>

            {/* Form Pengajuan Pertukaran / Hibah Jadwal */}
            <div className="bg-white dark:bg-[#0e071a] rounded-2xl p-6 border border-slate-200/80 dark:border-purple-950/60 shadow-xs space-y-5 transition-colors">
              <div className="border-b border-slate-100 dark:border-neutral-800 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    {swapType === "SWAP" ? (
                      <ArrowLeftRight size={18} className="text-[#7C3AED]" />
                    ) : (
                      <Gift size={18} className="text-amber-500" />
                    )}
                    {swapType === "SWAP" ? "Formulir Pengajuan Pindah / Tukar Shift" : "Formulir Pengajuan Hibah Shift (Pelimpahan)"}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-neutral-400 font-mono mt-0.5">
                    {swapType === "SWAP"
                      ? "Pilih asisten pemohon, shift asal yang ditinggalkan, shift tujuan yang diambil, dan asisten pengganti."
                      : "Pilih asisten pemberi hibah, shift yang dilimpahkan, asisten penerima hibah, serta sertakan alasan resmi dan bukti valid."}
                  </p>
                </div>

                {/* Section Mode Selector: Pindah Shift vs Hibah */}
                <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-neutral-900 border border-slate-200/80 dark:border-neutral-800 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSwapType("SWAP")}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                      swapType === "SWAP"
                        ? "bg-[#7C3AED] text-white shadow-xs"
                        : "text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <ArrowLeftRight size={13} />
                    <span>Pindah Shift</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSwapType("HIBAH")}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                      swapType === "HIBAH"
                        ? "bg-amber-500 text-slate-950 font-black shadow-xs"
                        : "text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <Gift size={13} />
                    <span>Hibah Shift</span>
                  </button>
                </div>
              </div>

              <form onSubmit={handleAddSwap} className="space-y-4">
                {/* Pilih Modul Praktikum (Modul 1, 2, 3) */}
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-purple-50/70 border border-purple-200/80">
                  <div>
                    <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-purple-900">
                      Modul Praktikum
                    </div>
                    <div className="text-[10px] font-mono text-purple-700">
                      Pilih modul pelaksanaan untuk pengajuan tukar atau hibah shift ini (Modul 1 – 3).
                    </div>
                  </div>
                  <div className="inline-flex gap-1.5 bg-white p-1 rounded-xl border border-purple-200">
                    {([1, 2, 3] as const).map((m) => (
                      <button
                        key={`swap-modul-${m}`}
                        type="button"
                        onClick={() => setSwapModul(m)}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                          swapModul === m
                            ? "bg-purple-700 text-white shadow-xs"
                            : "text-slate-600 hover:bg-purple-50"
                        }`}
                      >
                        Modul {m}
                      </button>
                    ))}
                  </div>
                </div>

                {/* JIKA MEMILIH PINDAH SHIFT: ALUR SEPERTI BIASA */}
                {swapType === "SWAP" && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 animate-in fade-in duration-200">
                    {/* Bagian 1: Asprak yang Mengajukan (Blue-tinted box) */}
                    <div className="p-4 rounded-xl bg-sky-50/60 dark:bg-sky-950/20 border border-sky-100 dark:border-sky-900/50 space-y-3.5">
                      <div className="flex items-center justify-between pb-2 border-b border-sky-200/60 dark:border-sky-900/40">
                        <span className="text-xs font-bold uppercase tracking-wider text-sky-900 dark:text-sky-300 flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-sky-500 inline-block" />
                          Asprak yang Mengajukan
                        </span>
                        <span className="text-[10px] font-mono text-sky-700 dark:text-sky-400 bg-sky-100 dark:bg-sky-900/50 px-2 py-0.5 rounded font-bold">
                          Pemohon (Tukar 2 Arah)
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[10px] font-mono uppercase tracking-wider text-slate-600 dark:text-neutral-300 font-bold">
                          Nama Lengkap &amp; Kode Asprak
                        </label>
                        {isUserAdmin ? (
                          <select
                            value={requesterCode}
                            onChange={(e) => setRequesterCode(e.target.value)}
                            className="w-full bg-white dark:bg-neutral-800 border border-slate-300 dark:border-neutral-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-purple-500/30 cursor-pointer shadow-2xs"
                          >
                            {ALPRO_ASSISTANTS.map((asst) => (
                              <option key={`req-${asst.code}`} value={asst.code}>
                                [{asst.code}] {asst.name} — {asst.position}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <div className="w-full bg-slate-100 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 font-mono font-semibold">
                            [{currentAssistantProfile.code}] {currentAssistantProfile.name} — {currentAssistantProfile.position}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <label className="text-[10px] font-mono uppercase tracking-wider text-emerald-800 dark:text-emerald-400 font-bold flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            Shift Asal (Ditinggalkan)
                          </label>
                          <select
                            value={shiftSourceNum}
                            onChange={(e) => setShiftSourceNum(Number(e.target.value))}
                            className="w-full bg-white dark:bg-neutral-800 border border-emerald-300 dark:border-emerald-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/30 cursor-pointer shadow-2xs"
                          >
                            {ALPRO_15_SHIFTS.map((s) => (
                              <option key={`src-shift-${s.shiftNumber}`} value={s.shiftNumber}>
                                SHIFT {s.shiftNumber} • {s.classCode} ({s.day}, {s.timeDisplay})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[10px] font-mono uppercase tracking-wider text-sky-800 dark:text-sky-400 font-bold flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                            Shift Tujuan (Diambil)
                          </label>
                          <select
                            value={shiftTargetNum}
                            onChange={(e) => setShiftTargetNum(Number(e.target.value))}
                            className="w-full bg-white dark:bg-neutral-800 border border-sky-300 dark:border-sky-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-sky-500/30 cursor-pointer shadow-2xs"
                          >
                            {ALPRO_15_SHIFTS.map((s) => (
                              <option key={`tgt-shift-${s.shiftNumber}`} value={s.shiftNumber}>
                                SHIFT {s.shiftNumber} • {s.classCode} ({s.day}, {s.timeDisplay})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* Bagian 2: Asprak Pengganti (Green-tinted box) */}
                    <div className="p-4 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/50 space-y-3.5 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between pb-2 border-b border-emerald-200/60 dark:border-emerald-900/40">
                          <span className="text-xs font-bold uppercase tracking-wider text-emerald-900 dark:text-emerald-300 flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                            Asprak Pengganti
                          </span>
                          <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-900/50 px-2 py-0.5 rounded font-bold">
                            Rekan Tukar
                          </span>
                        </div>

                        <div className="space-y-1.5 mt-3">
                          <label className="text-[10px] font-mono uppercase tracking-wider text-slate-600 dark:text-neutral-300 font-bold">
                            Nama Lengkap &amp; Kode Asprak Pengganti
                          </label>
                          <select
                            value={replacementCode}
                            onChange={(e) => setReplacementCode(e.target.value)}
                            className="w-full bg-white dark:bg-neutral-800 border border-slate-300 dark:border-neutral-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-purple-500/30 cursor-pointer shadow-2xs"
                          >
                            {ALPRO_ASSISTANTS.filter((a) => a.code !== requesterCode).map((asst) => (
                              <option key={`rep-${asst.code}`} value={asst.code}>
                                [{asst.code}] {asst.name} — {asst.position}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1.5 mt-3">
                          <label className="text-[10px] font-mono uppercase tracking-wider text-slate-600 dark:text-neutral-300 font-bold">
                            Alasan / Catatan Pertukaran
                          </label>
                          <input
                            type="text"
                            value={swapNote}
                            onChange={(e) => setSwapNote(e.target.value)}
                            placeholder="Contoh: Bentrok kuliah pengganti, urusan dinas organisasi, dsb."
                            className="w-full bg-white dark:bg-neutral-800 border border-slate-300 dark:border-neutral-700 rounded-xl px-3.5 py-2 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-purple-500/30 shadow-2xs"
                          />
                        </div>
                      </div>

                      <div className="pt-2 flex justify-end">
                        <button
                          type="submit"
                          className="w-full sm:w-auto bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-mono text-xs uppercase tracking-wider px-6 py-2.5 rounded-xl font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                        >
                          <ArrowLeftRight size={15} />
                          Ajukan Pertukaran Jadwal
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* JIKA MEMILIH HIBAH: SESUAIKAN DENGAN ALASAN HIBAH DAN BUKTI HIBAH */}
                {swapType === "HIBAH" && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 animate-in fade-in duration-200">
                    {/* Box 1: Asprak Pemberi Hibah (Pemohon) & Shift yang Dihibahkan */}
                    <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/50 space-y-3.5">
                      <div className="flex items-center justify-between pb-2 border-b border-amber-200/80 dark:border-amber-900/40">
                        <span className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                          <Gift size={14} className="text-amber-600 dark:text-amber-400" />
                          Asprak Pemberi Hibah
                        </span>
                        <span className="text-[10px] font-mono text-amber-800 dark:text-amber-300 bg-amber-200/70 dark:bg-amber-900/50 px-2 py-0.5 rounded font-bold">
                          Pelimpahan Shift (1 Arah)
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[10px] font-mono uppercase tracking-wider text-slate-600 dark:text-neutral-300 font-bold">
                          Nama Lengkap &amp; Kode Asprak Pemberi Hibah
                        </label>
                        {isUserAdmin ? (
                          <select
                            value={requesterCode}
                            onChange={(e) => setRequesterCode(e.target.value)}
                            className="w-full bg-white dark:bg-neutral-800 border border-slate-300 dark:border-neutral-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-amber-500/40 cursor-pointer shadow-2xs"
                          >
                            {ALPRO_ASSISTANTS.map((asst) => (
                              <option key={`hibah-req-${asst.code}`} value={asst.code}>
                                [{asst.code}] {asst.name} — {asst.position}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <div className="w-full bg-slate-100 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 font-mono font-semibold">
                            [{currentAssistantProfile.code}] {currentAssistantProfile.name} — {currentAssistantProfile.position}
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[10px] font-mono uppercase tracking-wider text-amber-800 dark:text-amber-400 font-bold flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                          Shift yang Dihibahkan (Shift Asal)
                        </label>
                        <select
                          value={shiftSourceNum}
                          onChange={(e) => setShiftSourceNum(Number(e.target.value))}
                          className="w-full bg-white dark:bg-neutral-800 border border-amber-300 dark:border-amber-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-amber-500/40 cursor-pointer shadow-2xs"
                        >
                          {ALPRO_15_SHIFTS.map((s) => (
                            <option key={`hibah-src-${s.shiftNumber}`} value={s.shiftNumber}>
                              SHIFT {s.shiftNumber} • {s.classCode} ({s.day}, {s.timeDisplay})
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Info SOP Hibah */}
                      <div className="p-3 rounded-xl bg-white dark:bg-[#140b20] border border-amber-200 dark:border-amber-800/60 text-xs font-mono space-y-1">
                        <div className="font-bold text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                          <Info size={13} />
                          Ketentuan Hibah Shift:
                        </div>
                        <p className="text-[10px] text-slate-600 dark:text-neutral-400 leading-relaxed font-sans">
                          Shift ini akan dilimpahkan sepenuhnya kepada asisten penerima hibah tanpa kewajiban mengambil shift balasan. Asisten pemberi hibah wajib melampirkan alasan jelas dan bukti sah (surat dokter / dispensasi / bukti chat persetujuan).
                        </p>
                      </div>
                    </div>

                    {/* Box 2: Asprak Penerima Hibah, Alasan Hibah, & Bukti Hibah */}
                    <div className="p-4 rounded-xl bg-orange-50/60 dark:bg-orange-950/20 border border-orange-100 dark:border-orange-900/50 space-y-3.5 flex flex-col justify-between">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between pb-2 border-b border-orange-200/60 dark:border-orange-900/40">
                          <span className="text-xs font-bold uppercase tracking-wider text-orange-900 dark:text-orange-300 flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-orange-500 inline-block" />
                            Asprak Penerima Hibah &amp; Bukti
                          </span>
                          <span className="text-[10px] font-mono text-orange-700 dark:text-orange-400 bg-orange-100 dark:bg-orange-900/50 px-2 py-0.5 rounded font-bold">
                            Penerima Tugas
                          </span>
                        </div>

                        {/* Penerima Hibah Selector */}
                        <div className="space-y-1.5">
                          <label className="text-[10px] font-mono uppercase tracking-wider text-slate-600 dark:text-neutral-300 font-bold">
                            Nama Lengkap &amp; Kode Asprak Penerima Hibah
                          </label>
                          <select
                            value={replacementCode}
                            onChange={(e) => setReplacementCode(e.target.value)}
                            className="w-full bg-white dark:bg-neutral-800 border border-slate-300 dark:border-neutral-700 rounded-xl px-3.5 py-2 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-orange-500/30 cursor-pointer shadow-2xs"
                          >
                            {ALPRO_ASSISTANTS.filter((a) => a.code !== requesterCode).map((asst) => (
                              <option key={`hibah-rep-${asst.code}`} value={asst.code}>
                                [{asst.code}] {asst.name} — {asst.position}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Kategori Alasan Hibah */}
                        <div className="space-y-1.5">
                          <label className="text-[10px] font-mono uppercase tracking-wider text-slate-600 dark:text-neutral-300 font-bold">
                            Kategori Alasan Hibah
                          </label>
                          <select
                            value={hibahCategory}
                            onChange={(e) => setHibahCategory(e.target.value)}
                            className="w-full bg-white dark:bg-neutral-800 border border-slate-300 dark:border-neutral-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-orange-500/30 cursor-pointer shadow-2xs"
                          >
                            <option value="Sakit (Surat Keterangan Dokter)">Sakit (Surat Keterangan Dokter)</option>
                            <option value="Ujian / Sidang Tugas Akhir">Ujian / Sidang Tugas Akhir</option>
                            <option value="Dispensasi Dinas / Surat Tugas Kampus">Dispensasi Dinas / Surat Tugas Kampus</option>
                            <option value="Keperluan Keluarga Mendesak / Duka Cita">Keperluan Keluarga Mendesak / Duka Cita</option>
                            <option value="Lainnya (Izin Khusus Koordinator)">Lainnya (Izin Khusus Koordinator)</option>
                          </select>
                        </div>

                        {/* Rincian Alasan Hibah */}
                        <div className="space-y-1.5">
                          <label className="text-[10px] font-mono uppercase tracking-wider text-slate-600 dark:text-neutral-300 font-bold">
                            Rincian Alasan Hibah
                          </label>
                          <textarea
                            rows={2}
                            value={swapNote}
                            onChange={(e) => setSwapNote(e.target.value)}
                            placeholder="Jelaskan alasan detail permohonan hibah shift (contoh: Rawat inap di rumah sakit, ada jadwal sidang komprehensif, dsb.)..."
                            className="w-full bg-white dark:bg-neutral-800 border border-slate-300 dark:border-neutral-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-orange-500/30 shadow-2xs resize-none"
                          />
                        </div>

                        {/* Upload Bukti Hibah */}
                        <div className="space-y-1.5">
                          <label className="text-[10px] font-mono uppercase tracking-wider text-slate-600 dark:text-neutral-300 font-bold flex items-center justify-between">
                            <span>Bukti Pendukung Hibah (Surat Dokter / Chat / Dispensasi)</span>
                            <span className="text-amber-600 dark:text-amber-400 font-extrabold">*Wajib</span>
                          </label>
                          <div className="flex items-center gap-3">
                            <label className="flex-1 cursor-pointer">
                              <input
                                type="file"
                                accept="image/*,application/pdf"
                                onChange={handleProofUpload}
                                className="hidden"
                              />
                              <div className="p-2.5 rounded-xl border border-dashed border-orange-300 dark:border-orange-700 bg-white/80 dark:bg-neutral-800/80 hover:bg-orange-50/50 dark:hover:bg-orange-950/30 flex items-center justify-center gap-2 text-xs font-mono text-orange-900 dark:text-orange-300 transition-colors">
                                <Upload size={14} className="text-orange-600 dark:text-orange-400" />
                                <span className="truncate max-w-[200px]">
                                  {hibahProofFileName ? hibahProofFileName : "Pilih File Bukti / Foto..."}
                                </span>
                              </div>
                            </label>
                            {hibahProofPreview && (
                              <button
                                type="button"
                                onClick={() => {
                                  setHibahProofPreview(null);
                                  setHibahProofFileName("");
                                }}
                                className="p-2 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-700 dark:bg-rose-950 dark:text-rose-300 text-xs font-mono cursor-pointer"
                                title="Hapus lampiran bukti"
                              >
                                <X size={14} />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="pt-3 flex justify-end">
                        <button
                          type="submit"
                          className="w-full sm:w-auto bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 font-mono text-xs uppercase tracking-wider px-6 py-2.5 rounded-xl font-black transition-all flex items-center justify-center gap-2 cursor-pointer shadow-md"
                        >
                          <Gift size={15} />
                          Ajukan Hibah Shift
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </form>
            </div>

            {/* Official Table Matching Spreadsheet Image (media_1793460693411_6d5e38e9.png) */}
            <div className="bg-white dark:bg-[#0e071a] rounded-2xl p-6 border border-slate-200/80 dark:border-purple-950/60 shadow-xs space-y-4 transition-colors">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-neutral-800 pb-3">
                <div>
                  <h3 className="font-mono text-xs text-slate-800 dark:text-neutral-200 uppercase tracking-widest font-bold flex items-center gap-2">
                    <FileText size={15} className="text-[#7C3AED]" />
                    Matriks Rekapitulasi Pertukaran &amp; Hibah Jadwal Asprak
                  </h3>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-neutral-400 mt-0.5">
                    Data sinkron dengan lembar kerja resmi Laboratorium Enterprise Data Management (EDM).
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-mono text-slate-500 dark:text-neutral-400">
                    Total: <strong className="text-slate-800 dark:text-white">{swaps.length}</strong> pengajuan
                  </span>
                </div>
              </div>

              {(() => {
                const filteredSwaps = swaps.filter((s) => {
                  const rowModul = s.modul === 2 || s.modul === 3 ? s.modul : 1;
                  const matchModul = swapFilterModul === "ALL" || rowModul === swapFilterModul;
                  const matchStatus = swapFilterStatus === "ALL" || s.status === swapFilterStatus;
                  return matchModul && matchStatus;
                });
                const totalSwapCount = filteredSwaps.filter((s) => s.swapType !== "HIBAH").length;
                const totalHibahCount = filteredSwaps.filter((s) => s.swapType === "HIBAH").length;
                const approvedCount = filteredSwaps.filter((s) => s.status === "APPROVED").length;
                const pendingCount = filteredSwaps.filter((s) => s.status === "PENDING").length;
                const rejectedCount = filteredSwaps.filter((s) => s.status === "REJECTED").length;
                const countByModul = (m: 1 | 2 | 3) =>
                  swaps.filter((s) => (s.modul === 2 || s.modul === 3 ? s.modul : 1) === m).length;

                return (
                  <>
                    {/* Rekap Ringkas Pertukaran & Hibah Shift */}
                    <div className="space-y-3 pb-2">
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-0.5">
                          <div className="text-[10px] font-mono font-bold uppercase text-slate-500">
                            Total Pengajuan
                          </div>
                          <div className="text-xl font-extrabold text-slate-900">
                            {filteredSwaps.length}
                          </div>
                          <div className="text-[10px] font-mono text-slate-500">
                            {totalSwapCount} Tukar • {totalHibahCount} Hibah
                          </div>
                        </div>

                        <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-0.5">
                          <div className="text-[10px] font-mono font-bold uppercase text-emerald-700">
                            Disetujui (ACC)
                          </div>
                          <div className="text-xl font-extrabold text-emerald-900">
                            {approvedCount}
                          </div>
                          <div className="text-[10px] font-mono text-emerald-700">
                            Resmi berlaku
                          </div>
                        </div>

                        <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-0.5">
                          <div className="text-[10px] font-mono font-bold uppercase text-amber-700">
                            Menunggu (On Hold)
                          </div>
                          <div className="text-xl font-extrabold text-amber-900">
                            {pendingCount}
                          </div>
                          <div className="text-[10px] font-mono text-amber-700">
                            Menunggu validasi Komdis
                          </div>
                        </div>

                        <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200 space-y-0.5">
                          <div className="text-[10px] font-mono font-bold uppercase text-rose-700">
                            Ditolak (Reject)
                          </div>
                          <div className="text-xl font-extrabold text-rose-900">
                            {rejectedCount}
                          </div>
                          <div className="text-[10px] font-mono text-rose-700">
                            Tidak disetujui
                          </div>
                        </div>
                      </div>

                      {/* Filter Modul (1-3) + Status */}
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSwapFilterModul("ALL")}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-mono font-bold border transition-all cursor-pointer ${
                              swapFilterModul === "ALL"
                                ? "bg-purple-700 text-white border-purple-700"
                                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                            }`}
                          >
                            Semua Modul ({swaps.length})
                          </button>
                          {([1, 2, 3] as const).map((m) => (
                            <button
                              key={`filter-mod-${m}`}
                              type="button"
                              onClick={() => setSwapFilterModul(m)}
                              className={`px-3 py-1.5 rounded-lg text-[11px] font-mono font-bold border transition-all cursor-pointer ${
                                swapFilterModul === m
                                  ? "bg-purple-700 text-white border-purple-700"
                                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                              }`}
                            >
                              Modul {m} ({countByModul(m)})
                            </button>
                          ))}
                        </div>

                        <select
                          value={swapFilterStatus}
                          onChange={(e) => setSwapFilterStatus(e.target.value as any)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] font-mono font-semibold text-slate-700 cursor-pointer"
                        >
                          <option value="ALL">Semua Status</option>
                          <option value="APPROVED">Disetujui (ACC)</option>
                          <option value="PENDING">Menunggu (On Hold)</option>
                          <option value="REJECTED">Ditolak (Reject)</option>
                        </select>
                      </div>
                    </div>

                    {/* Table Container with Horizontal Scroll */}
                    <div className="overflow-x-auto rounded-xl border border-slate-300 dark:border-neutral-700">
                      <table className="w-full border-collapse text-left text-xs font-mono">
                        {/* Top Header Group */}
                        <thead>
                          <tr>
                            <th
                              colSpan={4}
                              className="bg-[#99c0ec] text-[#0f2e59] dark:bg-sky-950 dark:text-sky-200 border-b border-r border-slate-300 dark:border-neutral-700 py-2.5 px-4 text-center font-bold text-xs uppercase tracking-wider"
                            >
                              Asprak yang Mengajukan / Pemberi Hibah
                            </th>
                            <th
                              colSpan={2}
                              className="bg-[#c2dfb8] text-[#1a4413] dark:bg-emerald-950 dark:text-emerald-200 border-b border-r border-slate-300 dark:border-neutral-700 py-2.5 px-4 text-center font-bold text-xs uppercase tracking-wider"
                            >
                              Asprak Pengganti / Penerima Hibah
                            </th>
                            <th
                              colSpan={isComplianceAndIntegrity(sessionUser) ? 5 : 1}
                              className="bg-slate-200 text-slate-800 dark:bg-neutral-800 dark:text-neutral-200 border-b border-slate-300 dark:border-neutral-700 py-2.5 px-4 text-center font-bold text-xs uppercase tracking-wider"
                            >
                              Status &amp; Validasi
                            </th>
                          </tr>

                          {/* Sub Header */}
                          <tr className="border-b border-slate-300 dark:border-neutral-700">
                            {/* Under Asprak yang Mengajukan */}
                            <th className="bg-[#cfc8ea] text-[#2c134a] dark:bg-purple-950/70 dark:text-purple-200 border-r border-slate-300 dark:border-neutral-700 py-2 px-3 font-semibold text-xs whitespace-nowrap min-w-[200px]">
                              Nama Lengkap &amp; Catatan
                            </th>
                            <th className="bg-[#cfc8ea] text-[#2c134a] dark:bg-purple-950/70 dark:text-purple-200 border-r border-slate-300 dark:border-neutral-700 py-2 px-3 font-semibold text-xs text-center whitespace-nowrap min-w-[110px]">
                              Kode, Modul &amp; Tipe
                            </th>
                            <th className="bg-[#cfc8ea] text-[#2c134a] dark:bg-purple-950/70 dark:text-purple-200 border-r border-slate-300 dark:border-neutral-700 py-2 px-3 font-semibold text-xs text-center whitespace-nowrap min-w-[140px]">
                              Shift Asal
                            </th>
                            <th className="bg-[#cfc8ea] text-[#2c134a] dark:bg-purple-950/70 dark:text-purple-200 border-r border-slate-300 dark:border-neutral-700 py-2 px-3 font-semibold text-xs text-center whitespace-nowrap min-w-[150px]">
                              Shift Tujuan / Status
                            </th>

                            {/* Under Asprak Pengganti */}
                            <th className="bg-[#fdecae] text-[#5c3e03] dark:bg-amber-950/70 dark:text-amber-200 border-r border-slate-300 dark:border-neutral-700 py-2 px-3 font-semibold text-xs whitespace-nowrap min-w-[180px]">
                              Nama Lengkap
                            </th>
                            <th className="bg-[#fdecae] text-[#5c3e03] dark:bg-amber-950/70 dark:text-amber-200 border-r border-slate-300 dark:border-neutral-700 py-2 px-3 font-semibold text-xs text-center whitespace-nowrap min-w-[100px]">
                              Kode Asprak
                            </th>

                            {/* Under Status & Validasi */}
                            <th className="bg-slate-100 text-slate-700 dark:bg-neutral-800 dark:text-neutral-300 border-r border-slate-300 dark:border-neutral-700 py-2 px-3 font-semibold text-xs text-center whitespace-nowrap min-w-[130px]">
                              Status
                            </th>
                            {isComplianceAndIntegrity(sessionUser) && (
                              <>
                                <th className="bg-emerald-100 text-emerald-900 dark:bg-emerald-950/80 dark:text-emerald-200 border-r border-slate-300 dark:border-neutral-700 py-2 px-2.5 font-bold text-xs text-center whitespace-nowrap min-w-[70px]">
                                  ACC
                                </th>
                                <th className="bg-amber-100 text-amber-900 dark:bg-amber-950/80 dark:text-amber-200 border-r border-slate-300 dark:border-neutral-700 py-2 px-2.5 font-bold text-xs text-center whitespace-nowrap min-w-[85px]">
                                  ON HOLD
                                </th>
                                <th className="bg-rose-100 text-rose-900 dark:bg-rose-950/80 dark:text-rose-200 border-r border-slate-300 dark:border-neutral-700 py-2 px-2.5 font-bold text-xs text-center whitespace-nowrap min-w-[75px]">
                                  REJECT
                                </th>
                                <th className="bg-slate-100 text-slate-700 dark:bg-neutral-800 dark:text-neutral-300 py-2 px-2 font-semibold text-xs text-center whitespace-nowrap min-w-[80px]">
                                  Edit / Hapus
                                </th>
                              </>
                            )}
                          </tr>
                        </thead>

                        {/* Rows */}
                        <tbody className="divide-y divide-slate-200 dark:divide-neutral-800 bg-white dark:bg-[#0c0516]">
                          {filteredSwaps.length === 0 ? (
                            <tr>
                              <td
                                colSpan={isComplianceAndIntegrity(sessionUser) ? 11 : 7}
                                className="py-8 text-center text-xs font-mono text-slate-400"
                              >
                                Belum ada pengajuan pertukaran atau hibah shift pada filter ini.
                              </td>
                            </tr>
                          ) : (
                            filteredSwaps.map((row) => {
                      const isHibahRow = row.swapType === "HIBAH";
                      const srcInfo = getShiftDetails(row.shiftSource);
                      const tgtInfo = getShiftDetails(row.shiftTarget);

                      return (
                        <tr
                          key={row.id}
                          className="hover:bg-purple-50/40 dark:hover:bg-purple-950/20 transition-colors"
                        >
                          {/* Nama Lengkap Pemohon & Catatan / Bukti */}
                          <td className="py-3 px-3.5 border-r border-slate-200 dark:border-neutral-800">
                            <div className="font-semibold text-slate-900 dark:text-white font-sans text-xs">
                              {row.requesterName}
                            </div>
                            {isHibahRow && row.hibahCategory && (
                              <div className="text-[10px] font-mono text-amber-700 dark:text-amber-400 font-bold mt-0.5">
                                [{row.hibahCategory}]
                              </div>
                            )}
                            {row.note && (
                              <div className="text-[10px] text-slate-500 dark:text-neutral-400 italic mt-0.5 line-clamp-2">
                                {row.note}
                              </div>
                            )}
                            {isHibahRow && row.hibahProofUrl && (
                              <button
                                type="button"
                                onClick={() => setActiveProofModal(row)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500 hover:bg-amber-600 text-slate-950 text-[10px] font-mono font-bold transition-all cursor-pointer mt-1.5 shadow-2xs"
                              >
                                <Paperclip size={10} />
                                <span>Lihat Bukti Hibah</span>
                              </button>
                            )}
                          </td>

                          {/* Kode Asprak & Tipe Pemohon */}
                          <td className="py-3 px-3 text-center border-r border-slate-200 dark:border-neutral-800">
                            <div className="inline-flex flex-col items-center gap-1">
                              <span className="inline-block px-2.5 py-0.5 rounded font-mono font-bold text-xs bg-purple-100/70 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                {row.requesterCode}
                              </span>
                              <span className="inline-block px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                MODUL {row.modul === 2 || row.modul === 3 ? row.modul : 1}
                              </span>
                              {isHibahRow ? (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-mono font-black bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 shadow-2xs">
                                  <Gift size={9} /> HIBAH
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 border border-sky-300 dark:border-sky-800">
                                  <ArrowLeftRight size={9} /> TUKAR
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Shift Asal (Green Badge with Caret) */}
                          <td className="py-3 px-3 text-center border-r border-slate-200 dark:border-neutral-800">
                            <div className="inline-flex flex-col items-center gap-1">
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#c7e9bf] text-[#1b5e20] dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-400/80 dark:border-emerald-700 shadow-2xs">
                                SHIFT {row.shiftSource}
                                <ChevronDown size={12} className="text-[#1b5e20] dark:text-emerald-300" />
                              </span>
                              <span className="text-[10px] font-mono text-slate-500 dark:text-neutral-400">
                                {srcInfo.classCode} ({srcInfo.day})
                              </span>
                            </div>
                          </td>

                          {/* Shift Tujuan / Status Hibah */}
                          <td className="py-3 px-3 text-center border-r border-slate-200 dark:border-neutral-800">
                            {isHibahRow ? (
                              <div className="inline-flex flex-col items-center gap-1">
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300 dark:border-amber-700 shadow-2xs">
                                  <Gift size={12} className="text-amber-600 dark:text-amber-400" />
                                  HIBAH LEPAS
                                </span>
                                <span className="text-[10px] font-mono text-slate-500 dark:text-neutral-400">
                                  1 Arah (Tanpa Balasan)
                                </span>
                              </div>
                            ) : (
                              <div className="inline-flex flex-col items-center gap-1">
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#badbfb] text-[#0d47a1] dark:bg-sky-950/80 dark:text-sky-300 border border-sky-400/80 dark:border-sky-700 shadow-2xs">
                                  SHIFT {row.shiftTarget}
                                  <ChevronDown size={12} className="text-[#0d47a1] dark:text-sky-300" />
                                </span>
                                <span className="text-[10px] font-mono text-slate-500 dark:text-neutral-400">
                                  {tgtInfo.classCode} ({tgtInfo.day})
                                </span>
                              </div>
                            )}
                          </td>

                          {/* Nama Lengkap Pengganti */}
                          <td className="py-3 px-3.5 border-r border-slate-200 dark:border-neutral-800">
                            <div className="font-semibold text-slate-900 dark:text-white font-sans text-xs">
                              {row.replacementName}
                            </div>
                            {isHibahRow && (
                              <span className="text-[9px] font-mono text-emerald-600 dark:text-emerald-400">
                                (Penerima Tugas Hibah)
                              </span>
                            )}
                          </td>

                          {/* Kode Asprak Pengganti */}
                          <td className="py-3 px-3 text-center border-r border-slate-200 dark:border-neutral-800">
                            <span className="inline-block px-2.5 py-0.5 rounded font-mono font-bold text-xs bg-emerald-100/70 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              {row.replacementCode}
                            </span>
                          </td>

                          {/* 1. Status (Ditampilkan & Tidak Dihilangkan) */}
                          <td className="py-3 px-3 text-center border-r border-slate-200 dark:border-neutral-800">
                            {row.status === "APPROVED" ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 shadow-2xs">
                                <CheckCircle2 size={12} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                                <span>Disetujui</span>
                              </span>
                            ) : row.status === "PENDING" ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-700 shadow-2xs">
                                <Clock size={12} className="text-amber-600 dark:text-amber-400 shrink-0" />
                                <span>Menunggu</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-300 dark:border-rose-700 shadow-2xs">
                                <XCircle size={12} className="text-rose-600 dark:text-rose-400 shrink-0" />
                                <span>Ditolak</span>
                              </span>
                            )}
                          </td>

                          {isComplianceAndIntegrity(sessionUser) && (
                            <>
                              {/* 2. Kolom ACC */}
                              <td className="py-3 px-2 text-center border-r border-slate-200 dark:border-neutral-800">
                                <button
                                  type="button"
                                  onClick={() => handleSetSwapStatus(row.id, "APPROVED")}
                                  title="Setujui (ACC)"
                                  className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                                    row.status === "APPROVED"
                                      ? "bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-300 dark:ring-emerald-700"
                                      : "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80"
                                  }`}
                                >
                                  <Check size={12} />
                                  <span>ACC</span>
                                </button>
                              </td>

                              {/* 3. Kolom ON HOLD */}
                              <td className="py-3 px-2 text-center border-r border-slate-200 dark:border-neutral-800">
                                <button
                                  type="button"
                                  onClick={() => handleSetSwapStatus(row.id, "PENDING")}
                                  title="Tunda (ON HOLD)"
                                  className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                                    row.status === "PENDING"
                                      ? "bg-amber-500 text-slate-950 font-black shadow-xs ring-2 ring-amber-300 dark:ring-amber-700"
                                      : "bg-amber-50 hover:bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:hover:bg-amber-900/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800/80"
                                  }`}
                                >
                                  <Clock size={12} />
                                  <span>ON HOLD</span>
                                </button>
                              </td>

                              {/* 4. Kolom REJECT */}
                              <td className="py-3 px-2 text-center border-r border-slate-200 dark:border-neutral-800">
                                <button
                                  type="button"
                                  onClick={() => handleSetSwapStatus(row.id, "REJECTED")}
                                  title="Tolak (REJECT)"
                                  className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                                    row.status === "REJECTED"
                                      ? "bg-rose-600 text-white shadow-xs ring-2 ring-rose-300 dark:ring-rose-700"
                                      : "bg-rose-50 hover:bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800/80"
                                  }`}
                                >
                                  <X size={12} />
                                  <span>REJECT</span>
                                </button>
                              </td>

                              {/* 5. Kolom Edit / Hapus */}
                              <td className="py-3 px-2 text-center">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setEditingSwap(row)}
                                    title="Edit seluruh rincian pertukaran / hibah"
                                    className="p-1.5 rounded-lg border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-700 transition-colors cursor-pointer"
                                  >
                                    <Pencil size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteSwap(row.id)}
                                    title="Hapus catatan pertukaran / hibah"
                                    className="p-1.5 rounded-lg border border-slate-200 dark:border-neutral-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </td>
                            </>
                          )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            );
          })()}
            </div>

            <EditSwapModal
              swap={editingSwap}
              onClose={() => setEditingSwap(null)}
              onSave={handleSaveEditedSwap}
            />

            {/* MODAL POPUP PREVIEW BUKTI HIBAH SHIFT */}
            {activeProofModal && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
                <div className="relative w-full max-w-lg bg-white dark:bg-[#110722] border-2 border-amber-300 dark:border-amber-600 rounded-3xl p-6 shadow-2xl space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-neutral-800 pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-400 text-slate-950 flex items-center justify-center font-black shadow-xs">
                        <Gift size={20} />
                      </div>
                      <div>
                        <h4 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                          Bukti Pendukung Hibah Shift
                        </h4>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-neutral-400">
                          Pemberi Hibah: [{activeProofModal.requesterCode}] {activeProofModal.requesterName}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveProofModal(null)}
                      className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <div className="space-y-3 text-xs font-mono">
                    <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-neutral-900/60 border border-slate-200 dark:border-neutral-800">
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-bold block">Shift Dihibahkan:</span>
                        <span className="font-bold text-amber-700 dark:text-amber-400">
                          Shift {activeProofModal.shiftSource} ({getShiftDetails(activeProofModal.shiftSource).classCode})
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-bold block">Penerima Hibah:</span>
                        <span className="font-bold text-emerald-700 dark:text-emerald-300">
                          [{activeProofModal.replacementCode}] {activeProofModal.replacementName}
                        </span>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 space-y-1">
                      <span className="text-[10px] font-bold text-amber-900 dark:text-amber-300 uppercase block">
                        Alasan Hibah: {activeProofModal.hibahCategory || "Keperluan Khusus"}
                      </span>
                      <p className="text-xs text-slate-700 dark:text-neutral-300 leading-relaxed font-sans">
                        {activeProofModal.note || "Tidak ada catatan tambahan."}
                      </p>
                    </div>

                    {/* Lampiran Bukti File / Gambar */}
                    <div className="space-y-1.5">
                      <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-neutral-400">
                        Lampiran Dokumen / Foto Bukti:
                      </span>
                      {activeProofModal.hibahProofUrl ? (
                        <div className="relative rounded-2xl overflow-hidden border border-slate-300 dark:border-neutral-700 bg-black/5 dark:bg-black/30 p-2">
                          <img
                            src={activeProofModal.hibahProofUrl}
                            alt="Bukti Hibah Shift"
                            className="w-full max-h-72 object-contain mx-auto rounded-xl"
                          />
                          {activeProofModal.hibahProofName && (
                            <div className="mt-2 text-center text-[10px] font-mono text-slate-500">
                              {activeProofModal.hibahProofName}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="p-4 rounded-xl bg-slate-100 dark:bg-neutral-800 text-center text-slate-500 text-xs">
                          Tidak ada file foto terlampir.
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setActiveProofModal(null)}
                      className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white font-mono text-xs font-bold transition-all cursor-pointer shadow-xs"
                    >
                      Tutup Bukti
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 6. JADWAL PRAKTIKUM TAB (Full Matrix Timetable 26/27 matching Image 1) */}
        {activeTab === "jadwal_praktikum" && (
          <div className="space-y-6">
            <div className="bg-white dark:bg-[#0e071a] rounded-[2rem] p-6 sm:p-7 border border-slate-200/80 dark:border-purple-950/60 shadow-xs space-y-5 transition-colors">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-neutral-800 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                      Jadwal Praktikum ALPRO 26/27
                    </h2>
                    <span className="text-[10px] font-mono font-bold bg-blue-100 dark:bg-blue-900/40 text-blue-900 dark:text-blue-300 px-2.5 py-0.5 rounded-full">
                      15 Shift • Senin s.d. Sabtu
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-neutral-400 font-mono mt-1">
                    Matriks plotting jadwal praktikum dan penugasan shift asisten semester ganjil 2026/2027.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    href="/dashboard/assistant/presensi-asprak"
                    className="px-4 py-2 bg-[#7C3AED] hover:bg-[#6D28D9] text-white rounded-xl text-xs font-mono font-bold flex items-center gap-1.5 shadow-xs transition-all"
                  >
                    <Camera size={13} />
                    <span>Presensi Asprak ↗</span>
                  </Link>
                </div>
              </div>

              {/* TIMETABLE MATRIX TABLE */}
              <div className="border border-slate-300 dark:border-neutral-800 rounded-2xl overflow-hidden shadow-xs">
                {/* Main Blue Header Banner matching Image 1 */}
                <div className="bg-[#1E3A8A] text-white py-3.5 px-6 text-center font-black tracking-widest text-sm uppercase">
                  JADWAL PRAKTIKUM ALPRO 26/27
                </div>

                <div className="overflow-x-auto scrollbar-thin">
                  <table className="w-full border-collapse text-xs text-center min-w-[900px]">
                    <thead>
                      <tr className="bg-[#2563EB] text-white font-mono text-xs uppercase font-bold divide-x divide-blue-400/40">
                        <th className="py-2.5 px-3 w-28">JAM</th>
                        <th className="py-2.5 px-3">SENIN</th>
                        <th className="py-2.5 px-3">SELASA</th>
                        <th className="py-2.5 px-3">RABU</th>
                        <th className="py-2.5 px-3">KAMIS</th>
                        <th className="py-2.5 px-3">JUMAT</th>
                        <th className="py-2.5 px-3">SABTU</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-neutral-800 font-sans">
                      {/* Row 1: 06.30 - 07.30 (Shift 1, 4, 9, 13 mulai) */}
                      <tr className="divide-x divide-slate-200 dark:divide-neutral-800 h-14">
                        <td className="font-mono text-[11px] font-bold text-slate-600 dark:text-neutral-400 bg-slate-100 dark:bg-neutral-900">
                          06.30-07.30
                        </td>
                        {/* SENIN: SHIFT 1 (06.30 - 10.30) */}
                        <td rowSpan={4} className="p-1.5 align-middle">
                          <button
                            type="button"
                            onClick={() => setSelectedShiftForModal(1)}
                            className="w-full h-full min-h-[12rem] p-2.5 rounded-xl bg-blue-100 hover:bg-blue-200 border border-blue-300 text-blue-950 font-sans text-left transition-all cursor-pointer shadow-xs flex flex-col justify-center"
                          >
                            <div className="font-black text-xs">SHIFT 1</div>
                            <div className="font-bold text-sm text-blue-900">(SI-50-12)</div>
                            <div className="text-[10px] font-mono text-blue-700 mt-1">06.30 - 10.30</div>
                            <div className="text-[10px] font-mono text-blue-700">7 Grup (ADDH, IPGA, ...)</div>
                          </button>
                        </td>
                        {/* SELASA: SHIFT 4 (06.30 - 10.30) */}
                        <td rowSpan={4} className="p-1.5 align-middle">
                          <button
                            type="button"
                            onClick={() => setSelectedShiftForModal(4)}
                            className="w-full h-full min-h-[12rem] p-2.5 rounded-xl bg-teal-100 hover:bg-teal-200 border border-teal-300 text-teal-950 font-sans text-left transition-all cursor-pointer shadow-xs flex flex-col justify-center"
                          >
                            <div className="font-black text-xs">SHIFT 4</div>
                            <div className="font-bold text-sm text-teal-900">(SI-50-04)</div>
                            <div className="text-[10px] font-mono text-teal-700 mt-1">06.30 - 10.30</div>
                            <div className="text-[10px] font-mono text-teal-700">7 Grup (MUDI, MACY, ...)</div>
                          </button>
                        </td>
                        {/* RABU: EMPTY */}
                        <td></td>
                        {/* KAMIS: SHIFT 9 (06.30 - 10.30) */}
                        <td rowSpan={4} className="p-1.5 align-middle">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedShiftForModal(9);
                              setSelectedModalGroup(null);
                            }}
                            className="w-full h-full min-h-[12rem] p-2.5 rounded-xl bg-rose-200 hover:bg-rose-300 border border-rose-300 text-rose-950 font-sans text-left transition-all cursor-pointer shadow-xs flex flex-col justify-center"
                          >
                            <div className="font-black text-xs">SHIFT 9</div>
                            <div className="font-bold text-sm text-rose-900">(SI-50-03)</div>
                            <div className="text-[10px] font-mono text-rose-700 mt-1">06.30 - 10.30</div>
                            <div className="text-[10px] font-mono text-rose-700">7 Grup (HAFK, ALRS, ...)</div>
                          </button>
                        </td>
                        {/* JUMAT: EMPTY */}
                        <td></td>
                        {/* SABTU: SHIFT 13 (06.30 - 10.30) */}
                        <td rowSpan={4} className="p-1.5 align-middle">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedShiftForModal(13);
                              setSelectedModalGroup(null);
                            }}
                            className="w-full h-full min-h-[12rem] p-2.5 rounded-xl bg-blue-200 hover:bg-blue-300 border border-blue-300 text-blue-950 font-sans text-left transition-all cursor-pointer shadow-xs flex flex-col justify-center"
                          >
                            <div className="font-black text-xs">SHIFT 13</div>
                            <div className="font-bold text-sm text-blue-900">(SI-50-INT)</div>
                            <div className="text-[10px] font-mono text-blue-700 mt-1">06.30 - 10.30</div>
                            <div className="text-[10px] font-mono text-blue-700">3 Grup (RAZA, FAAA, ...)</div>
                          </button>
                        </td>
                      </tr>

                      {/* Row 2: 07.30 - 08.30 (Shift 11 Jumat mulai) */}
                      <tr className="divide-x divide-slate-200 dark:divide-neutral-800 h-14">
                        <td className="font-mono text-[11px] font-bold text-slate-600 dark:text-neutral-400 bg-slate-100 dark:bg-neutral-900">
                          07.30-08.30
                        </td>
                        <td></td>
                        {/* JUMAT: SHIFT 11 (07.30 - 11.30) */}
                        <td rowSpan={4} className="p-1.5 align-middle">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedShiftForModal(11);
                              setSelectedModalGroup(null);
                            }}
                            className="w-full h-full min-h-[12rem] p-2.5 rounded-xl bg-sky-200 hover:bg-sky-300 border border-sky-300 text-sky-950 font-sans text-left transition-all cursor-pointer shadow-xs flex flex-col justify-center"
                          >
                            <div className="font-black text-xs">SHIFT 11</div>
                            <div className="font-bold text-sm text-sky-900">(SI-50-01)</div>
                            <div className="text-[10px] font-mono text-sky-700 mt-1">07.30 - 11.30</div>
                            <div className="text-[10px] font-mono text-sky-700">7 Grup (AITS, ALRS, ...)</div>
                          </button>
                        </td>
                      </tr>

                      {/* Row 3: 08.30 - 09.30 */}
                      <tr className="divide-x divide-slate-200 dark:divide-neutral-800 h-14">
                        <td className="font-mono text-[11px] font-bold text-slate-600 dark:text-neutral-400 bg-slate-100 dark:bg-neutral-900">
                          08.30-09.30
                        </td>
                        <td></td>
                      </tr>

                      {/* Row 4: 09.30 - 10.30 (Shift 7 Rabu mulai) */}
                      <tr className="divide-x divide-slate-200 dark:divide-neutral-800 h-14">
                        <td className="font-mono text-[11px] font-bold text-slate-600 dark:text-neutral-400 bg-slate-100 dark:bg-neutral-900">
                          09.30-10.30
                        </td>
                        {/* RABU: SHIFT 7 (09.30 - 13.30) */}
                        <td rowSpan={4} className="p-1.5 align-middle">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedShiftForModal(7);
                              setSelectedModalGroup(null);
                            }}
                            className="w-full h-full min-h-[12rem] p-2.5 rounded-xl bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-950 font-sans text-left transition-all cursor-pointer shadow-xs flex flex-col justify-center"
                          >
                            <div className="font-black text-xs">SHIFT 7</div>
                            <div className="font-bold text-sm text-emerald-900">(SI-50-13)</div>
                            <div className="text-[10px] font-mono text-emerald-700 mt-1">09.30 - 13.30</div>
                            <div className="text-[10px] font-mono text-emerald-700">6 Grup (DEVO, GRGS, ...)</div>
                          </button>
                        </td>
                      </tr>

                      {/* Row 5: 10.30 - 11.30 (Shift 2, 5, 14 mulai) */}
                      <tr className="divide-x divide-slate-200 dark:divide-neutral-800 h-14">
                        <td className="font-mono text-[11px] font-bold text-slate-600 dark:text-neutral-400 bg-slate-100 dark:bg-neutral-900">
                          10.30-11.30
                        </td>
                        {/* SENIN: SHIFT 2 (10.30 - 14.30) */}
                        <td rowSpan={4} className="p-1.5 align-middle">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedShiftForModal(2);
                              setSelectedModalGroup(null);
                            }}
                            className="w-full h-full min-h-[12rem] p-2.5 rounded-xl bg-rose-200 hover:bg-rose-300 border border-rose-300 text-rose-950 font-sans text-left transition-all cursor-pointer shadow-xs flex flex-col justify-center"
                          >
                            <div className="font-black text-xs">SHIFT 2</div>
                            <div className="font-bold text-sm text-rose-900">(SI-50-02)</div>
                            <div className="text-[10px] font-mono text-rose-700 mt-1">10.30 - 14.30</div>
                            <div className="text-[10px] font-mono text-rose-700">7 Grup (GRGS, DEVO, ...)</div>
                          </button>
                        </td>
                        {/* SELASA: SHIFT 5 (10.30 - 14.30) */}
                        <td rowSpan={4} className="p-1.5 align-middle">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedShiftForModal(5);
                              setSelectedModalGroup(null);
                            }}
                            className="w-full h-full min-h-[12rem] p-2.5 rounded-xl bg-teal-100 hover:bg-teal-200 border border-teal-300 text-teal-950 font-sans text-left transition-all cursor-pointer shadow-xs flex flex-col justify-center"
                          >
                            <div className="font-black text-xs">SHIFT 5</div>
                            <div className="font-bold text-sm text-teal-900">(SI-50-09)</div>
                            <div className="text-[10px] font-mono text-teal-700 mt-1">10.30 - 14.30</div>
                            <div className="text-[10px] font-mono text-teal-700">7 Grup (TICS, SYOW, ...)</div>
                          </button>
                        </td>
                        <td></td>
                        {/* SABTU: SHIFT 14 (10.30 - 14.30) */}
                        <td rowSpan={4} className="p-1.5 align-middle">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedShiftForModal(14);
                              setSelectedModalGroup(null);
                            }}
                            className="w-full h-full min-h-[12rem] p-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 border border-slate-300 text-slate-900 font-sans text-left transition-all cursor-pointer shadow-xs flex flex-col justify-center"
                          >
                            <div className="font-black text-xs">SHIFT 14</div>
                            <div className="font-bold text-sm text-slate-800">(SI-50-07)</div>
                            <div className="text-[10px] font-mono text-slate-600 mt-1">10.30 - 14.30</div>
                            <div className="text-[10px] font-mono text-slate-600">7 Grup (IREM, NNUA, ...)</div>
                          </button>
                        </td>
                      </tr>

                      {/* Row 6: 11.30 - 12.30 */}
                      <tr className="divide-x divide-slate-200 dark:divide-neutral-800 h-14">
                        <td className="font-mono text-[11px] font-bold text-slate-600 dark:text-neutral-400 bg-slate-100 dark:bg-neutral-900">
                          11.30-12.30
                        </td>
                        <td></td>
                        <td></td>
                      </tr>

                      {/* Row 7: 12.30 - 13.30 */}
                      <tr className="divide-x divide-slate-200 dark:divide-neutral-800 h-14">
                        <td className="font-mono text-[11px] font-bold text-slate-600 dark:text-neutral-400 bg-slate-100 dark:bg-neutral-900">
                          12.30-13.30
                        </td>
                        <td></td>
                        <td></td>
                      </tr>

                      {/* Row 8: 13.30 - 14.30 (Shift 8 Rabu mulai) */}
                      <tr className="divide-x divide-slate-200 dark:divide-neutral-800 h-14">
                        <td className="font-mono text-[11px] font-bold text-slate-600 dark:text-neutral-400 bg-slate-100 dark:bg-neutral-900">
                          13.30-14.30
                        </td>
                        {/* RABU: SHIFT 8 (13.30 - 17.30) */}
                        <td rowSpan={4} className="p-1.5 align-middle">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedShiftForModal(8);
                              setSelectedModalGroup(null);
                            }}
                            className="w-full h-full min-h-[12rem] p-2.5 rounded-xl bg-orange-200 hover:bg-orange-300 border border-orange-300 text-orange-950 font-sans text-left transition-all cursor-pointer shadow-xs flex flex-col justify-center"
                          >
                            <div className="font-black text-xs">SHIFT 8</div>
                            <div className="font-bold text-sm text-orange-900">(SI-50-05)</div>
                            <div className="text-[10px] font-mono text-orange-700 mt-1">13.30 - 17.30</div>
                            <div className="text-[10px] font-mono text-orange-700">7 Grup (MJFA, MACY, ...)</div>
                          </button>
                        </td>
                        <td></td>
                        <td></td>
                      </tr>

                      {/* Row 9: 14.30 - 15.30 (Shift 3, 6, 10, 12, 15 mulai) */}
                      <tr className="divide-x divide-slate-200 dark:divide-neutral-800 h-14">
                        <td className="font-mono text-[11px] font-bold text-slate-600 dark:text-neutral-400 bg-slate-100 dark:bg-neutral-900">
                          14.30-15.30
                        </td>
                        {/* SENIN: SHIFT 3 (14.30 - 18.30) */}
                        <td rowSpan={4} className="p-1.5 align-middle">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedShiftForModal(3);
                              setSelectedModalGroup(null);
                            }}
                            className="w-full h-full min-h-[12rem] p-2.5 rounded-xl bg-rose-100 hover:bg-rose-200 border border-rose-300 text-rose-900 font-sans text-left transition-all cursor-pointer shadow-xs flex flex-col justify-center"
                          >
                            <div className="font-black text-xs">SHIFT 3</div>
                            <div className="font-bold text-sm text-rose-900">(SI-50-11)</div>
                            <div className="text-[10px] font-mono text-rose-700 mt-1">14.30 - 18.30</div>
                            <div className="text-[10px] font-mono text-rose-700">7 Grup (TICS, LAUF, ...)</div>
                          </button>
                        </td>
                        {/* SELASA: SHIFT 6 (14.30 - 18.30) */}
                        <td rowSpan={4} className="p-1.5 align-middle">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedShiftForModal(6);
                              setSelectedModalGroup(null);
                            }}
                            className="w-full h-full min-h-[12rem] p-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 font-sans text-left transition-all cursor-pointer shadow-xs flex flex-col justify-center"
                          >
                            <div className="font-black text-xs">SHIFT 6</div>
                            <div className="font-bold text-sm text-amber-900">(SI-50-10)</div>
                            <div className="text-[10px] font-mono text-amber-700 mt-1">14.30 - 18.30</div>
                            <div className="text-[10px] font-mono text-amber-700">7 Grup (IPGA, ADRP, ...)</div>
                          </button>
                        </td>
                        {/* KAMIS: SHIFT 10 (14.30 - 18.30) */}
                        <td rowSpan={4} className="p-1.5 align-middle">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedShiftForModal(10);
                              setSelectedModalGroup(null);
                            }}
                            className="w-full h-full min-h-[12rem] p-2.5 rounded-xl bg-purple-100 hover:bg-purple-200 border border-purple-300 text-purple-950 font-sans text-left transition-all cursor-pointer shadow-xs flex flex-col justify-center"
                          >
                            <div className="font-black text-xs">SHIFT 10</div>
                            <div className="font-bold text-sm text-purple-900">(SI-50-06)</div>
                            <div className="text-[10px] font-mono text-purple-700 mt-1">14.30 - 18.30</div>
                            <div className="text-[10px] font-mono text-purple-700">7 Grup (RAAP, ARSM, ...)</div>
                          </button>
                        </td>
                        {/* JUMAT: SHIFT 12 (14.30 - 18.30) */}
                        <td rowSpan={4} className="p-1.5 align-middle">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedShiftForModal(12);
                              setSelectedModalGroup(null);
                            }}
                            className="w-full h-full min-h-[12rem] p-2.5 rounded-xl bg-amber-200 hover:bg-amber-300 border border-amber-300 text-amber-950 font-sans text-left transition-all cursor-pointer shadow-xs flex flex-col justify-center"
                          >
                            <div className="font-black text-xs">SHIFT 12</div>
                            <div className="font-bold text-sm text-amber-900">(SI-50-08)</div>
                            <div className="text-[10px] font-mono text-amber-700 mt-1">14.30 - 18.30</div>
                            <div className="text-[10px] font-mono text-amber-700">7 Grup (ADRP, INTC, ...)</div>
                          </button>
                        </td>
                        {/* SABTU: SHIFT 15 (14.30 - 18.30) */}
                        <td rowSpan={4} className="p-1.5 align-middle">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedShiftForModal(15);
                              setSelectedModalGroup(null);
                            }}
                            className="w-full h-full min-h-[12rem] p-2.5 rounded-xl bg-rose-300/80 hover:bg-rose-300 border border-rose-400 text-rose-950 font-sans text-left transition-all cursor-pointer shadow-xs flex flex-col justify-center"
                          >
                            <div className="font-black text-xs">SHIFT 15</div>
                            <div className="font-bold text-sm text-rose-900">(SI-50-14)</div>
                            <div className="text-[10px] font-mono text-rose-700 mt-1">14.30 - 18.30</div>
                            <div className="text-[10px] font-mono text-rose-700">7 Grup (MACY, MUNR, ...)</div>
                          </button>
                        </td>
                      </tr>

                      {/* Row 10: 15.30 - 16.30 */}
                      <tr className="divide-x divide-slate-200 dark:divide-neutral-800 h-14">
                        <td className="font-mono text-[11px] font-bold text-slate-600 dark:text-neutral-400 bg-slate-100 dark:bg-neutral-900">
                          15.30-16.30
                        </td>
                      </tr>

                      {/* Row 11: 16.30 - 17.30 */}
                      <tr className="divide-x divide-slate-200 dark:divide-neutral-800 h-14">
                        <td className="font-mono text-[11px] font-bold text-slate-600 dark:text-neutral-400 bg-slate-100 dark:bg-neutral-900">
                          16.30-17.30
                        </td>
                      </tr>

                      {/* Row 12: 17.30 - 18.30 */}
                      <tr className="divide-x divide-slate-200 dark:divide-neutral-800 h-14">
                        <td className="font-mono text-[11px] font-bold text-slate-600 dark:text-neutral-400 bg-slate-100 dark:bg-neutral-900">
                          17.30-18.30
                        </td>
                        <td></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* MODAL POPUP: DETAIL PLOTTING SHIFT */}
              {selectedShiftForModal && (() => {
                const shiftDetail = ALPRO_15_SHIFTS.find((s) => s.shiftNumber === selectedShiftForModal);
                const plottingDetail = ALL_SHIFT_PLOTTINGS[selectedShiftForModal];

                return (
                  <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <div className="bg-white dark:bg-[#0e071a] rounded-[2rem] border border-slate-200 dark:border-purple-950 max-w-2xl w-full p-6 sm:p-7 space-y-5 shadow-2xl animate-fade-in max-h-[85vh] overflow-y-auto">
                      <div className="flex items-center justify-between border-b border-slate-100 dark:border-neutral-800 pb-3">
                        <div>
                          <div className="text-[11px] font-mono font-bold text-purple-700 dark:text-purple-300 uppercase">
                            DETAIL PLOTTING RESMI
                          </div>
                          <h3 className="text-xl font-black text-slate-900 dark:text-white">
                            SHIFT {shiftDetail?.shiftNumber}: {shiftDetail?.className}
                          </h3>
                          <div className="text-xs font-mono text-slate-500 dark:text-neutral-400 mt-0.5">
                            {shiftDetail?.day}, {shiftDetail?.timeDisplay} WIB • {shiftDetail?.room}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setSelectedShiftForModal(null)}
                          className="w-8 h-8 rounded-full bg-slate-100 dark:bg-neutral-800 hover:bg-slate-200 text-slate-700 dark:text-white flex items-center justify-center font-bold text-sm cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>

                      {plottingDetail && plottingDetail.isFinalized ? (
                        <div className="space-y-4">
                          <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center justify-between">
                            <span>Daftar Asisten &amp; Grup Mahasiswa:</span>
                            <span className="text-[11px] font-mono text-emerald-600 font-semibold">
                              ✓ Terverifikasi SK Plotting
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {plottingDetail.assistants.map((asst) => {
                              const profile = getAssistantByCode(asst.assistantCode);
                              const isSelected = selectedModalGroup === asst.group;
                              return (
                                <button
                                  type="button"
                                  key={asst.group}
                                  onClick={() => setSelectedModalGroup(isSelected ? null : asst.group)}
                                  className={`p-3 rounded-xl border flex items-center justify-between text-left transition-all cursor-pointer ${
                                    isSelected
                                      ? "bg-purple-100 dark:bg-purple-950/80 border-purple-400 dark:border-purple-600 ring-2 ring-purple-500/30"
                                      : "bg-slate-50 dark:bg-neutral-900/60 border-slate-200 dark:border-neutral-800 hover:border-purple-300 dark:hover:border-purple-800"
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-8 h-8 rounded-lg bg-purple-700 text-white font-mono font-bold text-xs flex items-center justify-center shrink-0">
                                      {asst.assistantCode}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                                        <span>Grup {asst.group}</span>
                                        <span className="text-[10px] font-normal text-slate-500">({asst.studentCount} praktikan)</span>
                                      </div>
                                      <div className="text-[10px] font-mono text-slate-500 dark:text-neutral-400 truncate max-w-[140px]">
                                        {profile?.name || asst.assistantCode}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex flex-col items-end gap-1 shrink-0">
                                    <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200">
                                      {profile?.role || "ASPRAK"}
                                    </span>
                                    <span className="text-[9px] font-mono text-purple-700 dark:text-purple-300">
                                      {isSelected ? "Tutup ▲" : "Lihat Praktikan ▼"}
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          {/* EXPANDED STUDENT LIST FOR SELECTED GROUP */}
                          {selectedModalGroup && (
                            <div className="p-4 rounded-2xl bg-purple-50/70 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-900/60 space-y-2.5 animate-fade-in">
                              <div className="flex items-center justify-between text-xs font-bold text-purple-950 dark:text-purple-200 border-b border-purple-200/60 dark:border-purple-900/40 pb-2">
                                <span>Daftar Praktikan Grup {selectedModalGroup}:</span>
                                <button
                                  type="button"
                                  onClick={() => setSelectedModalGroup(null)}
                                  className="text-[10px] font-mono text-purple-700 dark:text-purple-300 hover:underline cursor-pointer"
                                >
                                  Tutup List ✕
                                </button>
                              </div>
                              <div className="max-h-48 overflow-y-auto space-y-1.5 divide-y divide-purple-100 dark:divide-purple-900/30 pr-1">
                                {plottingDetail.students
                                  .filter((s) => s.group === selectedModalGroup)
                                  .map((s, idx) => (
                                    <div key={s.nim} className="pt-1.5 flex items-center justify-between text-[11px]">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <span className="font-mono text-slate-400 text-[10px] w-4">{idx + 1}.</span>
                                        <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{s.nim}</span>
                                        <span className="text-slate-700 dark:text-slate-300 font-medium truncate max-w-[240px]">{s.name}</span>
                                      </div>
                                      <span className="text-[10px] font-mono text-purple-600 dark:text-purple-400 font-semibold shrink-0">{s.className}</span>
                                    </div>
                                  ))}
                              </div>
                            </div>
                          )}

                          <div className="pt-2 flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (shiftDetail) setSelectedClassCode(shiftDetail.classCode);
                                switchTab("absensi");
                                setSelectedShiftForModal(null);
                              }}
                              className="px-4 py-2 bg-purple-700 hover:bg-purple-800 text-white text-xs font-mono font-bold rounded-xl transition-colors cursor-pointer"
                            >
                              Buka Absensi Kelas Ini →
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="p-8 text-center space-y-2 bg-slate-50 dark:bg-neutral-900/50 rounded-2xl border border-dashed border-slate-300 dark:border-neutral-700">
                          <Info size={28} className="text-amber-500 mx-auto" />
                          <div className="text-sm font-bold text-slate-900 dark:text-white">
                            Data Plotting Grup Menyusul
                          </div>
                          <p className="text-xs text-slate-500 dark:text-neutral-400 max-w-md mx-auto">
                            Data asisten penanggung jawab per grup praktikan untuk Shift {selectedShiftForModal} ({shiftDetail?.className}) sedang diproses oleh Koordinator Praktikum &amp; BPH.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        )}



        {/* MODUL & SILABUS TAB */}
        {(activeTab === "modul" || activeTab === "informasi") && (
          <div className="space-y-6">
            {/* Header matching Image 4 */}
            <div>
              <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
                Informasi Praktikan<span className="text-orange-500">.</span>
              </h1>
            </div>

            {/* Filter Pills & Search Bar matching Image 4 */}
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="px-4 py-2 rounded-full bg-white dark:bg-white/10 text-slate-900 dark:text-white text-xs font-bold shadow-xs border border-slate-200/80 dark:border-white/10 cursor-pointer"
                >
                  Aktif
                </button>
                <button
                  type="button"
                  className="px-4 py-2 rounded-full bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-neutral-400 text-xs font-medium hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Selesai
                </button>
              </div>

              {/* Search Bar matching Image 4 */}
              <div className="relative">
                <Search size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={studentInfoSearch}
                  onChange={(e) => setStudentInfoSearch(e.target.value)}
                  placeholder="Nama / NIM"
                  className="w-full pl-11 pr-10 py-2.5 bg-white dark:bg-[#120824] border border-slate-200/80 dark:border-purple-900/40 rounded-full text-xs text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500/20 shadow-xs"
                />
                <button
                  type="button"
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <Filter size={14} />
                </button>
              </div>
            </div>

            {/* Sub-header & Records matching Image 4 */}
            <div className="space-y-3">
              <div className="text-xs font-mono text-slate-400 space-y-0.5">
                <div className="font-semibold text-slate-600 dark:text-neutral-300">Modul 1</div>
                <div>{studentInfoRecords.length} catatan</div>
              </div>

              {studentInfoRecords.length === 0 ? (
                <div className="p-8 rounded-2xl bg-white dark:bg-[#120824] border border-slate-200/80 dark:border-purple-900/40 shadow-xs text-center space-y-2">
                  <Info size={26} className="text-purple-500 mx-auto opacity-70" />
                  <p className="text-xs font-bold text-slate-800 dark:text-white">
                    Belum ada catatan informasi praktikan
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-neutral-400 font-sans max-w-sm mx-auto">
                    Seluruh praktikan saat ini tercatat mengikuti jadwal shift reguler tanpa kendala atau perpindahan shift.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {studentInfoRecords
                    .filter(
                      (item) =>
                        item.name.toLowerCase().includes(studentInfoSearch.toLowerCase()) ||
                        item.detail.toLowerCase().includes(studentInfoSearch.toLowerCase())
                    )
                    .map((item) => (
                      <div
                        key={item.name}
                        className="p-4 rounded-2xl bg-white dark:bg-[#120824] border border-slate-200/80 dark:border-purple-900/40 shadow-xs flex items-center justify-between gap-4 hover:border-purple-300 dark:hover:border-purple-700 transition-all"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white uppercase tracking-tight truncate">
                            {item.name}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                            {item.detail}
                          </div>
                        </div>

                        <span
                          className={`px-3 py-1 rounded-full text-[11px] font-bold font-mono shrink-0 ${
                            item.type === "danger"
                              ? "bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400"
                              : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 6. LAPORAN KECURANGAN TAB */}
        {activeTab === "komdis" && (
          <div className="space-y-6">
            {/* Header with Permission-Aware Action */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
                  Laporan Kecurangan<span className="text-orange-500">.</span>
                </h1>
                <p className="text-xs text-slate-500 dark:text-neutral-400 font-mono mt-1">
                  Pengawasan integritas akademik &amp; investigasi pelanggaran praktikum ALPRO Telkom University.
                </p>
              </div>

              {/* Action Button: Khusus Admin dan Komdis */}
              {canReportCheating ? (
                <button
                  type="button"
                  onClick={() => setIsReportModalOpen(true)}
                  className="px-5 py-2.5 rounded-full bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 text-white text-xs font-bold shadow-md hover:shadow-lg transition-all flex items-center gap-2 cursor-pointer shrink-0 self-start sm:self-center"
                >
                  <AlertTriangle size={15} />
                  <span>+ Buat Laporan Kecurangan</span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-xs font-mono font-medium shrink-0 self-start sm:self-center">
                  <Lock size={13} />
                  <span>Pelaporan: Khusus Admin &amp; Komdis</span>
                </div>
              )}
            </div>

            {/* Informational Banner for Asprak (if not Admin/Komdis) */}
            {!canReportCheating && (
              <div className="p-4 rounded-2xl bg-purple-50/70 dark:bg-purple-950/40 border border-purple-200/80 dark:border-purple-800/60 text-xs text-purple-900 dark:text-purple-200 flex items-start sm:items-center gap-3">
                <Shield size={18} className="text-purple-600 dark:text-purple-400 shrink-0 mt-0.5 sm:mt-0" />
                <div className="text-[11px] leading-relaxed">
                  <strong>Hak Akses Terbatas (Asisten Praktikum):</strong> Hak pembuatan dan penerbitan laporan investigasi kecurangan dibatasi hanya untuk <strong>Tim Compliance &amp; Integrity (Komdis)</strong> dan <strong>Administrator Laboratorium</strong>. Apabila Anda mendapati indikasi kecurangan di meja praktikan, segera laporkan ke PIC Shift atau Tim Komdis yang bertugas.
                </div>
              </div>
            )}

            {/* Filter Pill & Search Bar */}
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="px-4 py-2 rounded-full bg-white dark:bg-white/10 text-slate-900 dark:text-white text-xs font-bold shadow-xs border border-slate-200/80 dark:border-white/10 flex items-center gap-2 cursor-pointer"
                >
                  <Flag size={13} className="text-purple-600" />
                  <span>Semua laporan</span>
                  <span className="w-5 h-5 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 font-mono text-[10px] font-bold flex items-center justify-center">
                    {cheatingReports.length}
                  </span>
                </button>
              </div>

              {/* Search Bar */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={cheatingSearchQuery}
                    onChange={(e) => setCheatingSearchQuery(e.target.value)}
                    placeholder="Nama mahasiswa, NIM, asisten pelapor, jenis pelanggaran..."
                    className="w-full pl-11 pr-10 py-2.5 bg-white dark:bg-[#120824] border border-slate-200/80 dark:border-purple-900/40 rounded-full text-xs text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500/20 shadow-xs"
                  />
                  <button
                    type="button"
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <Filter size={14} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setCheatingSearchQuery("")}
                  className="w-10 h-10 rounded-full bg-white dark:bg-[#120824] border border-slate-200/80 dark:border-purple-900/40 flex items-center justify-center text-slate-600 dark:text-neutral-300 hover:text-purple-600 shadow-xs cursor-pointer shrink-0"
                  title="Reset pencarian"
                >
                  <RotateCw size={15} />
                </button>
              </div>
            </div>

            {/* Reports Grid */}
            {cheatingReports.length === 0 ? (
              <div className="bg-white dark:bg-[#120824] rounded-2xl p-8 border border-slate-200/80 dark:border-purple-900/40 text-center space-y-3 shadow-xs">
                <ShieldCheck size={36} className="text-emerald-500 mx-auto" />
                <p className="text-sm font-bold text-slate-800 dark:text-white">
                  Tidak ada laporan kecurangan
                </p>
                <p className="text-xs text-slate-500 dark:text-neutral-400 font-sans max-w-md mx-auto">
                  Sistem pengawasan praktikum ALPRO bersih. Belum ada catatan indikasi kecurangan atau pelanggaran integritas akademik terdaftar.
                </p>
                {canReportCheating && (
                  <button
                    type="button"
                    onClick={() => setIsReportModalOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 hover:bg-purple-200 text-xs font-bold transition-all cursor-pointer mt-2"
                  >
                    <Plus size={14} />
                    <span>Laporkan Pelanggaran Baru</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {cheatingReports
                  .filter((rep) => {
                    if (!cheatingSearchQuery) return true;
                    const q = cheatingSearchQuery.toLowerCase();
                    return (
                      rep.name?.toLowerCase().includes(q) ||
                      rep.nim?.includes(q) ||
                      rep.reporter?.toLowerCase().includes(q) ||
                      rep.viol?.toLowerCase().includes(q) ||
                      rep.cls?.toLowerCase().includes(q)
                    );
                  })
                  .map((rep) => (
                    <div
                      key={rep.id || rep.nim}
                      className="p-5 rounded-2xl bg-white dark:bg-[#120824] border border-slate-200/80 dark:border-purple-900/40 shadow-xs hover:shadow-md transition-all space-y-3 relative group"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/50 uppercase">
                          {rep.status || "Investigasi Komdis"}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {rep.mod}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <div className="font-extrabold text-sm text-slate-900 dark:text-white uppercase tracking-tight leading-snug">
                          {rep.name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-neutral-400">
                          NIM: {rep.nim} • Kelas {rep.cls}
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/30 space-y-1">
                        <div className="text-xs font-bold text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                          <AlertTriangle size={13} className="shrink-0" />
                          <span>{rep.viol}</span>
                        </div>
                        {rep.desc && (
                          <p className="text-[11px] text-slate-600 dark:text-neutral-300 leading-relaxed">
                            {rep.desc}
                          </p>
                        )}
                        {rep.sanction && (
                          <div className="text-[10px] font-mono font-bold text-amber-700 dark:text-amber-400 pt-1">
                            Sanksi: {rep.sanction}
                          </div>
                        )}
                      </div>

                      <div className="pt-2 border-t border-slate-100 dark:border-white/10 flex items-center justify-between text-[10px] font-mono text-slate-400">
                        <span className="truncate max-w-[180px]">
                          Pelapor: {rep.reporter}
                        </span>
                        <span>{rep.time}</span>
                      </div>

                      {/* Delete action for Admin / Komdis */}
                      {canReportCheating && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCheatingReport(rep.id)}
                          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                          title="Hapus / Selesaikan Laporan"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}

        {/* 6. AKUN ASISTEN TAB - Full Modern Profile Page */}
        {activeTab === "akun" && (
          <div className="space-y-6">
            {/* Profile Header Card with Cover Banner & Avatar */}
            <div className="bg-white dark:bg-[#0e071a] rounded-[2rem] border border-slate-200/80 dark:border-purple-950/60 shadow-xs overflow-hidden transition-colors">
              {/* Cover Banner with Official EDM 3 Mascots Panorama */}
              <div className="relative h-44 sm:h-56 md:h-64 w-full overflow-hidden bg-[#ECE8F8] dark:bg-[#1C0D38]">
                <Image
                  src="/images/edm-3maskot-banner.png"
                  alt="EDM Laboratory 3 Mascots Banner"
                  fill
                  priority
                  className="object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent pointer-events-none" />
                <div className="absolute top-3.5 right-4 flex items-center gap-2 z-10">
                  <span className="text-[11px] font-mono font-bold text-purple-950 dark:text-purple-200 bg-white/85 dark:bg-black/60 backdrop-blur-md px-3 py-1 rounded-full border border-purple-200/70 dark:border-purple-800/60 shadow-xs">
                    R1 Lantai 8 TULT • EDM Lab
                  </span>
                </div>
              </div>

              {/* Profile Details & Avatar Bar */}
              <div className="px-5 sm:px-8 pb-6 pt-0">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 -mt-12 sm:-mt-14 mb-5 relative z-10">
                  {/* Large Avatar & Name Information */}
                  <div className="flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-5 min-w-0">
                    <div className="relative shrink-0">
                      <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-gradient-to-tr from-purple-700 to-indigo-600 p-1 shadow-xl ring-4 ring-white dark:ring-[#0e071a]">
                        <div className="w-full h-full rounded-xl bg-purple-950 flex items-center justify-center text-white text-3xl sm:text-4xl font-black font-mono shadow-inner">
                          {sessionUser.slice(0, 2)}
                        </div>
                      </div>
                      <span className="absolute bottom-1 right-1 w-5 h-5 rounded-full bg-emerald-500 ring-3 ring-white dark:ring-[#0e071a] animate-pulse" title="Sesi Aktif Online" />
                    </div>

                    <div className="space-y-1.5 pb-1 min-w-0">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight">
                          {currentAssistantProfile.name}
                        </h2>
                        <span className="font-mono text-xs font-bold text-purple-700 dark:text-purple-300 bg-purple-100 dark:bg-purple-950/80 px-2.5 py-0.5 rounded-lg border border-purple-300 dark:border-purple-800">
                          {currentAssistantProfile.code}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-neutral-400 font-mono flex items-center gap-1.5 flex-wrap">
                        <span>NIM: <strong className="text-slate-900 dark:text-neutral-200">{currentAssistantProfile.nim}</strong></span>
                        <span className="text-slate-300 dark:text-neutral-700">•</span>
                        <span>Kelas Asal: <strong className="text-slate-900 dark:text-neutral-200">{currentAssistantProfile.originClass}</strong></span>
                        <span className="text-slate-300 dark:text-neutral-700">•</span>
                        <span>Telkom University</span>
                      </p>
                      <div className="flex items-center gap-2 pt-0.5 flex-wrap">
                        <span className="text-[11px] font-mono font-bold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/60 px-3 py-1 rounded-full border border-purple-200/80 dark:border-purple-800/80">
                          {currentAssistantProfile.position} ({currentAssistantProfile.division})
                        </span>
                        <span className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1 rounded-full border border-emerald-200 dark:border-emerald-800">
                          Aktif Mengajar 2026/2027
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Profile Action Buttons */}
                  <div className="flex items-center gap-2 shrink-0 pt-2 md:pt-0">
                    <button
                      type="button"
                      onClick={() => alert("Profil telah disinkronkan dengan Data Asisten Resmi EDM Laboratory Telkom University.")}
                      className="px-4 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 hover:bg-slate-100 dark:hover:bg-neutral-800 text-xs font-bold text-slate-700 dark:text-neutral-200 transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
                    >
                      <Edit3 size={14} />
                      <span>Data Resmi</span>
                    </button>
                  </div>
                </div>

                {/* Quick Performance & Assignment Stats Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-100 dark:border-neutral-800 text-center">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-neutral-900/60 border border-slate-100 dark:border-neutral-800/60">
                    <div className="text-[10px] font-mono text-slate-400 uppercase">Divisi Lab</div>
                    <div className="text-base font-bold text-slate-900 dark:text-white mt-0.5 truncate">{currentAssistantProfile.division}</div>
                    <div className="text-[10px] text-purple-600 dark:text-purple-400 font-mono">{currentAssistantProfile.position}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-neutral-900/60 border border-slate-100 dark:border-neutral-800/60">
                    <div className="text-[10px] font-mono text-slate-400 uppercase">Total Mahasiswa</div>
                    <div className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">568 Mhs</div>
                    <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono">15 Kelas SI&apos;50</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-neutral-900/60 border border-slate-100 dark:border-neutral-800/60">
                    <div className="text-[10px] font-mono text-slate-400 uppercase">ID LINE</div>
                    <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 font-mono">{currentAssistantProfile.lineId}</div>
                    <div className="text-[10px] text-slate-500 dark:text-neutral-400 font-mono">Kontak Asisten</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-neutral-900/60 border border-slate-100 dark:border-neutral-800/60">
                    <div className="text-[10px] font-mono text-slate-400 uppercase">Tim Laboratorium</div>
                    <div className="text-lg font-bold text-purple-700 dark:text-purple-300 mt-0.5">32 Asisten</div>
                    <div className="text-[10px] text-purple-600 font-mono">EDM Laboratory</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Profile Content 2-Column Split */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column: Data Diri & Kontak Asisten */}
              <div className="lg:col-span-7 bg-white dark:bg-[#0e071a] rounded-2xl p-6 border border-slate-200/80 dark:border-purple-950/60 shadow-xs space-y-5 transition-colors">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-neutral-800 pb-3">
                  <div className="flex items-center gap-2">
                    <User size={18} className="text-purple-600 dark:text-purple-400" />
                    <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white uppercase tracking-wider">
                      Informasi Asisten Praktikum
                    </h3>
                  </div>
                  <span className="text-[10px] font-mono text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/60 px-2 py-0.5 rounded border border-purple-200 dark:border-purple-800 font-bold">
                    EDM Lab Official
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1 p-3 rounded-xl bg-slate-50/70 dark:bg-neutral-900/40 border border-slate-100 dark:border-neutral-800">
                    <div className="text-[10px] font-mono text-slate-400 uppercase">Nama Lengkap</div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {currentAssistantProfile.name}
                    </div>
                  </div>

                  <div className="space-y-1 p-3 rounded-xl bg-slate-50/70 dark:bg-neutral-900/40 border border-slate-100 dark:border-neutral-800">
                    <div className="text-[10px] font-mono text-slate-400 uppercase">Kode Lab / ID Asisten</div>
                    <div className="font-mono font-bold text-purple-700 dark:text-purple-300">{currentAssistantProfile.code}</div>
                  </div>

                  <div className="space-y-1 p-3 rounded-xl bg-slate-50/70 dark:bg-neutral-900/40 border border-slate-100 dark:border-neutral-800">
                    <div className="text-[10px] font-mono text-slate-400 uppercase">Nomor Induk Mahasiswa (NIM)</div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-white">
                      {currentAssistantProfile.nim}
                    </div>
                  </div>

                  <div className="space-y-1 p-3 rounded-xl bg-slate-50/70 dark:bg-neutral-900/40 border border-slate-100 dark:border-neutral-800">
                    <div className="text-[10px] font-mono text-slate-400 uppercase">Kelas Asal • Angkatan</div>
                    <div className="font-semibold text-slate-900 dark:text-white">{currentAssistantProfile.originClass} • S1 Sistem Informasi</div>
                  </div>

                  <div className="space-y-1 p-3 rounded-xl bg-slate-50/70 dark:bg-neutral-900/40 border border-slate-100 dark:border-neutral-800">
                    <div className="text-[10px] font-mono text-slate-400 uppercase flex items-center gap-1">
                      <Mail size={12} />
                      <span>Email Student Telkom</span>
                    </div>
                    <div className="font-mono text-slate-800 dark:text-slate-200 truncate" title={currentAssistantProfile.studentEmail}>
                      {currentAssistantProfile.studentEmail}
                    </div>
                  </div>

                  <div className="space-y-1 p-3 rounded-xl bg-slate-50/70 dark:bg-neutral-900/40 border border-slate-100 dark:border-neutral-800">
                    <div className="text-[10px] font-mono text-slate-400 uppercase flex items-center gap-1">
                      <Mail size={12} />
                      <span>Email Pribadi</span>
                    </div>
                    <div className="font-mono text-slate-800 dark:text-slate-200 truncate" title={currentAssistantProfile.personalEmail}>
                      {currentAssistantProfile.personalEmail}
                    </div>
                  </div>

                  <div className="space-y-1 p-3 rounded-xl bg-slate-50/70 dark:bg-neutral-900/40 border border-slate-100 dark:border-neutral-800">
                    <div className="text-[10px] font-mono text-slate-400 uppercase flex items-center gap-1">
                      <Phone size={12} />
                      <span>No. WhatsApp / HP</span>
                    </div>
                    <div className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {currentAssistantProfile.phone}
                    </div>
                  </div>

                  <div className="space-y-1 p-3 rounded-xl bg-slate-50/70 dark:bg-neutral-900/40 border border-slate-100 dark:border-neutral-800">
                    <div className="text-[10px] font-mono text-slate-400 uppercase">ID LINE</div>
                    <div className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                      @{currentAssistantProfile.lineId}
                    </div>
                  </div>

                  <div className="sm:col-span-2 space-y-1 p-3 rounded-xl bg-slate-50/70 dark:bg-neutral-900/40 border border-slate-100 dark:border-neutral-800">
                    <div className="text-[10px] font-mono text-slate-400 uppercase flex items-center gap-1">
                      <MapPin size={12} />
                      <span>Penugasan Laboratorium</span>
                    </div>
                    <div className="text-slate-800 dark:text-slate-200">
                      Praktikum Algoritma &amp; Pemrograman: Ruang R1, TULT Lt. 8 • Lab EDM: Gedung Pasca Sarjana Lt. 3, Telkom University
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Keamanan & Sesi */}
              <div className="lg:col-span-5 space-y-6">
                {/* Keamanan & Sesi Card */}
                <div className="bg-white dark:bg-[#0e071a] rounded-2xl p-6 border border-slate-200/80 dark:border-purple-950/60 shadow-xs space-y-3 transition-colors">
                  <div className="flex items-center gap-2 border-b border-slate-100 dark:border-neutral-800 pb-3">
                    <Lock size={18} className="text-purple-600 dark:text-purple-400" />
                    <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white uppercase tracking-wider">
                      Keamanan & Sesi
                    </h3>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between py-1 border-b border-slate-50 dark:border-neutral-800/60">
                      <span className="text-slate-500 dark:text-neutral-400 font-mono">Kata Sandi Akun</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900 dark:text-white tracking-wider">
                          {showMyPassword ? getExpectedPassword(sessionUser) : "••••••••••••"}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowMyPassword(!showMyPassword)}
                          className="p-1 text-slate-400 hover:text-purple-600 dark:hover:text-purple-400 transition-colors cursor-pointer"
                          title={showMyPassword ? "Sembunyikan Sandi" : "Lihat Kata Sandi"}
                        >
                          {showMyPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-slate-50 dark:border-neutral-800/60">
                      <span className="text-slate-500 dark:text-neutral-400 font-mono">Status Sesi Jaringan</span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-mono font-semibold flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Terenkripsi Internal Lab
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1">
                      <span className="text-slate-500 dark:text-neutral-400 font-mono">Terakhir Login</span>
                      <span className="font-mono text-slate-700 dark:text-neutral-300">Hari ini (Aktif)</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 1. PENGATURAN SUPER ADMIN: MASTER KREDENSIAL & PASSWORD ASISTEN (Khusus Super Admin: MACY & DEVO) */}
            {isSuperAdmin && (
              <div className="rounded-3xl border-2 border-amber-300/80 dark:border-amber-600/40 bg-gradient-to-b from-amber-50/60 via-white to-purple-50/40 dark:from-[#1b102e] dark:via-[#0e071a] dark:to-[#16082c] p-6 sm:p-8 shadow-md space-y-6 transition-colors">
                {/* Header Super Admin */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-amber-200/80 dark:border-amber-900/40 pb-5">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-500 to-yellow-400 text-slate-900 flex items-center justify-center font-black shadow-md ring-4 ring-amber-100 dark:ring-amber-950/60 shrink-0">
                      <KeyRound size={22} className="text-slate-900" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                          Pengaturan Super Admin • Master Kredensial Asisten
                        </h3>
                        <span className="text-[10px] font-mono font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 shadow-xs">
                          SUPER_ADMIN (MACY &amp; DEVO)
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-neutral-300 font-mono mt-0.5">
                        Hak akses eksklusif Super Admin. Melihat, memantau, dan mengelola kata sandi login seluruh 32 asisten praktikum.
                      </p>
                    </div>
                  </div>

                  {/* Global Toggle Button */}
                  <div className="flex items-center gap-2.5 shrink-0 self-start lg:self-center">
                    <button
                      type="button"
                      onClick={() => setShowAllPasswords(!showAllPasswords)}
                      className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-mono font-bold shadow-xs flex items-center gap-2 transition-all cursor-pointer"
                    >
                      {showAllPasswords ? <EyeOff size={14} /> : <Eye size={14} />}
                      <span>{showAllPasswords ? "Sembunyikan Semua Sandi" : "Tampilkan Semua Sandi"}</span>
                    </button>
                  </div>
                </div>

                {/* Telemetry Architecture Cards (Aturan Sandi Resmi) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-2xl bg-amber-100/70 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono font-bold text-amber-900 dark:text-amber-300">
                      <span>1. SUPER ADMIN (MACY &amp; DEVO)</span>
                      <span className="px-1.5 py-0.2 rounded bg-amber-200 dark:bg-amber-900 text-[9px]">2 Akun</span>
                    </div>
                    <div className="font-mono font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                      MACY194545 • DEVOADMINR1
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-neutral-400 font-sans">
                      Super Admin Otoritas Penuh (Devin &amp; Maurellio)
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-purple-100/70 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/60 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono font-bold text-purple-900 dark:text-purple-300">
                      <span>2. ADMIN (EXEC &amp; CNI)</span>
                      <span className="px-1.5 py-0.2 rounded bg-purple-200 dark:bg-purple-900 text-[9px]">9 Akun</span>
                    </div>
                    <div className="font-mono font-extrabold text-sm text-slate-900 dark:text-white">
                      [KODE]ADMINR1
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-neutral-400 font-sans">
                      Sekretaris, Bendahara, Komdis (CnI)
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-sky-100/70 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono font-bold text-sky-900 dark:text-sky-300">
                      <span>3. AKUN BIASA (ASPRAK)</span>
                      <span className="px-1.5 py-0.2 rounded bg-sky-200 dark:bg-sky-900 text-[9px]">21 Akun</span>
                    </div>
                    <div className="font-mono font-extrabold text-sm text-slate-900 dark:text-white">
                      [KODE]ALPRO123
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-neutral-400 font-sans">
                      CnM, TnC, Module Development
                    </div>
                  </div>
                </div>

                {/* Filter & Search Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  {/* Role filter badges */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                    {[
                      { id: "ALL", label: "Semua (32)" },
                      { id: "SUPER_ADMIN", label: "Super Admin (2)" },
                      { id: "ADMIN", label: "Administrator (9)" },
                      { id: "ASPRAK", label: "Asprak Biasa (21)" },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setPasswordRoleFilter(f.id as any)}
                        className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-all cursor-pointer ${
                          passwordRoleFilter === f.id
                            ? "bg-amber-500 text-slate-950 font-bold shadow-xs"
                            : "bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 text-slate-600 dark:text-neutral-300 hover:bg-slate-50 dark:hover:bg-neutral-800"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {/* Search input */}
                  <div className="relative min-w-[240px]">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Cari Nama / Kode / NIM..."
                      value={passwordSearchQuery}
                      onChange={(e) => setPasswordSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-white dark:bg-neutral-900 border border-slate-300 dark:border-neutral-700 rounded-xl text-xs font-mono focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                {/* Master Accounts & Passwords Table */}
                <div className="border border-amber-200/90 dark:border-neutral-800 rounded-2xl overflow-x-auto scrollbar-thin max-h-[520px] bg-white dark:bg-[#0e071a]">
                  <table className="w-full text-left text-xs whitespace-nowrap min-w-[900px]">
                    <thead className="bg-[#0e071a] dark:bg-[#140826] text-white text-[10px] font-mono uppercase tracking-wider sticky top-0 z-10">
                      <tr>
                        <th className="px-4 py-3.5">Kode</th>
                        <th className="px-4 py-3.5">Nama Asisten</th>
                        <th className="px-4 py-3.5">NIM (Username)</th>
                        <th className="px-4 py-3.5">Divisi &amp; Jabatan</th>
                        <th className="px-4 py-3.5 text-center">Hak Akses</th>
                        <th className="px-4 py-3.5">Kata Sandi (Password)</th>
                        <th className="px-4 py-3.5 text-center">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-neutral-800/80">
                      {ALPRO_ASSISTANTS
                        .filter((a) => {
                          const level = getAssistantAccessLevel(a.code);
                          const matchRole =
                            passwordRoleFilter === "ALL" ||
                            (passwordRoleFilter === "SUPER_ADMIN" && (level === "SUPER_ADMIN" || level === "ADMIN_BESAR")) ||
                            (passwordRoleFilter === "ADMIN" && level === "ADMIN") ||
                            (passwordRoleFilter === "ASPRAK" && level === "ASPRAK");

                          const q = passwordSearchQuery.toLowerCase();
                          const matchSearch =
                            !passwordSearchQuery ||
                            a.name.toLowerCase().includes(q) ||
                            a.code.toLowerCase().includes(q) ||
                            a.nim.includes(q) ||
                            a.division.toLowerCase().includes(q);

                          return matchRole && matchSearch;
                        })
                        .map((asst) => {
                          const level = getAssistantAccessLevel(asst.code);
                          const pass = getExpectedPassword(asst.code);
                          const isVisible = showAllPasswords || Boolean(visiblePasswordCodes[asst.code]);
                          const isCopied = copiedCode === asst.code;
                          const isCurrent = asst.code === sessionUser;

                          return (
                            <tr
                              key={asst.code}
                              className={`transition-colors ${
                                isCurrent
                                    ? "bg-amber-50/70 dark:bg-amber-950/20 font-semibold"
                                  : "hover:bg-slate-50 dark:hover:bg-neutral-900/60"
                              }`}
                            >
                              <td className="px-4 py-3">
                                <span className="inline-flex items-center gap-1 font-mono font-black text-xs px-2.5 py-0.5 rounded bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-300">
                                  {asst.code}
                                  {isCurrent && <span className="text-[10px] text-amber-500">★</span>}
                                </span>
                              </td>
                              <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                                {asst.name}
                              </td>
                              <td className="px-4 py-3 font-mono text-slate-700 dark:text-neutral-300">
                                {asst.nim}
                              </td>
                              <td className="px-4 py-3">
                                <span className={`inline-flex items-center text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
                                  asst.division === "Koordinator"
                                    ? "bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300"
                                    : asst.division === "Sekretaris & Bendahara"
                                    ? "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300"
                                    : asst.division === "Compliance & Integrity"
                                    ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300"
                                    : "bg-slate-100 dark:bg-neutral-800 text-slate-700 dark:text-neutral-300"
                                }`}>
                                  {asst.position}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-center">
                                <span className={`inline-block text-[10px] font-mono font-black px-2.5 py-0.5 rounded-full ${
                                  level === "SUPER_ADMIN" || level === "ADMIN_BESAR"
                                    ? "bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 shadow-2xs"
                                    : level === "ADMIN"
                                    ? "bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300 border border-purple-200 dark:border-purple-800"
                                    : "bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300"
                                }`}>
                                  {level === "SUPER_ADMIN" || level === "ADMIN_BESAR" ? "SUPER ADMIN" : level}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2">
                                  {isVisible ? (
                                    <span className="font-mono font-black text-xs px-2.5 py-1 rounded-md bg-amber-100 dark:bg-amber-950/80 text-amber-950 dark:text-amber-200 border border-amber-300 dark:border-amber-700 tracking-wider select-all">
                                      {pass}
                                    </span>
                                  ) : (
                                    <span className="font-mono font-bold text-xs px-2.5 py-1 rounded-md bg-slate-100 dark:bg-neutral-800 text-slate-400 tracking-widest select-none">
                                      ••••••••••••••
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => togglePasswordVisibility(asst.code)}
                                    className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                                    title={isVisible ? "Sembunyikan Sandi" : "Lihat Kata Sandi"}
                                  >
                                    {isVisible ? <EyeOff size={13} /> : <Eye size={13} />}
                                  </button>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleCopyPassword(asst.code, pass)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold transition-all cursor-pointer ${
                                    isCopied
                                      ? "bg-emerald-600 text-white"
                                      : "bg-slate-100 hover:bg-slate-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-slate-700 dark:text-neutral-300"
                                  }`}
                                  title="Salin Password ke Clipboard"
                                >
                                  {isCopied ? (
                                    <>
                                      <Check size={11} />
                                      <span>Tersalin!</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy size={11} />
                                      <span>Salin</span>
                                    </>
                                  )}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* FULL 32-ASSISTANT DIRECTORY TABLE (Admin Only Access) */}
            {currentRole === "SUPER_ADMIN" || currentRole === "ADMIN" || currentRole === "KOMDIS" || currentRole === "SEKBEN" ? (
              <div className="bg-white dark:bg-[#0e071a] rounded-2xl p-6 border border-slate-200/80 dark:border-purple-950/60 shadow-xs space-y-5 transition-colors">
                {/* Security Banner Khusus Jika Login sebagai Admin Biasa (Bukan Super Admin) */}
                {!isSuperAdmin && (
                  <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                        <Lock size={18} />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                          Pengaturan Sandi: Khusus Super Admin (MACY &amp; DEVO)
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-neutral-400 font-mono mt-0.5">
                          Akun Admin biasa hanya dapat mengelola direktori kontak operasional. Visibilitas seluruh kata sandi akun asisten dilindungi dan hanya dapat diakses melalui Pengaturan Super Admin (MACY &amp; DEVO).
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-md bg-amber-200/80 dark:bg-amber-900/80 text-amber-900 dark:text-amber-200 shrink-0 self-start sm:self-center">
                      Password Dilindungi
                    </span>
                  </div>
                )}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 dark:border-neutral-800 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                        Direktori Tim Asisten & Divisi Laboratorium EDM
                      </h3>
                      <span className="text-[10px] font-mono font-bold bg-purple-100 dark:bg-purple-900/50 text-purple-800 dark:text-purple-300 px-2.5 py-0.5 rounded-full">
                        32 Asisten Resmi
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-neutral-400 font-mono mt-1">
                      Daftar lengkap seluruh asisten praktikum Algoritma & Pemrograman beserta divisi, kontak WhatsApp, dan ID Line.
                    </p>
                  </div>

                  {/* Search input */}
                  <div className="relative min-w-[240px]">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Cari Asisten (Nama/Kode/NIM)..."
                      value={rosterSearch}
                      onChange={(e) => setRosterSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-neutral-900 border border-slate-300 dark:border-neutral-700 rounded-xl text-xs font-mono focus:outline-none focus:border-purple-500"
                    />
                  </div>
                </div>

                {/* Division Filter Badges */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                  {[
                    { id: "ALL", label: "Semua (32)" },
                    { id: "Koordinator", label: "Koordinator (1)" },
                    { id: "Sekretaris & Bendahara", label: "BPH/Sekben (3)" },
                    { id: "Compliance & Integrity", label: "CnI / Komdis (7)" },
                    { id: "Creative & Multimedia", label: "CnM (7)" },
                    { id: "Tech & Systems", label: "TnC (8)" },
                    { id: "Module Development", label: "MD (6)" },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setRosterDivisionFilter(f.id)}
                      className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-all cursor-pointer ${
                        rosterDivisionFilter === f.id
                          ? "bg-purple-700 text-white shadow-xs"
                          : "bg-slate-100 dark:bg-neutral-800 text-slate-600 dark:text-neutral-400 hover:bg-slate-200 dark:hover:bg-neutral-700"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {/* Roster Table */}
                <div className="border border-slate-200 dark:border-neutral-800 rounded-xl overflow-x-auto scrollbar-thin max-h-[500px]">
                  <table className="w-full text-left text-xs whitespace-nowrap min-w-[950px]">
                    <thead className="bg-[#0e071a] dark:bg-[#140826] text-white text-[10px] font-mono uppercase tracking-wider sticky top-0 z-10">
                      <tr>
                        <th className="px-4 py-3">Kode</th>
                        <th className="px-4 py-3">Nama Lengkap</th>
                        <th className="px-4 py-3">NIM</th>
                        <th className="px-4 py-3">Kelas Asal</th>
                        <th className="px-4 py-3">Jabatan & Divisi</th>
                        <th className="px-4 py-3">ID LINE</th>
                        <th className="px-4 py-3">No. HP / WhatsApp</th>
                        <th className="px-4 py-3">Email Student</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-neutral-800/80">
                      {ALPRO_ASSISTANTS
                        .filter((a) => {
                          const matchDiv = rosterDivisionFilter === "ALL" || a.division === rosterDivisionFilter;
                          const matchSearch =
                            !rosterSearch ||
                            a.name.toLowerCase().includes(rosterSearch.toLowerCase()) ||
                            a.code.toLowerCase().includes(rosterSearch.toLowerCase()) ||
                            a.nim.includes(rosterSearch) ||
                            a.lineId.toLowerCase().includes(rosterSearch.toLowerCase());
                          return matchDiv && matchSearch;
                        })
                        .map((asst) => {
                          const isCurrent = asst.code === sessionUser;
                          return (
                            <tr
                              key={asst.code}
                              className={`transition-colors ${
                                isCurrent
                                  ? "bg-purple-50/80 dark:bg-purple-950/40 font-semibold"
                                  : "hover:bg-slate-50 dark:hover:bg-neutral-900/60"
                              }`}
                            >
                              <td className="px-4 py-3">
                                <span className="inline-flex items-center gap-1 font-mono font-bold text-xs px-2 py-0.5 rounded bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-300">
                                  {asst.code}
                                  {isCurrent && <span className="text-[10px] text-emerald-600 dark:text-emerald-400">●</span>}
                                </span>
                              </td>
                              <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                                {asst.name}
                              </td>
                              <td className="px-4 py-3 font-mono text-slate-600 dark:text-neutral-400">
                                {asst.nim}
                              </td>
                              <td className="px-4 py-3 font-mono text-slate-600 dark:text-neutral-400">
                                {asst.originClass}
                              </td>
                              <td className="px-4 py-3">
                                <span className={`inline-flex items-center text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
                                  asst.division === "Koordinator"
                                    ? "bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300"
                                    : asst.division === "Sekretaris & Bendahara"
                                    ? "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300"
                                    : asst.division === "Compliance & Integrity"
                                    ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300"
                                    : asst.division === "Creative & Multimedia"
                                    ? "bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300"
                                    : asst.division === "Tech & Systems"
                                    ? "bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300"
                                    : "bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300"
                                }`}>
                                  {asst.position}
                                </span>
                              </td>
                              <td className="px-4 py-3 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                @{asst.lineId}
                              </td>
                              <td className="px-4 py-3 font-mono text-slate-700 dark:text-neutral-300">
                                {asst.phone}
                              </td>
                              <td className="px-4 py-3 font-mono text-[11px] text-slate-500 dark:text-neutral-400 truncate max-w-[200px]" title={asst.studentEmail}>
                                {asst.studentEmail}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="bg-white dark:bg-[#0e071a] rounded-2xl p-8 border border-slate-200/80 dark:border-purple-950/60 shadow-xs text-center space-y-4 transition-colors">
                <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto shadow-2xs">
                  <Lock size={24} />
                </div>
                <div className="max-w-md mx-auto space-y-1.5">
                  <h4 className="text-base font-bold text-slate-900 dark:text-white">
                    Direktori Kontak Tim Asisten Dibatasi
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-neutral-400 font-mono leading-relaxed">
                    Direktori lengkap kontak pribadi 32 asisten (No. HP/WhatsApp, ID Line, dan Email Student) hanya dapat diakses oleh akun <strong>Administrator &amp; Tim BPH Laboratorium EDM</strong> demi menjaga kerahasiaan dan privasi data asisten.
                  </p>
                </div>
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-100 dark:bg-neutral-800 text-slate-600 dark:text-neutral-300 text-xs font-mono font-semibold">
                  <Shield size={14} className="text-purple-600 dark:text-purple-400" />
                  Hak Akses Akun: Asisten Praktikum (Asprak Biasa)
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* MODAL PENGATURAN TOKEN LMS MOODLE */}
      {isLmsTokenModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#120824] w-full max-w-md rounded-3xl p-6 border border-slate-200 dark:border-purple-900/60 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-neutral-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 flex items-center justify-center">
                  <KeyRound size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Pengaturan Token LMS Tel-U
                  </h3>
                  <p className="text-[11px] text-slate-500 font-mono">
                    CeLOE Course {LMS_ALPRO_METADATA.courseId}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsLmsTokenModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-neutral-800 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3">
              <p className="text-xs text-slate-600 dark:text-neutral-300 leading-relaxed">
                Token WebService Moodle digunakan untuk menarik otomatis seluruh nilai praktikan (Warming Up, Pre Test, Practice, Jurnal, Post Test) secara real-time dari LMS.
              </p>

              <div className="space-y-1.5">
                <label className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-600 dark:text-neutral-400">
                  Webservice Token:
                </label>
                <input
                  type="text"
                  value={inputToken}
                  onChange={(e) => setInputToken(e.target.value.trim())}
                  placeholder="Masukkan 32 karakter token Moodle..."
                  className="w-full bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-xl px-3.5 py-2.5 font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500/30"
                />
              </div>

              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-[11px] font-mono text-emerald-800 dark:text-emerald-300 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <CheckCircle2 size={13} className="text-emerald-600" />
                  <span>Token Aktif Resmi:</span>
                </div>
                <div className="text-[10px] break-all opacity-90">
                  6c38aa62b4d58e4fee194f849e1d7562
                </div>
                <div className="text-[10px] opacity-75">
                  Pemilik: MAURELLIO CHRISTOPHER YONATHAN
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => {
                  setInputToken("6c38aa62b4d58e4fee194f849e1d7562");
                  setLmsToken("6c38aa62b4d58e4fee194f849e1d7562");
                  if (typeof window !== "undefined") {
                    localStorage.setItem("EDM_LMS_TOKEN", "6c38aa62b4d58e4fee194f849e1d7562");
                  }
                  setIsLmsTokenModalOpen(false);
                  syncLiveGrades();
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-mono font-semibold text-slate-600 dark:text-neutral-400 hover:bg-slate-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                Reset Default
              </button>
              <button
                type="button"
                onClick={() => {
                  setLmsToken(inputToken);
                  if (typeof window !== "undefined") {
                    localStorage.setItem("EDM_LMS_TOKEN", inputToken);
                  }
                  setIsLmsTokenModalOpen(false);
                  syncLiveGrades();
                }}
                className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold font-mono shadow-sm transition-all cursor-pointer"
              >
                Simpan &amp; Sinkronkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL BUAT LAPORAN KECURANGAN (Khusus Admin & Komdis) */}
      {isReportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-[#120824] rounded-3xl max-w-lg w-full border border-purple-200 dark:border-purple-900/60 shadow-2xl p-6 sm:p-7 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-neutral-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center font-bold">
                  <AlertTriangle size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Form Pelaporan Kecurangan
                  </h3>
                  <p className="text-[11px] font-mono text-purple-700 dark:text-purple-300">
                    Otoritas Komdis (CnI) &amp; Administrator ALPRO
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsReportModalOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitCheatingReport} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-mono font-bold text-slate-700 dark:text-neutral-300">
                    Kelas SI&apos;50:
                  </label>
                  <select
                    value={reportForm.classCode}
                    onChange={(e) => {
                      const newCls = e.target.value;
                      setReportForm((prev) => ({ ...prev, classCode: newCls }));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 font-mono text-xs text-slate-900 dark:text-white"
                  >
                    {SI50_CLASSES.map((cls) => (
                      <option key={cls.code} value={cls.code}>
                        {cls.name} ({cls.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-mono font-bold text-slate-700 dark:text-neutral-300">
                    Sesi / Modul:
                  </label>
                  <select
                    value={reportForm.module}
                    onChange={(e) => setReportForm((prev) => ({ ...prev, module: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 font-mono text-xs text-slate-900 dark:text-white"
                  >
                    {["Modul 1", "Modul 2", "Modul 3", "Modul 4", "Modul 5", "Modul 6", "Kuis Moodle", "Ujian Praktikum"].map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-mono font-bold text-slate-700 dark:text-neutral-300">
                  Pilih Mahasiswa Terlapor:
                </label>
                <select
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val) {
                      const [nim, ...nameParts] = val.split("|");
                      setReportForm((prev) => ({
                        ...prev,
                        nim: nim.trim(),
                        name: nameParts.join("|").trim(),
                      }));
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 font-mono text-xs text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="">-- Pilih dari Daftar Mahasiswa Kelas {reportForm.classCode} --</option>
                  {(MOODLE_STUDENTS_BY_CLASS[reportForm.classCode] || []).map((std) => (
                    <option key={std.nim} value={`${std.nim}|${std.name}`}>
                      {std.nim} — {std.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-mono font-bold text-slate-700 dark:text-neutral-300">
                    NIM Mahasiswa:
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="102022600xxx"
                    value={reportForm.nim}
                    onChange={(e) => setReportForm((prev) => ({ ...prev, nim: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 font-mono text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-mono font-bold text-slate-700 dark:text-neutral-300">
                    Nama Lengkap Mahasiswa:
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Nama mahasiswa..."
                    value={reportForm.name}
                    onChange={(e) => setReportForm((prev) => ({ ...prev, name: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-mono font-bold text-slate-700 dark:text-neutral-300">
                    Jenis Pelanggaran:
                  </label>
                  <select
                    value={reportForm.violationType}
                    onChange={(e) => setReportForm((prev) => ({ ...prev, violationType: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="Plagiarisme Kode Program">Plagiarisme Kode Program</option>
                    <option value="Penggunaan AI Unsanctioned">Penggunaan AI Unsanctioned / Tab Terlarang</option>
                    <option value="Joki Praktikum / Kuis">Joki Praktikum / Kuis</option>
                    <option value="Kecurangan Jurnal">Kecurangan Jurnal</option>
                    <option value="Pelanggaran Tata Tertib Lab">Pelanggaran Tata Tertib Lab</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-mono font-bold text-slate-700 dark:text-neutral-300">
                    Rekomendasi Sanksi:
                  </label>
                  <select
                    value={reportForm.sanction}
                    onChange={(e) => setReportForm((prev) => ({ ...prev, sanction: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="Peringatan 1 (SP1)">Peringatan 1 (SP1)</option>
                    <option value="Nilai Komponen Dibatalkan (0)">Nilai Komponen Dibatalkan (0)</option>
                    <option value="Skorsing Shift Praktikum">Skorsing Shift Praktikum</option>
                    <option value="Lapor Dosen Pengampu">Pelanggaran Berat (Lapor Dosen Pengampu)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-mono font-bold text-slate-700 dark:text-neutral-300">
                  Kronologi &amp; Bukti Pelanggaran:
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="Jelaskan kronologi kejadian kecurangan, PC yang digunakan, bukti temuan..."
                  value={reportForm.description}
                  onChange={(e) => setReportForm((prev) => ({ ...prev, description: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-xs text-slate-900 dark:text-white resize-none"
                />
              </div>

              <div className="p-3 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200/80 dark:border-purple-800/60 flex items-center justify-between text-[11px] font-mono">
                <span className="text-slate-600 dark:text-neutral-300">
                  Pelapor Resmi:
                </span>
                <span className="font-bold text-purple-800 dark:text-purple-300">
                  [{currentAssistantProfile.code}] {currentAssistantProfile.name}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setIsReportModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 text-slate-600 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-neutral-800 font-medium cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 text-white font-bold shadow-md cursor-pointer flex items-center gap-1.5"
                >
                  <AlertTriangle size={13} />
                  <span>Kirim Laporan Resmi Komdis</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MOBILE BOTTOM NAVIGATION BAR (Phones: sm:hidden) */}
      <nav className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0e071a]/95 backdrop-blur-md border-t border-slate-200/90 dark:border-purple-950/60 px-3 pt-2 pb-2 safe-pb flex items-center justify-around shadow-lg">
        <button
          type="button"
          onClick={() => switchTab("dashboard")}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
            activeTab === "dashboard" ? "text-purple-600 dark:text-purple-400 font-bold" : "text-slate-500 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white"
          }`}
        >
          <Home size={18} />
          <span>Dashboard</span>
        </button>

        <button
          type="button"
          onClick={() => switchTab("absensi")}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
            activeTab === "absensi" ? "text-purple-600 dark:text-purple-400 font-bold" : "text-slate-500 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white"
          }`}
        >
          <CheckSquare size={18} />
          <span>Presensi</span>
        </button>

        <button
          type="button"
          onClick={() => switchTab("penilaian")}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
            activeTab === "penilaian" ? "text-purple-600 dark:text-purple-400 font-bold" : "text-slate-500 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white"
          }`}
        >
          <BarChart3 size={18} />
          <span>Nilai</span>
        </button>

        <button
          type="button"
          onClick={() => switchTab("jadwal")}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
            activeTab === "jadwal" ? "text-purple-600 dark:text-purple-400 font-bold" : "text-slate-500 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white"
          }`}
        >
          <ArrowLeftRight size={18} />
          <span>Swap</span>
        </button>

        <button
          type="button"
          onClick={() => setIsMobileMenuOpen(true)}
          className="flex flex-col items-center gap-0.5 text-[10px] font-semibold text-slate-500 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white transition-colors cursor-pointer"
        >
          <Menu size={18} />
          <span>Menu</span>
        </button>
      </nav>
    </div>
  );
}
