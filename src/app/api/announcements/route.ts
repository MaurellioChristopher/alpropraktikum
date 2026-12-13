import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getAssistantAccessLevel, getAssistantByCode } from "@/data/assistants-roster";

export interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  category: "INFO" | "DEADLINE" | "PENTING";
  authorCode: string;
  authorRole: string;
  timeLabel: string;
  createdAt?: string;
}

const FALLBACK_SHIFT = 0;
const FALLBACK_PHASE = "sebelum";

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function canBroadcast(code: string): boolean {
  if (!code) return false;
  const level = getAssistantAccessLevel(code);
  return level === "SUPER_ADMIN" || level === "ADMIN" || level === "ADMIN_BESAR";
}

function isMissingAnnouncementsTable(err: { message?: string; code?: string } | null): boolean {
  if (!err) return false;
  const msg = String(err.message || "");
  return (
    err.code === "42P01" ||
    err.code === "PGRST205" ||
    msg.includes("does not exist") ||
    msg.includes("Could not find the table")
  );
}

async function readFallbackList(supabase: NonNullable<ReturnType<typeof getSupabaseAdmin>>): Promise<AnnouncementItem[]> {
  const { data } = await supabase
    .from("lab_documentation")
    .select("notes")
    .eq("shift_number", FALLBACK_SHIFT)
    .eq("phase", FALLBACK_PHASE)
    .maybeSingle();

  if (!data?.notes) return [];
  try {
    const parsed = JSON.parse(data.notes);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeFallbackList(
  supabase: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  items: AnnouncementItem[],
  updatedBy: string
) {
  const { error } = await supabase.from("lab_documentation").upsert(
    {
      shift_number: FALLBACK_SHIFT,
      phase: FALLBACK_PHASE,
      notes: JSON.stringify(items),
      photos: [],
      updated_by: updatedBy,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "shift_number,phase" }
  );
  return error;
}

export async function GET() {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ ok: true, items: [] });
    }

    const { data, error } = await supabase
      .from("announcements")
      .select("*")
      .order("created_at", { ascending: false });

    if (isMissingAnnouncementsTable(error)) {
      const fallback = await readFallbackList(supabase);
      return NextResponse.json({ ok: true, items: fallback });
    }

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    const items: AnnouncementItem[] = (data || []).map((r: any) => ({
      id: r.id,
      title: r.title,
      message: r.message,
      category: (r.category || "INFO") as "INFO" | "DEADLINE" | "PENTING",
      authorCode: r.author_code,
      authorRole: r.author_role || "",
      timeLabel: r.time_label || "",
      createdAt: r.created_at,
    }));

    return NextResponse.json({ ok: true, items });
  } catch {
    return NextResponse.json({ ok: false, error: "Gagal memuat pengumuman." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const sessionCode = req.cookies.get("mock_session")?.value?.trim().toUpperCase() || "";
    if (!canBroadcast(sessionCode)) {
      return NextResponse.json(
        { ok: false, error: "Hanya BPH, Koordinator, atau Komdis yang dapat membuat pengumuman resmi." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const title = String(body?.title || "").trim();
    const message = String(body?.message || "").trim();
    const rawCat = String(body?.category || "INFO").trim().toUpperCase();
    const category: "INFO" | "DEADLINE" | "PENTING" =
      rawCat === "DEADLINE" || rawCat === "PENTING" ? rawCat : "INFO";

    if (!title || !message) {
      return NextResponse.json({ ok: false, error: "Judul dan isi pengumuman wajib diisi." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ ok: false, error: "Konfigurasi Supabase belum tersedia." }, { status: 500 });
    }

    const asst = getAssistantByCode(sessionCode);
    const now = new Date();
    const timeLabel = `${now.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    })}, ${now.getHours().toString().padStart(2, "0")}.${now.getMinutes().toString().padStart(2, "0")} WIB`;

    const newItem: AnnouncementItem = {
      id: `ann-${Date.now()}`,
      title,
      message,
      category,
      authorCode: sessionCode,
      authorRole: asst?.position || "Admin Lab",
      timeLabel,
    };

    const { error } = await supabase.from("announcements").insert({
      id: newItem.id,
      title: newItem.title,
      message: newItem.message,
      category: newItem.category,
      author_code: newItem.authorCode,
      author_role: newItem.authorRole,
      time_label: newItem.timeLabel,
    });

    if (isMissingAnnouncementsTable(error)) {
      const existing = await readFallbackList(supabase);
      const nextList = [newItem, ...existing];
      const fbErr = await writeFallbackList(supabase, nextList, sessionCode);
      if (fbErr) {
        return NextResponse.json({ ok: false, error: fbErr.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true, items: nextList });
    }

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, item: newItem });
  } catch {
    return NextResponse.json({ ok: false, error: "Gagal menyimpan pengumuman." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const sessionCode = req.cookies.get("mock_session")?.value?.trim().toUpperCase() || "";
    if (!canBroadcast(sessionCode)) {
      return NextResponse.json(
        { ok: false, error: "Hanya BPH, Koordinator, atau Komdis yang dapat menghapus pengumuman." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = String(searchParams.get("id") || "").trim();
    if (!id) {
      return NextResponse.json({ ok: false, error: "ID pengumuman tidak valid." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ ok: false, error: "Konfigurasi Supabase belum tersedia." }, { status: 500 });
    }

    const { error } = await supabase.from("announcements").delete().eq("id", id);

    if (isMissingAnnouncementsTable(error)) {
      const existing = await readFallbackList(supabase);
      const nextList = existing.filter((x) => x.id !== id);
      const fbErr = await writeFallbackList(supabase, nextList, sessionCode);
      if (fbErr) {
        return NextResponse.json({ ok: false, error: fbErr.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true, items: nextList });
    }

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Gagal menghapus pengumuman." }, { status: 500 });
  }
}
