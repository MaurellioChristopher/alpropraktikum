-- ====================================================================
-- SKEMA DATABASE SUPABASE: EDM LABORATORY (ALGORITMA & PEMROGRAMAN)
-- Jalankan skrip SQL ini di Supabase SQL Editor:
-- https://supabase.com/dashboard/project/_/sql/new
-- ====================================================================

-- 1. TABEL ASISTEN PRAKTIKUM (Portal Internal Laboratorium)
CREATE TABLE IF NOT EXISTS public.assistants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,                       -- Kode Asisten (misal: GWAN, IZIN, LEVI)
  nim TEXT UNIQUE,                                 -- NIM Asisten (misal: 1202230015)
  name TEXT NOT NULL,                              -- Nama Lengkap Asisten
  role TEXT NOT NULL CHECK (role IN ('ASPRAK', 'KOMDIS', 'SEKBEN')), -- Hak Akses Role
  password TEXT NOT NULL DEFAULT 'asisten2026',    -- Password Sesi
  email TEXT,                                      -- Email institusi (@telkomuniversity.ac.id)
  is_active BOOLEAN DEFAULT true,                  -- Status Keaktifan Akun
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Index untuk mempercepat query pencarian login
CREATE INDEX IF NOT EXISTS idx_assistants_code ON public.assistants (code);
CREATE INDEX IF NOT EXISTS idx_assistants_nim ON public.assistants (nim);
CREATE INDEX IF NOT EXISTS idx_assistants_role ON public.assistants (role);

-- Aktifkan Row Level Security (RLS)
ALTER TABLE public.assistants ENABLE ROW LEVEL SECURITY;

-- Policy agar aplikasi Next.js (Anon Key) dapat memverifikasi asisten aktif
DROP POLICY IF EXISTS "Allow read active assistants" ON public.assistants;
CREATE POLICY "Allow read active assistants" 
ON public.assistants 
FOR SELECT 
USING (is_active = true);

-- Policy untuk update profil asisten (opsional)
DROP POLICY IF EXISTS "Allow update assistants" ON public.assistants;
CREATE POLICY "Allow update assistants" 
ON public.assistants 
FOR UPDATE 
USING (true);

-- Policy untuk insert asisten baru
DROP POLICY IF EXISTS "Allow insert assistants" ON public.assistants;
CREATE POLICY "Allow insert assistants" 
ON public.assistants 
FOR INSERT 
WITH CHECK (true);

-- ====================================================================
-- SEED DATA AWAL: CONTOH DAFTAR ASISTEN PRAKTIKUM
-- Anda bisa mengubah atau menambah data asisten sesuai tim Anda di bawah ini!
-- ====================================================================

-- Bersihkan data awal sebelumnya agar tidak bentrok dengan NIM yang sama
TRUNCATE TABLE public.assistants;

INSERT INTO public.assistants (code, nim, name, role, password, email)
VALUES 
  ('GWAN', '1202230001', 'Andi Pratama (Koor Komdis)', 'KOMDIS', 'asisten2026', 'andip@telkomuniversity.ac.id'),
  ('IZIN', '1202230002', 'M. Izin Alamsyah (Korprak)', 'ASPRAK', 'asisten2026', 'izina@telkomuniversity.ac.id'),
  ('KEYS', '1202230003', 'Keysha (Sekre)', 'SEKBEN', 'asisten2026', 'keyshap@telkomuniversity.ac.id')
ON CONFLICT (code) DO NOTHING;

-- ====================================================================
-- 2. TABEL PRESENSI ASISTEN PRAKTIKUM (asprak_attendance)
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.asprak_attendance (
  id TEXT PRIMARY KEY,
  assistant_code TEXT NOT NULL,
  assistant_name TEXT NOT NULL,
  assistant_role TEXT NOT NULL,
  division TEXT NOT NULL,
  shift_number INTEGER NOT NULL,
  class_name TEXT NOT NULL,
  shift_time TEXT NOT NULL,
  timestamp_label TEXT NOT NULL,
  photo_url TEXT NOT NULL,
  status TEXT NOT NULL,
  notes TEXT DEFAULT '',
  verified_by_system BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_asprak_attendance_code ON public.asprak_attendance (assistant_code);
CREATE INDEX IF NOT EXISTS idx_asprak_attendance_shift ON public.asprak_attendance (shift_number);

ALTER TABLE public.asprak_attendance ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all read asprak_attendance" ON public.asprak_attendance;
CREATE POLICY "Allow all read asprak_attendance" ON public.asprak_attendance FOR SELECT USING (true);
DROP POLICY IF EXISTS "Allow all insert asprak_attendance" ON public.asprak_attendance;
CREATE POLICY "Allow all insert asprak_attendance" ON public.asprak_attendance FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Allow all update asprak_attendance" ON public.asprak_attendance;
CREATE POLICY "Allow all update asprak_attendance" ON public.asprak_attendance FOR UPDATE USING (true);
DROP POLICY IF EXISTS "Allow all delete asprak_attendance" ON public.asprak_attendance;
CREATE POLICY "Allow all delete asprak_attendance" ON public.asprak_attendance FOR DELETE USING (true);

-- ====================================================================
-- 3. TABEL PENILAIAN & ABSENSI PRAKTIKAN MODUL 1-3 (student_grades)
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.student_grades (
  id BIGSERIAL PRIMARY KEY,
  modul INTEGER NOT NULL DEFAULT 1 CHECK (modul IN (1, 2, 3)),
  class_code TEXT NOT NULL,
  nim TEXT NOT NULL,
  name TEXT NOT NULL,
  assistant_code TEXT DEFAULT '',
  group_code TEXT DEFAULT '',
  enroll_lms TEXT DEFAULT '',
  absensi TEXT DEFAULT '',
  warming_up TEXT DEFAULT '',
  pre_test TEXT DEFAULT '',
  practice TEXT DEFAULT '',
  jurnal TEXT DEFAULT '',
  post_test TEXT DEFAULT '',
  abnormal_status TEXT DEFAULT '',
  updated_by TEXT DEFAULT '',
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  UNIQUE (modul, class_code, nim)
);

CREATE INDEX IF NOT EXISTS idx_student_grades_modul_class ON public.student_grades (modul, class_code);

ALTER TABLE public.student_grades ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all read student_grades" ON public.student_grades;
CREATE POLICY "Allow all read student_grades" ON public.student_grades FOR SELECT USING (true);
DROP POLICY IF EXISTS "Allow all insert student_grades" ON public.student_grades;
CREATE POLICY "Allow all insert student_grades" ON public.student_grades FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Allow all update student_grades" ON public.student_grades;
CREATE POLICY "Allow all update student_grades" ON public.student_grades FOR UPDATE USING (true);

-- ====================================================================
-- 4. TABEL DOKUMENTASI STANDARISASI RUANG LAB (lab_documentation)
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.lab_documentation (
  id BIGSERIAL PRIMARY KEY,
  shift_number INTEGER NOT NULL,
  phase TEXT NOT NULL CHECK (phase IN ('sebelum', 'sedang', 'sesudah')),
  notes TEXT DEFAULT '',
  photos JSONB DEFAULT '[]'::jsonb,
  updated_by TEXT DEFAULT '',
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  UNIQUE (shift_number, phase)
);

ALTER TABLE public.lab_documentation ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all read lab_documentation" ON public.lab_documentation;
CREATE POLICY "Allow all read lab_documentation" ON public.lab_documentation FOR SELECT USING (true);
DROP POLICY IF EXISTS "Allow all insert lab_documentation" ON public.lab_documentation;
CREATE POLICY "Allow all insert lab_documentation" ON public.lab_documentation FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Allow all update lab_documentation" ON public.lab_documentation;
CREATE POLICY "Allow all update lab_documentation" ON public.lab_documentation FOR UPDATE USING (true);

-- ====================================================================
-- 5. TABEL PERTUKARAN & HIBAH SHIFT ASPRAK (shift_swaps)
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.shift_swaps (
  id TEXT PRIMARY KEY,
  requester_name TEXT NOT NULL,
  requester_code TEXT NOT NULL,
  shift_source INTEGER NOT NULL,
  shift_target INTEGER,
  replacement_name TEXT NOT NULL,
  replacement_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('APPROVED', 'PENDING', 'REJECTED')),
  notes TEXT DEFAULT '',
  date_label TEXT DEFAULT '',
  swap_type TEXT DEFAULT 'SWAP' CHECK (swap_type IN ('SWAP', 'TUKAR', 'HIBAH')),
  hibah_category TEXT DEFAULT '',
  hibah_reason TEXT DEFAULT '',
  hibah_proof_url TEXT DEFAULT '',
  hibah_proof_name TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.shift_swaps ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all read shift_swaps" ON public.shift_swaps;
CREATE POLICY "Allow all read shift_swaps" ON public.shift_swaps FOR SELECT USING (true);
DROP POLICY IF EXISTS "Allow all insert shift_swaps" ON public.shift_swaps;
CREATE POLICY "Allow all insert shift_swaps" ON public.shift_swaps FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Allow all update shift_swaps" ON public.shift_swaps;
CREATE POLICY "Allow all update shift_swaps" ON public.shift_swaps FOR UPDATE USING (true);
DROP POLICY IF EXISTS "Allow all delete shift_swaps" ON public.shift_swaps;
CREATE POLICY "Allow all delete shift_swaps" ON public.shift_swaps FOR DELETE USING (true);

-- ====================================================================
-- 6. TABEL LAPORAN KECURANGAN & KOMDIS (cheating_reports)
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.cheating_reports (
  id TEXT PRIMARY KEY,
  student_nim TEXT NOT NULL,
  student_name TEXT NOT NULL,
  class_code TEXT NOT NULL,
  module_name TEXT DEFAULT 'Modul 1',
  violation_type TEXT NOT NULL,
  description TEXT DEFAULT '',
  sanction TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Investigasi Komdis',
  reporter TEXT NOT NULL,
  time_label TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.cheating_reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all read cheating_reports" ON public.cheating_reports;
CREATE POLICY "Allow all read cheating_reports" ON public.cheating_reports FOR SELECT USING (true);
DROP POLICY IF EXISTS "Allow all insert cheating_reports" ON public.cheating_reports;
CREATE POLICY "Allow all insert cheating_reports" ON public.cheating_reports FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Allow all update cheating_reports" ON public.cheating_reports;
CREATE POLICY "Allow all update cheating_reports" ON public.cheating_reports FOR UPDATE USING (true);
DROP POLICY IF EXISTS "Allow all delete cheating_reports" ON public.cheating_reports;
CREATE POLICY "Allow all delete cheating_reports" ON public.cheating_reports FOR DELETE USING (true);

-- 7. TABEL PAPAN PENGUMUMAN RESMI (announcements)
CREATE TABLE IF NOT EXISTS public.announcements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'INFO' CHECK (category IN ('INFO', 'DEADLINE', 'PENTING')),
  author_code TEXT NOT NULL,
  author_role TEXT DEFAULT '',
  time_label TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all read announcements" ON public.announcements;
CREATE POLICY "Allow all read announcements" ON public.announcements FOR SELECT USING (true);
DROP POLICY IF EXISTS "Allow all insert announcements" ON public.announcements;
CREATE POLICY "Allow all insert announcements" ON public.announcements FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Allow all update announcements" ON public.announcements;
CREATE POLICY "Allow all update announcements" ON public.announcements FOR UPDATE USING (true);
DROP POLICY IF EXISTS "Allow all delete announcements" ON public.announcements;
CREATE POLICY "Allow all delete announcements" ON public.announcements FOR DELETE USING (true);
