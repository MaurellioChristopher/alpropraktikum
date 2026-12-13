import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isComplianceAndIntegrity } from "@/data/assistants-roster";

const ALLOWED_STATUSES = new Set([
  "Menunggu Verifikasi Komdis",
  "Hadir Tepat Waktu",
  "Terlambat",
  "Shift Swap (Pengganti)",
  "Tidak Hadir",
]);

export async function POST(req: NextRequest) {
  try {
    const sessionCode = req.cookies.get("mock_session")?.value?.trim().toUpperCase() || "";
    if (!sessionCode || !isComplianceAndIntegrity(sessionCode)) {
      return NextResponse.json(
        { ok: false, error: "Hanya Divisi Compliance & Integrity (Komdis) yang berhak mengubah status kehadiran." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const id = String(body?.id || "").trim();
    const status = String(body?.status || "").trim();

    if (!id || !ALLOWED_STATUSES.has(status)) {
      return NextResponse.json({ ok: false, error: "Data ID atau status tidak valid." }, { status: 400 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json({ ok: false, error: "Konfigurasi Supabase belum tersedia." }, { status: 500 });
    }

    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { error } = await supabase
      .from("asprak_attendance")
      .update({ status })
      .eq("id", id);

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Gagal memproses pembaruan status." }, { status: 500 });
  }
}
