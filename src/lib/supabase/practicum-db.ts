import { createClient, isSupabaseConfigured } from "./client";

/**
 * Shared Supabase helper for EDM Practicum operational data:
 * - Presensi Asprak (`asprak_attendance`)
 * - Penilaian Praktikan Modul 1-3 (`student_grades`)
 * - Dokumentasi Ruang Lab (`lab_documentation`)
 * - Pertukaran & Hibah Shift (`shift_swaps`)
 * - Laporan Kecurangan (`cheating_reports`)
 */

export async function fetchAsprakAttendanceFromDb() {
  if (!isSupabaseConfigured()) return null;
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("asprak_attendance")
      .select("*")
      .order("created_at", { ascending: false });
    if (error || !data) return null;
    return data.map((row: any) => ({
      id: row.id,
      assistantCode: row.assistant_code,
      assistantName: row.assistant_name,
      assistantRole: row.assistant_role,
      division: row.division,
      shiftNumber: row.shift_number,
      className: row.class_name,
      shiftTime: row.shift_time,
      timestamp: row.timestamp_label,
      photoUrl: row.photo_url,
      status: row.status,
      notes: row.notes || "",
      verifiedBySystem: row.verified_by_system ?? true,
    }));
  } catch {
    return null;
  }
}

export interface DbWriteResult {
  ok: boolean;
  error?: string;
}

function formatSupabaseError(err: unknown): string {
  const raw =
    typeof err === "string"
      ? err
      : err && typeof err === "object" && "message" in err
        ? String((err as { message?: unknown }).message || "")
        : "Gagal terhubung ke Supabase.";
  if (raw.includes("526") || raw.includes("hibernation-pool") || raw.includes("Invalid SSL certificate")) {
    return "Project Supabase sedang paused/hibernasi (Error 526). Klik 'Restore project' di Supabase Dashboard.";
  }
  if (raw.includes("<!DOCTYPE html>")) {
    return "Server Supabase tidak merespons (HTML error). Periksa status project Supabase.";
  }
  return raw || "Gagal menyimpan ke Supabase.";
}

export async function insertAsprakAttendanceWithStatus(record: {
  id: string;
  assistantCode: string;
  assistantName: string;
  assistantRole: string;
  division: string;
  shiftNumber: number;
  className: string;
  shiftTime: string;
  timestamp: string;
  photoUrl: string;
  status: string;
  notes: string;
  verifiedBySystem?: boolean;
}): Promise<DbWriteResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Konfigurasi Supabase (.env) belum aktif." };
  }
  try {
    const supabase = createClient();
    const { error } = await supabase.from("asprak_attendance").upsert(
      {
        id: record.id,
        assistant_code: record.assistantCode,
        assistant_name: record.assistantName,
        assistant_role: record.assistantRole,
        division: record.division,
        shift_number: record.shiftNumber,
        class_name: record.className,
        shift_time: record.shiftTime,
        timestamp_label: record.timestamp,
        photo_url: record.photoUrl,
        status: record.status,
        notes: record.notes,
        verified_by_system: record.verifiedBySystem ?? true,
      },
      { onConflict: "id" }
    );
    if (error) {
      return { ok: false, error: formatSupabaseError(error) };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatSupabaseError(err) };
  }
}

export async function insertAsprakAttendanceToDb(record: {
  id: string;
  assistantCode: string;
  assistantName: string;
  assistantRole: string;
  division: string;
  shiftNumber: number;
  className: string;
  shiftTime: string;
  timestamp: string;
  photoUrl: string;
  status: string;
  notes: string;
  verifiedBySystem?: boolean;
}) {
  const res = await insertAsprakAttendanceWithStatus(record);
  return res.ok;
}

export async function deleteAsprakAttendanceFromDb(id: string) {
  if (!isSupabaseConfigured()) return false;
  try {
    const supabase = createClient();
    const { error } = await supabase.from("asprak_attendance").delete().eq("id", id);
    return !error;
  } catch {
    return false;
  }
}

export interface DbStudentGradeOverride {
  modul: 1 | 2 | 3;
  classCode: string;
  nim: string;
  name: string;
  assistantCode?: string;
  group?: string;
  enrollLms?: "SUDAH" | "BELUM" | "";
  absensi?: string;
  warmingUp: string;
  preTest: string;
  practice: string;
  jurnal: string;
  postTest: string;
  abnormalStatus?: "" | "TIDAK_MENGUMPULKAN" | "KECURANGAN";
}

export async function fetchStudentGradesFromDb(): Promise<DbStudentGradeOverride[] | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const supabase = createClient();
    // Ambil per modul (masing-masing maks 576 baris) agar tidak terpotong batas default 1.000 baris PostgREST Supabase
    const [m1Res, m2Res, m3Res] = await Promise.all([
      supabase.from("student_grades").select("*").eq("modul", 1).limit(1000),
      supabase.from("student_grades").select("*").eq("modul", 2).limit(1000),
      supabase.from("student_grades").select("*").eq("modul", 3).limit(1000),
    ]);
    if (m1Res.error && m2Res.error && m3Res.error) return null;
    const data = [
      ...(m1Res.data || []),
      ...(m2Res.data || []),
      ...(m3Res.data || []),
    ];
    return data.map((row: any) => ({
      modul: row.modul as 1 | 2 | 3,
      classCode: row.class_code,
      nim: row.nim,
      name: row.name,
      assistantCode: row.assistant_code || undefined,
      group: row.group_code || undefined,
      enrollLms: (row.enroll_lms || "") as "SUDAH" | "BELUM" | "",
      absensi: row.absensi || "",
      warmingUp: row.warming_up || "",
      preTest: row.pre_test || "",
      practice: row.practice || "",
      jurnal: row.jurnal || "",
      postTest: row.post_test || "",
      abnormalStatus: (row.abnormal_status || "") as "" | "TIDAK_MENGUMPULKAN" | "KECURANGAN",
    }));
  } catch {
    return null;
  }
}

export async function upsertStudentGradeToDb(
  row: DbStudentGradeOverride,
  updatedBy = ""
) {
  if (!isSupabaseConfigured()) return false;
  try {
    const supabase = createClient();
    const { error } = await supabase.from("student_grades").upsert(
      {
        modul: row.modul,
        class_code: row.classCode,
        nim: row.nim,
        name: row.name,
        assistant_code: row.assistantCode || "",
        group_code: row.group || "",
        enroll_lms: row.enrollLms || "",
        absensi: row.absensi || "",
        warming_up: row.warmingUp || "",
        pre_test: row.preTest || "",
        practice: row.practice || "",
        jurnal: row.jurnal || "",
        post_test: row.postTest || "",
        abnormal_status: row.abnormalStatus || "",
        updated_by: updatedBy,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "modul,class_code,nim" }
    );
    return !error;
  } catch {
    return false;
  }
}

export async function fetchLabDocumentationFromDb(shiftNumber: number) {
  if (!isSupabaseConfigured()) return null;
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("lab_documentation")
      .select("*")
      .eq("shift_number", shiftNumber);
    if (error || !data) return null;
    return data as {
      shift_number: number;
      phase: "sebelum" | "sedang" | "sesudah";
      notes: string;
      photos: { id: string; url: string; time: string; note: string }[];
    }[];
  } catch {
    return null;
  }
}

export async function fetchAllLabDocumentationFromDb() {
  if (!isSupabaseConfigured()) return null;
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("lab_documentation")
      .select("*")
      .gte("shift_number", 1);
    if (error || !data) return null;
    return data as {
      shift_number: number;
      phase: "sebelum" | "sedang" | "sesudah";
      notes: string;
      photos: { id: string; url: string; time: string; note: string }[];
      updated_by?: string;
      updated_at?: string;
    }[];
  } catch {
    return null;
  }
}

export async function upsertLabDocumentationWithStatus(
  shiftNumber: number,
  phase: "sebelum" | "sedang" | "sesudah",
  notes: string,
  photos: { id: string; url: string; time: string; note: string }[],
  updatedBy = ""
): Promise<DbWriteResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Konfigurasi Supabase (.env) belum aktif." };
  }
  try {
    const supabase = createClient();
    const { error } = await supabase.from("lab_documentation").upsert(
      {
        shift_number: shiftNumber,
        phase,
        notes,
        photos,
        updated_by: updatedBy,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "shift_number,phase" }
    );
    if (error) {
      return { ok: false, error: formatSupabaseError(error) };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatSupabaseError(err) };
  }
}

export async function upsertLabDocumentationToDb(
  shiftNumber: number,
  phase: "sebelum" | "sedang" | "sesudah",
  notes: string,
  photos: { id: string; url: string; time: string; note: string }[],
  updatedBy = ""
) {
  const res = await upsertLabDocumentationWithStatus(shiftNumber, phase, notes, photos, updatedBy);
  return res.ok;
}

function parseSwapModul(row: { modul?: number | null; date_label?: string | null }): 1 | 2 | 3 {
  if (row.modul === 1 || row.modul === 2 || row.modul === 3) return row.modul;
  const match = String(row.date_label || "").match(/Modul\s*([123])/i);
  if (match) {
    const n = Number(match[1]);
    if (n === 1 || n === 2 || n === 3) return n;
  }
  return 1;
}

export async function fetchShiftSwapsFromDb() {
  if (!isSupabaseConfigured()) return null;
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("shift_swaps")
      .select("*")
      .order("created_at", { ascending: false });
    if (error || !data) return null;
    return data.map((row: any) => ({
      id: row.id,
      requesterName: row.requester_name,
      requesterCode: row.requester_code,
      shiftSource: row.shift_source,
      shiftTarget: row.shift_target ?? undefined,
      replacementName: row.replacement_name,
      replacementCode: row.replacement_code,
      status: row.status as "APPROVED" | "PENDING" | "REJECTED",
      note: row.notes || "",
      date: String(row.date_label || "").replace(/\s*•\s*Modul\s*[123]/i, "").trim(),
      modul: parseSwapModul(row),
      swapType: (row.swap_type || "SWAP") as "SWAP" | "HIBAH",
      hibahCategory: row.hibah_category || undefined,
      hibahProofUrl: row.hibah_proof_url || undefined,
      hibahProofName: row.hibah_proof_name || undefined,
    }));
  } catch {
    return null;
  }
}

export async function upsertShiftSwapToDb(swap: {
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
}) {
  if (!isSupabaseConfigured()) return false;
  try {
    const supabase = createClient();
    const cleanDate = String(swap.date || "").replace(/\s*•\s*Modul\s*[123]/i, "").trim();
    const modulNum = swap.modul === 2 || swap.modul === 3 ? swap.modul : 1;
    const dateWithModul = cleanDate ? `${cleanDate} • Modul ${modulNum}` : `Modul ${modulNum}`;
    const { error } = await supabase.from("shift_swaps").upsert(
      {
        id: String(swap.id),
        requester_name: swap.requesterName,
        requester_code: swap.requesterCode,
        shift_source: swap.shiftSource,
        shift_target: swap.shiftTarget ?? null,
        replacement_name: swap.replacementName,
        replacement_code: swap.replacementCode,
        status: swap.status,
        notes: swap.note || "",
        date_label: dateWithModul,
        swap_type: swap.swapType || "SWAP",
        hibah_category: swap.hibahCategory || "",
        hibah_proof_url: swap.hibahProofUrl || "",
        hibah_proof_name: swap.hibahProofName || "",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );
    return !error;
  } catch {
    return false;
  }
}

export async function deleteShiftSwapFromDb(id: string | number) {
  if (!isSupabaseConfigured()) return false;
  try {
    const supabase = createClient();
    const { error } = await supabase.from("shift_swaps").delete().eq("id", String(id));
    return !error;
  } catch {
    return false;
  }
}

export async function fetchCheatingReportsFromDb() {
  if (!isSupabaseConfigured()) return null;
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("cheating_reports")
      .select("*")
      .order("created_at", { ascending: false });
    if (error || !data) return null;
    return data.map((row: any) => ({
      id: row.id,
      nim: row.student_nim,
      name: row.student_name,
      cls: row.class_code,
      mod: row.module_name || "Modul 1",
      viol: row.violation_type,
      desc: row.description || "",
      sanction: row.sanction || "",
      status: row.status || "Investigasi Komdis",
      reporter: row.reporter || "",
      time: row.time_label || row.created_at,
    }));
  } catch {
    return null;
  }
}

export async function upsertCheatingReportToDb(report: {
  id: string;
  nim: string;
  name: string;
  cls: string;
  mod: string;
  viol: string;
  desc: string;
  sanction: string;
  status: string;
  reporter: string;
  time: string;
}) {
  if (!isSupabaseConfigured()) return false;
  try {
    const supabase = createClient();
    const { error } = await supabase.from("cheating_reports").upsert(
      {
        id: report.id,
        student_nim: report.nim,
        student_name: report.name,
        class_code: report.cls,
        module_name: report.mod || "Modul 1",
        violation_type: report.viol,
        description: report.desc || "",
        sanction: report.sanction || "",
        status: report.status || "Investigasi Komdis",
        reporter: report.reporter || "",
        time_label: report.time || "",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );
    return !error;
  } catch {
    return false;
  }
}

export async function deleteCheatingReportFromDb(id: string) {
  if (!isSupabaseConfigured()) return false;
  try {
    const supabase = createClient();
    const { error } = await supabase.from("cheating_reports").delete().eq("id", id);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Subscribe to real-time Postgres changes across one or more practicum tables
 * so updates from any assistant account (e.g. MACY -> DEVO) sync immediately.
 */
export function subscribePracticumTables(
  tables: string[],
  onChange: (table: string) => void
): () => void {
  if (!isSupabaseConfigured() || typeof window === "undefined") {
    return () => {};
  }
  try {
    const supabase = createClient();
    const channel = supabase.channel(`practicum-sync-${tables.join("-")}-${Date.now()}`);
    for (const table of tables) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        () => onChange(table)
      );
    }
    channel.subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  } catch {
    return () => {};
  }
}
