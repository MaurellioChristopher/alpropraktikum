"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Megaphone, Plus, Trash2, X, Send, AlertTriangle, Clock, Info } from "lucide-react";
import { subscribePracticumTables } from "@/lib/supabase/practicum-db";
import type { AnnouncementItem } from "@/app/api/announcements/route";

interface BroadcastBannerProps {
  canBroadcast: boolean;
}

export function BroadcastBanner({ canBroadcast }: BroadcastBannerProps) {
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [category, setCategory] = useState<"INFO" | "DEADLINE" | "PENTING">("INFO");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadAnnouncements = useCallback(async () => {
    try {
      const res = await fetch("/api/announcements", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && data?.ok && Array.isArray(data.items)) {
        setItems(data.items);
      }
    } catch {
      // Keep current list on transient network error
    } finally {
      setIsLoaded(true);
    }
  }, []);

  useEffect(() => {
    void loadAnnouncements();
    const unsubscribe = subscribePracticumTables(["announcements", "lab_documentation"], () => {
      void loadAnnouncements();
    });
    const onFocus = () => void loadAnnouncements();
    window.addEventListener("focus", onFocus);
    return () => {
      unsubscribe();
      window.removeEventListener("focus", onFocus);
    };
  }, [loadAnnouncements]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canBroadcast) return;
    if (!title.trim() || !message.trim()) {
      setErrorMsg("Judul dan isi pengumuman wajib diisi.");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), message: message.trim(), category }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setErrorMsg(data?.error || "Gagal mengirim pengumuman.");
        return;
      }
      setTitle("");
      setMessage("");
      setCategory("INFO");
      setIsComposerOpen(false);
      await loadAnnouncements();
    } catch {
      setErrorMsg("Gagal terhubung ke server.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!canBroadcast) return;
    setItems((prev) => prev.filter((x) => x.id !== id));
    try {
      await fetch(`/api/announcements?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      await loadAnnouncements();
    } catch {
      await loadAnnouncements();
    }
  };

  if (!isLoaded && !canBroadcast) return null;
  if (isLoaded && items.length === 0 && !canBroadcast) return null;

  return (
    <div className="bg-white rounded-2xl p-4 sm:p-5 border border-purple-200/80 shadow-xs space-y-3">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-purple-100 border border-purple-200 text-purple-700 flex items-center justify-center shrink-0">
            <Megaphone size={15} />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 uppercase tracking-wider">
              Papan Pengumuman Resmi
            </h3>
            <p className="text-[11px] font-mono text-slate-500">
              Broadcast BPH, Koordinator &amp; Komdis EDM Laboratory
            </p>
          </div>
        </div>

        {canBroadcast && (
          <button
            type="button"
            onClick={() => {
              setIsComposerOpen((v) => !v);
              setErrorMsg(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-mono font-bold transition-colors cursor-pointer shadow-2xs"
          >
            {isComposerOpen ? <X size={13} /> : <Plus size={13} />}
            <span>{isComposerOpen ? "Tutup" : "Buat Pengumuman"}</span>
          </button>
        )}
      </div>

      {/* Admin / BPH / Koor / Komdis Composer */}
      {canBroadcast && isComposerOpen && (
        <form
          onSubmit={handleSubmit}
          className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <label className="text-[10px] font-mono font-bold text-slate-600 uppercase">
                Judul Pengumuman
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Deadline Input Nilai Modul 2"
                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500/30"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-mono font-bold text-slate-600 uppercase">
                Kategori
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as "INFO" | "DEADLINE" | "PENTING")}
                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono font-semibold text-slate-800 cursor-pointer"
              >
                <option value="INFO">INFO</option>
                <option value="DEADLINE">DEADLINE</option>
                <option value="PENTING">PENTING</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-mono font-bold text-slate-600 uppercase">
              Isi Pengumuman
            </label>
            <textarea
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tulis pengumuman resmi yang akan tampil di beranda semua akun asisten..."
              className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500/30"
            />
          </div>

          {errorMsg && (
            <div className="text-[11px] font-medium text-rose-600">{errorMsg}</div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-mono font-bold transition-colors cursor-pointer"
            >
              <Send size={13} />
              <span>{isSubmitting ? "Mengirim..." : "Kirim Broadcast"}</span>
            </button>
          </div>
        </form>
      )}

      {/* Announcement List */}
      {items.length === 0 ? (
        <div className="p-3 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs font-mono text-slate-500">
          Belum ada pengumuman aktif. Klik &quot;Buat Pengumuman&quot; untuk mengirim info ke seluruh akun asisten.
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => {
            const isPenting = item.category === "PENTING";
            const isDeadline = item.category === "DEADLINE";
            const boxStyle = isPenting
              ? "bg-rose-50/70 border-rose-200"
              : isDeadline
                ? "bg-amber-50/70 border-amber-200"
                : "bg-purple-50/60 border-purple-200";
            const badgeStyle = isPenting
              ? "bg-rose-600 text-white"
              : isDeadline
                ? "bg-amber-500 text-slate-950"
                : "bg-purple-700 text-white";

            return (
              <div
                key={item.id}
                className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 ${boxStyle}`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold ${badgeStyle}`}
                    >
                      {isPenting ? (
                        <AlertTriangle size={10} />
                      ) : isDeadline ? (
                        <Clock size={10} />
                      ) : (
                        <Info size={10} />
                      )}
                      <span>{item.category}</span>
                    </span>
                    <span className="font-bold text-xs sm:text-sm text-slate-900">
                      {item.title}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                    {item.message}
                  </p>
                  <div className="text-[10px] font-mono text-slate-500 pt-0.5">
                    [{item.authorCode}] {item.authorRole} • {item.timeLabel}
                  </div>
                </div>

                {canBroadcast && (
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id)}
                    title="Hapus pengumuman"
                    className="p-1.5 rounded-lg bg-white/80 hover:bg-rose-100 text-slate-400 hover:text-rose-600 border border-slate-200 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
