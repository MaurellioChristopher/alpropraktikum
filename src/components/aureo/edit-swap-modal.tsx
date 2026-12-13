"use client";

import React, { useState, useEffect } from "react";
import { X, CheckCircle2, Pencil } from "lucide-react";
import { ALPRO_ASSISTANTS, getAssistantByCode } from "@/data/assistants-roster";
import { ALPRO_15_SHIFTS } from "@/data/alpro-schedule-plotting";

export interface EditableSwapItem {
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

interface EditSwapModalProps {
  swap: EditableSwapItem | null;
  onClose: () => void;
  onSave: (updated: EditableSwapItem) => void;
}

export function EditSwapModal({ swap, onClose, onSave }: EditSwapModalProps) {
  const [swapType, setSwapType] = useState<"SWAP" | "HIBAH">("SWAP");
  const [modul, setModul] = useState<1 | 2 | 3>(1);
  const [status, setStatus] = useState<"APPROVED" | "PENDING" | "REJECTED">("PENDING");
  const [requesterCode, setRequesterCode] = useState("");
  const [shiftSource, setShiftSource] = useState<number>(1);
  const [shiftTarget, setShiftTarget] = useState<number>(2);
  const [replacementCode, setReplacementCode] = useState("");
  const [hibahCategory, setHibahCategory] = useState("Sakit (Surat Keterangan Dokter)");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!swap) return;
    setSwapType(swap.swapType === "HIBAH" ? "HIBAH" : "SWAP");
    setModul(swap.modul === 2 || swap.modul === 3 ? swap.modul : 1);
    setStatus(swap.status);
    setRequesterCode(swap.requesterCode);
    setShiftSource(swap.shiftSource || 1);
    setShiftTarget(swap.shiftTarget || 1);
    setReplacementCode(swap.replacementCode);
    setHibahCategory(swap.hibahCategory || "Sakit (Surat Keterangan Dokter)");
    setNote(swap.note || "");
  }, [swap]);

  if (!swap) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const reqObj = getAssistantByCode(requesterCode);
    const repObj = getAssistantByCode(replacementCode);
    const isHibah = swapType === "HIBAH";

    onSave({
      ...swap,
      swapType,
      modul,
      status,
      requesterCode: reqObj ? reqObj.code : requesterCode,
      requesterName: reqObj ? reqObj.name : swap.requesterName,
      shiftSource: Number(shiftSource),
      shiftTarget: isHibah ? 0 : Number(shiftTarget),
      replacementCode: repObj ? repObj.code : replacementCode,
      replacementName: repObj ? repObj.name : swap.replacementName,
      hibahCategory: isHibah ? hibahCategory : undefined,
      note: note.trim(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="relative w-full max-w-2xl bg-white border border-slate-200 rounded-3xl p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
              <Pencil size={16} />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900">
                Edit Rincian Pertukaran / Hibah Shift
              </h3>
              <p className="text-[11px] font-mono text-slate-500">
                Khusus Admin &amp; Komdis • Perubahan langsung tersimpan ke Supabase
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-[10px] font-mono font-bold uppercase text-slate-500">
                Tipe Pengajuan
              </label>
              <select
                value={swapType}
                onChange={(e) => setSwapType(e.target.value as "SWAP" | "HIBAH")}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono font-semibold text-slate-900"
              >
                <option value="SWAP">TUKAR (2 Arah)</option>
                <option value="HIBAH">HIBAH (1 Arah)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-mono font-bold uppercase text-slate-500">
                Modul Praktikum
              </label>
              <select
                value={modul}
                onChange={(e) => setModul(Number(e.target.value) as 1 | 2 | 3)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono font-semibold text-slate-900"
              >
                <option value={1}>Modul 1</option>
                <option value={2}>Modul 2</option>
                <option value={3}>Modul 3</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-mono font-bold uppercase text-slate-500">
                Status Validasi
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as "APPROVED" | "PENDING" | "REJECTED")}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono font-semibold text-slate-900"
              >
                <option value="APPROVED">Disetujui (ACC)</option>
                <option value="PENDING">Menunggu (ON HOLD)</option>
                <option value="REJECTED">Ditolak (REJECT)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[10px] font-mono font-bold uppercase text-slate-500">
                Asprak yang Mengajukan / Pemberi Hibah
              </label>
              <select
                value={requesterCode}
                onChange={(e) => setRequesterCode(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono text-slate-900"
              >
                {ALPRO_ASSISTANTS.map((a) => (
                  <option key={`edit-req-${a.code}`} value={a.code}>
                    [{a.code}] {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-mono font-bold uppercase text-slate-500">
                Asprak Pengganti / Penerima Hibah
              </label>
              <select
                value={replacementCode}
                onChange={(e) => setReplacementCode(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono text-slate-900"
              >
                {ALPRO_ASSISTANTS.map((a) => (
                  <option key={`edit-rep-${a.code}`} value={a.code}>
                    [{a.code}] {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[10px] font-mono font-bold uppercase text-slate-500">
                Shift Asal (Ditinggalkan)
              </label>
              <select
                value={shiftSource}
                onChange={(e) => setShiftSource(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono text-slate-900"
              >
                {ALPRO_15_SHIFTS.map((s) => (
                  <option key={`edit-src-${s.shiftNumber}`} value={s.shiftNumber}>
                    SHIFT {s.shiftNumber} • {s.classCode} ({s.day}, {s.timeDisplay})
                  </option>
                ))}
              </select>
            </div>

            {swapType === "SWAP" ? (
              <div className="space-y-1">
                <label className="text-[10px] font-mono font-bold uppercase text-slate-500">
                  Shift Tujuan (Diambil)
                </label>
                <select
                  value={shiftTarget}
                  onChange={(e) => setShiftTarget(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono text-slate-900"
                >
                  {ALPRO_15_SHIFTS.map((s) => (
                    <option key={`edit-tgt-${s.shiftNumber}`} value={s.shiftNumber}>
                      SHIFT {s.shiftNumber} • {s.classCode} ({s.day}, {s.timeDisplay})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-1">
                <label className="text-[10px] font-mono font-bold uppercase text-slate-500">
                  Kategori Alasan Hibah
                </label>
                <select
                  value={hibahCategory}
                  onChange={(e) => setHibahCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono text-slate-900"
                >
                  <option value="Sakit (Surat Keterangan Dokter)">Sakit (Surat Keterangan Dokter)</option>
                  <option value="Ujian / Sidang Tugas Akhir">Ujian / Sidang Tugas Akhir</option>
                  <option value="Dispensasi Dinas / Surat Tugas Kampus">Dispensasi Dinas / Surat Tugas Kampus</option>
                  <option value="Keperluan Keluarga Mendesak / Duka Cita">Keperluan Keluarga Mendesak / Duka Cita</option>
                  <option value="Lainnya (Izin Khusus Koordinator)">Lainnya (Izin Khusus Koordinator)</option>
                </select>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-mono font-bold uppercase text-slate-500">
              Catatan / Alasan
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 font-mono"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-mono font-bold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-mono font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 size={14} />
              <span>Simpan Perubahan</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
