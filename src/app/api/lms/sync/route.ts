import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SI50_CLASSES } from "@/lib/si-classes";
import { MOODLE_STUDENTS_BY_CLASS, LMS_ALPRO_METADATA } from "@/data/moodle-alpro-students";

const EXPIRED_LEGACY_TOKENS = new Set(["fc6d5658f31cb68d90907134703b5694"]);
const ACTIVE_FALLBACK_TOKEN = "6c38aa62b4d58e4fee194f849e1d7562";
const envMoodleToken = (process.env.MOODLE_MOBILE_TOKEN || "").trim();
const DEFAULT_MOODLE_TOKEN =
  envMoodleToken && !EXPIRED_LEGACY_TOKENS.has(envMoodleToken)
    ? envMoodleToken
    : ACTIVE_FALLBACK_TOKEN;
const MOODLE_BASE_URL = process.env.MOODLE_LMS_URL || "https://lms.telkomuniversity.ac.id";
const COURSE_ID = parseInt(process.env.MOODLE_ALPRO_COURSE_ID || "9963", 10);

function resolveActiveToken(candidate?: string | null): string {
  const clean = String(candidate || "").trim();
  if (!clean || EXPIRED_LEGACY_TOKENS.has(clean)) {
    return DEFAULT_MOODLE_TOKEN;
  }
  return clean;
}

interface MoodleGradeItem {
  itemname?: string;
  itemtype?: string;
  graderaw?: number | null;
  gradeformatted?: string;
  grademax?: number;
}

function normalizeScore(raw: number, grademax?: number): number {
  let val = raw;
  if (typeof grademax === "number" && Number.isFinite(grademax) && grademax > 0 && grademax !== 100) {
    val = (raw / grademax) * 100;
  }
  return Math.round(val * 100) / 100;
}

function parseModul1GradeItems(gradeItems: MoodleGradeItem[]) {
  const result: {
    warmingUp: number | null;
    preTest: number | null;
    practice: number | null;
    jurnal: number | null;
    postTest: number | null;
  } = {
    warmingUp: null,
    preTest: null,
    practice: null,
    jurnal: null,
    postTest: null,
  };

  if (!gradeItems || !Array.isArray(gradeItems)) return result;

  for (const item of gradeItems) {
    if (!item.itemname || item.graderaw === null || item.graderaw === undefined) continue;
    if (item.itemtype === "course" || item.itemtype === "category") continue;
    const name = item.itemname.trim();
    if (/dummy|draft/i.test(name)) continue;
    // Jangan campur item Modul 2 / Modul 3 / Micro Tutoring / Remedial ke Modul 1
    if (
      /\[\s*m2\s*\]|\bmodul\s*2\b|\[\s*m3\s*\]|\bmodul\s*3\b|\bmt\s*[12]?\s*[-_.:]?\s*[ab]\b|micro\s*tutoring|mid\s*[-_]?\s*test|remed/i.test(
        name
      )
    ) {
      continue;
    }

    const val = normalizeScore(Number(item.graderaw), item.grademax);
    if (!Number.isFinite(val)) continue;

    if (/warming\s*[-_]?\s*up/i.test(name)) {
      if (result.warmingUp === null || val > result.warmingUp) result.warmingUp = val;
    } else if (/pre\s*[-_]?\s*test/i.test(name)) {
      if (result.preTest === null || val > result.preTest) result.preTest = val;
    } else if (/practice/i.test(name)) {
      if (result.practice === null || val > result.practice) result.practice = val;
    } else if (/journal|jurnal/i.test(name)) {
      if (result.jurnal === null || val > result.jurnal) result.jurnal = val;
    } else if (/post\s*[-_]?\s*test/i.test(name)) {
      if (result.postTest === null || val > result.postTest) result.postTest = val;
    }
  }

  return result;
}

export function classifyModul2ItemName(rawName: string): "remedial" | "mtA" | "mtB" | null {
  const name = rawName.trim();
  if (!name) return null;
  if (/dummy|draft/i.test(name)) return null;
  // Jangan pernah mengambil item Modul 1 atau Modul 3 (Week 15 / Micro Tutoring 2 / MT2 / Try Out UAS)
  if (
    /\[\s*m1\s*\]|\bmodul\s*1\b|\[\s*m3\s*\]|\bmodul\s*3\b|\[\s*week\s*15\s*\]|micro\s*tutoring\s*2(?:[-_.:]|\b)|\bmt\s*2(?:[-_.:]|\b)|try\s*out\s*uas/i.test(
      name
    )
  ) {
    return null;
  }

  // Cek Remedial terlebih dahulu agar item seperti "Remedial MT1-A/B" masuk ke kolom Remedial (tidak dikalkulasi ke Total)
  if (/remed(ial|i)?|susulan/i.test(name)) {
    return "remedial";
  }

  // Deteksi MT A Modul 2 (di CeLOE: "MT1-A · Micro Tutoring: Loop & Fondasi", "[WEEK 14] MICRO TUTORING 1.A", atau "MT A")
  if (
    /\bmt\s*1?\s*[-_.:]?\s*a\b/i.test(name) ||
    /micro\s*tutoring\s*1\s*[-_.:]?\s*a\b/i.test(name) ||
    /(?:mid\s*[-_]?\s*test|\[\s*mt\s*\]|\[\s*m2\s*\]|\bmodul\s*2\b)[\s\-_:(\[]*(?:mt\s*1?\s*)?(?:bagian\s*|part\s*|tipe\s*|kode\s*|soal\s*|sesi\s*)?a(?:\b|[\s\-_:)\]])/i.test(
      name
    )
  ) {
    return "mtA";
  }

  // Deteksi MT B Modul 2 (di CeLOE: "MT1-B · Micro Tutoring: Nested Loop & String", "[WEEK 14] MICRO TUTORING 1.B", atau "MT B")
  if (
    /\bmt\s*1?\s*[-_.:]?\s*b\b/i.test(name) ||
    /micro\s*tutoring\s*1\s*[-_.:]?\s*b\b/i.test(name) ||
    /(?:mid\s*[-_]?\s*test|\[\s*mt\s*\]|\[\s*m2\s*\]|\bmodul\s*2\b)[\s\-_:(\[]*(?:mt\s*1?\s*)?(?:bagian\s*|part\s*|tipe\s*|kode\s*|soal\s*|sesi\s*)?b(?:\b|[\s\-_:)\]])/i.test(
      name
    )
  ) {
    return "mtB";
  }

  return null;
}

export function classifyModul3ItemName(rawName: string): "mt2A" | "mt2B" | "tryOut" | null {
  const name = rawName.trim();
  if (!name) return null;
  if (/dummy|draft/i.test(name)) return null;
  if (/\[\s*m1\s*\]|\bmodul\s*1\b|\[\s*m2\s*\]|\bmodul\s*2\b|\bmt\s*1(?:[-_.:]|\b)|micro\s*tutoring\s*1(?:[-_.:]|\b)/i.test(name)) {
    return null;
  }
  if (/try\s*out\s*uas/i.test(name)) return "tryOut";
  if (/\bmt\s*2\s*[-_.:]?\s*a\b/i.test(name) || /micro\s*tutoring\s*2\s*[-_.:]?\s*a\b/i.test(name)) return "mt2A";
  if (/\bmt\s*2\s*[-_.:]?\s*b\b/i.test(name) || /micro\s*tutoring\s*2\s*[-_.:]?\s*b\b/i.test(name)) return "mt2B";
  return null;
}

function parseModul2GradeItems(
  gradeItems: MoodleGradeItem[],
  detectedItemsSet?: Set<string>
) {
  const result: {
    mtA: number | null;
    mtB: number | null;
    remedial: number | null;
  } = {
    mtA: null,
    mtB: null,
    remedial: null,
  };

  if (!gradeItems || !Array.isArray(gradeItems)) return result;

  for (const item of gradeItems) {
    if (!item.itemname) continue;
    if (item.itemtype === "course" || item.itemtype === "category") continue;
    const name = item.itemname.trim();
    const kind = classifyModul2ItemName(name);
    if (kind && detectedItemsSet) {
      detectedItemsSet.add(`${kind.toUpperCase()}: ${name}`);
    }
    if (!kind || item.graderaw === null || item.graderaw === undefined) continue;

    const val = normalizeScore(Number(item.graderaw), item.grademax);
    if (!Number.isFinite(val)) continue;

    if (kind === "mtA") {
      if (result.mtA === null || val > result.mtA) result.mtA = val;
    } else if (kind === "mtB") {
      if (result.mtB === null || val > result.mtB) result.mtB = val;
    } else if (kind === "remedial") {
      if (result.remedial === null || val > result.remedial) result.remedial = val;
    }
  }

  return result;
}

function extractMoodleNim(eu: any): string {
  const idnum = String(eu?.idnumber || "").trim();
  if (idnum) return idnum;
  const cfVal = eu?.customfields?.find(
    (cf: any) => cf?.shortname === "userid" || cf?.shortname === "nim"
  )?.value;
  return String(cfVal || "").trim();
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const token = resolveActiveToken(body.token);
    const classCode: string | undefined = body.classCode;
    const modul: 1 | 2 | 3 =
      Number(body.modul) === 2 ? 2 : Number(body.modul) === 3 ? 3 : 1;

    // 1. Verify token with site info
    const siteInfoUrl = `${MOODLE_BASE_URL}/webservice/rest/server.php?wstoken=${encodeURIComponent(
      token
    )}&wsfunction=core_webservice_get_site_info&moodlewsrestformat=json`;
    const siteRes = await fetch(siteInfoUrl, {
      headers: { "User-Agent": "MoodleMobile" },
      cache: "no-store",
    });

    if (!siteRes.ok) {
      return NextResponse.json(
        { success: false, error: "Gagal terhubung ke server LMS Moodle Telkom University." },
        { status: 502 }
      );
    }

    const siteData = await siteRes.json();
    if (siteData.errorcode || siteData.exception) {
      return NextResponse.json(
        {
          success: false,
          error: `Token LMS tidak valid / sudah kedaluwarsa (${siteData.errorcode || "invalidtoken"}). Silakan perbarui Token LMS dari CeLOE.`,
        },
        { status: 401 }
      );
    }

    // 2. Fetch enrolled users for Course 9963
    const enrolledUrl = `${MOODLE_BASE_URL}/webservice/rest/server.php?wstoken=${encodeURIComponent(
      token
    )}&wsfunction=core_enrol_get_enrolled_users&courseid=${COURSE_ID}&moodlewsrestformat=json`;
    const enrolledRes = await fetch(enrolledUrl, {
      headers: { "User-Agent": "MoodleMobile" },
      cache: "no-store",
    });

    const enrolledByNim = new Map<string, any>();
    const enrolledByName = new Map<string, any>();
    if (enrolledRes.ok) {
      const data = await enrolledRes.json();
      if (Array.isArray(data)) {
        for (const u of data) {
          const isStudent =
            !u.roles ||
            u.roles.length === 0 ||
            u.roles.some((r: any) => r.shortname === "student");
          if (!isStudent) continue;
          const nim = extractMoodleNim(u);
          if (nim) enrolledByNim.set(nim, u);
          if (u.fullname) {
            const normName = String(u.fullname).trim().toUpperCase();
            if (!enrolledByName.has(normName)) {
              enrolledByName.set(normName, u);
            }
          }
        }
      }
    }

    const targetClasses = classCode ? [classCode] : SI50_CLASSES.map((c) => c.code);
    const updatedGradesByClass: Record<string, any[]> = {};
    const detectedItemsSet = new Set<string>();
    const dbUpsertRows: any[] = [];

    // Untuk Modul 2: Petakan quizId MT1-A & MT1-B per kelas untuk menarik Attempt ke-2+ (Remedial/Pengulangan H+7)
    // Karena di CeLOE kuis MT1-A & MT1-B memakai Grading Method = First Attempt, nilai percobaan ke-2+ hanya muncul di mod_quiz_get_user_attempts
    const classModul2Quizzes: Record<
      string,
      Array<{ id: number; max: number; kind: "mtA" | "mtB" }>
    > = {};
    if (modul === 2) {
      try {
        const [contentsRes, quizzesRes] = await Promise.all([
          fetch(
            `${MOODLE_BASE_URL}/webservice/rest/server.php?wstoken=${encodeURIComponent(
              token
            )}&wsfunction=core_course_get_contents&courseid=${COURSE_ID}&moodlewsrestformat=json`,
            { headers: { "User-Agent": "MoodleMobile" }, cache: "no-store" }
          ),
          fetch(
            `${MOODLE_BASE_URL}/webservice/rest/server.php?wstoken=${encodeURIComponent(
              token
            )}&wsfunction=mod_quiz_get_quizzes_by_courses&courseids[0]=${COURSE_ID}&moodlewsrestformat=json`,
            { headers: { "User-Agent": "MoodleMobile" }, cache: "no-store" }
          ),
        ]);
        if (contentsRes.ok && quizzesRes.ok) {
          const [sections, quizzesData] = await Promise.all([
            contentsRes.json(),
            quizzesRes.json(),
          ]);
          const cmToQuiz = new Map<number, any>();
          for (const q of quizzesData?.quizzes || []) {
            cmToQuiz.set(Number(q.coursemodule), q);
          }
          if (Array.isArray(sections)) {
            for (const sec of sections) {
              const secMatch = String(sec?.name || "").match(/SI-50-(\d+|INT)/i);
              if (!secMatch) continue;
              const mappedCls = `SI50${secMatch[1].toUpperCase()}`;
              classModul2Quizzes[mappedCls] = [];
              for (const mod of sec?.modules || []) {
                if (mod?.modname !== "quiz") continue;
                const kind = classifyModul2ItemName(String(mod?.name || ""));
                if (kind !== "mtA" && kind !== "mtB") continue;
                const qInfo = cmToQuiz.get(Number(mod.id));
                if (qInfo) {
                  classModul2Quizzes[mappedCls].push({
                    id: Number(qInfo.id),
                    max: Number(qInfo.sumgrades || qInfo.grade || 100),
                    kind,
                  });
                }
              }
            }
          }
        }
      } catch {
        // Non-fatal fallback
      }
    }

    // Ambil nilai existing di Supabase (khususnya Remedial manual atau Absensi) agar tidak tertimpa kosong saat sinkronisasi LMS
    const existingGradeMap = new Map<string, any>();
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const supabaseClient =
      supabaseUrl && supabaseKey
        ? createClient(supabaseUrl, supabaseKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          })
        : null;

    if (supabaseClient) {
      try {
        const { data: existingRows } = await supabaseClient
          .from("student_grades")
          .select("class_code,nim,practice,absensi")
          .eq("modul", modul)
          .in("class_code", targetClasses);
        if (Array.isArray(existingRows)) {
          for (const er of existingRows) {
            existingGradeMap.set(`${er.class_code}:${String(er.nim).trim()}`, er);
          }
        }
      } catch {
        // Non-fatal
      }
    }

    for (const clsCode of targetClasses) {
      const existingRoster = MOODLE_STUDENTS_BY_CLASS[clsCode] || [];
      const classStudents = existingRoster.map((s) => {
        const cleanNim = String(s.nim || "").trim();
        const byNim = cleanNim ? enrolledByNim.get(cleanNim) : undefined;
        const byName = !byNim
          ? enrolledByName.get(String(s.name || "").trim().toUpperCase())
          : undefined;
        const matched = byNim || byName;

        return {
          ...s,
          moodleUserId: matched?.id || null,
          isEnrolledInMoodle: Boolean(matched),
        };
      });

      const updatedList: any[] = [];
      const batchSize = 10;

      for (let i = 0; i < classStudents.length; i += batchSize) {
        const chunk = classStudents.slice(i, i + batchSize);
        const chunkResults = await Promise.all(
          chunk.map(async (student: any) => {
            if (!student.moodleUserId) {
              if (modul === 2) {
                return {
                  nim: student.nim,
                  name: student.name,
                  warmingUp: "", // MT A
                  preTest: "",   // MT B
                  practice: "",  // Remedial
                  jurnal: "",
                  postTest: "",
                  enrollLms: student.enrollLms || "BELUM",
                  absensi: student.absensi || "",
                  assistantCode: student.assistantCode,
                  group: student.group,
                };
              }
              return {
                nim: student.nim,
                name: student.name,
                warmingUp: student.warmingUp?.toString() || "",
                preTest: student.preTest?.toString() || "",
                practice: student.practice?.toString() || "",
                jurnal: student.jurnal?.toString() || "",
                postTest: student.postTest?.toString() || "",
                enrollLms: student.enrollLms || "",
                absensi: student.absensi || "",
                assistantCode: student.assistantCode,
                group: student.group,
              };
            }

            try {
              const gradeUrl = `${MOODLE_BASE_URL}/webservice/rest/server.php?wstoken=${encodeURIComponent(
                token
              )}&wsfunction=gradereport_user_get_grade_items&courseid=${COURSE_ID}&userid=${
                student.moodleUserId
              }&moodlewsrestformat=json`;
              const gRes = await fetch(gradeUrl, {
                headers: { "User-Agent": "MoodleMobile" },
                cache: "no-store",
              });

              if (gRes.ok) {
                const gData = await gRes.json();
                const ug = gData?.usergrades?.[0];
                if (ug) {
                  // Cross-check NIM dari response Moodle agar tidak pernah tertukar antar praktikan
                  const returnedNim = String(ug.useridnumber || "").trim();
                  const expectedNim = String(student.nim || "").trim();
                  if (returnedNim && expectedNim && returnedNim !== expectedNim) {
                    // Tolak jika NIM di Moodle tidak sama persis dengan NIM praktikan
                    throw new Error(`NIM mismatch: expected ${expectedNim}, got ${returnedNim}`);
                  }

                  if (modul === 2) {
                    const parsedM2 = parseModul2GradeItems(ug.gradeitems, detectedItemsSet);

                    // Jika belum ada item terpisah bertuliskan "Remedial", cek Attempt ke-2+ (Pengulangan/Remedial H+7)
                    // pada kuis MT1-A dan MT1-B milik kelas praktikan (karena Gradebook CeLOE diset First Attempt)
                    let attemptRemedialScore: number | null = parsedM2.remedial;
                    if (attemptRemedialScore === null) {
                      const clsQuizzes = classModul2Quizzes[clsCode] || [];
                      if (clsQuizzes.length > 0) {
                        let remA: number | null = null;
                        let remB: number | null = null;
                        await Promise.all(
                          clsQuizzes.map(async (q) => {
                            try {
                              const attUrl = `${MOODLE_BASE_URL}/webservice/rest/server.php?wstoken=${encodeURIComponent(
                                token
                              )}&wsfunction=mod_quiz_get_user_attempts&quizid=${q.id}&userid=${
                                student.moodleUserId
                              }&status=all&moodlewsrestformat=json`;
                              const attRes = await fetch(attUrl, {
                                headers: { "User-Agent": "MoodleMobile" },
                                cache: "no-store",
                              });
                              if (!attRes.ok) return;
                              const attData = await attRes.json();
                              const retryAttempts = (attData?.attempts || []).filter(
                                (a: any) =>
                                  Number(a?.attempt) >= 2 &&
                                  a?.state === "finished" &&
                                  a?.sumgrades !== null &&
                                  a?.sumgrades !== undefined
                              );
                              for (const ra of retryAttempts) {
                                const norm = normalizeScore(Number(ra.sumgrades), q.max);
                                if (!Number.isFinite(norm)) continue;
                                if (q.kind === "mtA") {
                                  if (remA === null || norm > remA) remA = norm;
                                } else {
                                  if (remB === null || norm > remB) remB = norm;
                                }
                              }
                            } catch {
                              // Ignore individual attempt fetch errors
                            }
                          })
                        );
                        if (remA !== null && remB !== null) {
                          attemptRemedialScore =
                            Math.round(((remA + remB) / 2 + Number.EPSILON) * 100) / 100;
                        } else if (remA !== null) {
                          attemptRemedialScore = remA;
                        } else if (remB !== null) {
                          attemptRemedialScore = remB;
                        }
                      }
                    }

                    const prevSaved = existingGradeMap.get(`${clsCode}:${expectedNim}`);
                    const remedialVal =
                      attemptRemedialScore !== null
                        ? attemptRemedialScore.toString()
                        : prevSaved?.practice
                        ? String(prevSaved.practice)
                        : "";
                    const absensiVal = prevSaved?.absensi
                      ? String(prevSaved.absensi)
                      : student.absensi || "";
                    const rowObj = {
                      nim: student.nim,
                      name: student.name,
                      // Mapping Modul 2: warmingUp = MT A (50%), preTest = MT B (50%), practice = Remedial (Tidak dikalkulasi ke Total)
                      warmingUp: parsedM2.mtA !== null ? parsedM2.mtA.toString() : "",
                      preTest: parsedM2.mtB !== null ? parsedM2.mtB.toString() : "",
                      practice: remedialVal,
                      jurnal: "",
                      postTest: "",
                      enrollLms: "SUDAH" as const,
                      absensi: absensiVal,
                      assistantCode: student.assistantCode,
                      group: student.group,
                    };
                    dbUpsertRows.push({
                      modul: 2,
                      class_code: clsCode,
                      nim: rowObj.nim,
                      name: rowObj.name,
                      assistant_code: rowObj.assistantCode || "",
                      group_code: rowObj.group || "",
                      enroll_lms: "SUDAH",
                      warming_up: rowObj.warmingUp,
                      pre_test: rowObj.preTest,
                      practice: rowObj.practice,
                      jurnal: "",
                      post_test: "",
                      updated_by: "LMS_SYNC_M2",
                      updated_at: new Date().toISOString(),
                    });
                    return rowObj;
                  }

                  const parsedM1 = parseModul1GradeItems(ug.gradeitems);
                  const rowObj = {
                    nim: student.nim,
                    name: student.name,
                    warmingUp:
                      parsedM1.warmingUp !== null
                        ? parsedM1.warmingUp.toString()
                        : student.warmingUp?.toString() || "",
                    preTest:
                      parsedM1.preTest !== null
                        ? parsedM1.preTest.toString()
                        : student.preTest?.toString() || "",
                    practice:
                      parsedM1.practice !== null
                        ? parsedM1.practice.toString()
                        : student.practice?.toString() || "",
                    jurnal:
                      parsedM1.jurnal !== null
                        ? parsedM1.jurnal.toString()
                        : student.jurnal?.toString() || "",
                    postTest:
                      parsedM1.postTest !== null
                        ? parsedM1.postTest.toString()
                        : student.postTest?.toString() || "",
                    enrollLms: "SUDAH" as const,
                    absensi: student.absensi || "",
                    assistantCode: student.assistantCode,
                    group: student.group,
                  };
                  if (modul === 1) {
                    dbUpsertRows.push({
                      modul: 1,
                      class_code: clsCode,
                      nim: rowObj.nim,
                      name: rowObj.name,
                      assistant_code: rowObj.assistantCode || "",
                      group_code: rowObj.group || "",
                      enroll_lms: "SUDAH",
                      warming_up: rowObj.warmingUp,
                      pre_test: rowObj.preTest,
                      practice: rowObj.practice,
                      jurnal: rowObj.jurnal,
                      post_test: rowObj.postTest,
                      updated_by: "LMS_SYNC_M1",
                      updated_at: new Date().toISOString(),
                    });
                  }
                  return rowObj;
                }
              }
            } catch {
              // Jangan pernah mengisi angka palsu saat gagal tarik; biarkan kosong untuk Modul 2
            }

            if (modul === 2) {
              return {
                nim: student.nim,
                name: student.name,
                warmingUp: "",
                preTest: "",
                practice: "",
                jurnal: "",
                postTest: "",
                enrollLms: student.isEnrolledInMoodle ? "SUDAH" : student.enrollLms || "",
                absensi: student.absensi || "",
                assistantCode: student.assistantCode,
                group: student.group,
              };
            }

            return {
              nim: student.nim,
              name: student.name,
              warmingUp: student.warmingUp?.toString() || "",
              preTest: student.preTest?.toString() || "",
              practice: student.practice?.toString() || "",
              jurnal: student.jurnal?.toString() || "",
              postTest: student.postTest?.toString() || "",
              enrollLms: student.enrollLms || "",
              absensi: student.absensi || "",
              assistantCode: student.assistantCode,
              group: student.group,
            };
          })
        );
        updatedList.push(...chunkResults);
      }

      updatedGradesByClass[clsCode] = updatedList;
    }

    // Simpan otomatis hasil tarik LMS ke Supabase agar semua akun asisten tersinkron
    if (supabaseClient && dbUpsertRows.length > 0) {
      try {
        for (let i = 0; i < dbUpsertRows.length; i += 100) {
          const slice = dbUpsertRows.slice(i, i + 100);
          await supabaseClient
            .from("student_grades")
            .upsert(slice, { onConflict: "modul,class_code,nim" });
        }
      } catch {
        // Non-fatal: response tetap dikembalikan ke client
      }
    }

    return NextResponse.json({
      success: true,
      modul,
      user: siteData.fullname || siteData.username,
      institution: LMS_ALPRO_METADATA.institution,
      courseId: COURSE_ID,
      timestamp: new Date().toISOString(),
      detectedItems: Array.from(detectedItemsSet),
      updatedGrades: updatedGradesByClass,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Terjadi kesalahan internal saat sinkronisasi LMS." },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const token = resolveActiveToken(searchParams.get("token"));

  try {
    const siteInfoUrl = `${MOODLE_BASE_URL}/webservice/rest/server.php?wstoken=${encodeURIComponent(
      token
    )}&wsfunction=core_webservice_get_site_info&moodlewsrestformat=json`;
    const siteRes = await fetch(siteInfoUrl, {
      headers: { "User-Agent": "MoodleMobile" },
      cache: "no-store",
    });

    const siteData = await siteRes.json();
    if (siteData.errorcode || siteData.exception) {
      return NextResponse.json({
        valid: false,
        error: siteData.message || siteData.errorcode,
      });
    }

    return NextResponse.json({
      valid: true,
      user: {
        fullname: siteData.fullname,
        username: siteData.username,
        userid: siteData.userid,
        sitename: siteData.sitename,
      },
      courseId: COURSE_ID,
    });
  } catch (err: any) {
    return NextResponse.json({ valid: false, error: err.message }, { status: 500 });
  }
}
