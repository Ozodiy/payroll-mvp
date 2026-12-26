"use client";
import { useActionState } from "react";
import { lockRun, saveDraft } from "./actions";

export default function RunButtons({ month, status, canRun }: { month: string; status: "none" | "draft" | "locked"; canRun: boolean }) {
  const [s1, save, saving] = useActionState(saveDraft.bind(null, month), undefined);
  const [s2, lock, locking] = useActionState(lockRun.bind(null, month), undefined);
  if (status === "locked") return <p className="callout-amber inline-block">🔒 Bu oy qulflangan va faqat o‘qish uchun.</p>;
  const msg = s1 ?? s2;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <form action={save}>
        <button disabled={saving || !canRun} className="btn btn-primary">
          {saving ? "Hisoblanmoqda…" : status === "draft" ? "Qayta hisoblash" : "Qoralama yaratish"}
        </button>
      </form>
      {status === "draft" && (
        <form action={lock} onSubmit={(e) => { if (!confirm("Oyni qulflaysizmi? Keyin o‘zgartirib bo‘lmaydi.")) e.preventDefault(); }}>
          <button disabled={locking} className="btn btn-secondary">{locking ? "Qulflanmoqda…" : "Oyni qulflash"}</button>
        </form>
      )}
      {msg?.error && <span className="callout-red">{msg.error}</span>}
      {msg?.ok && <span className="text-sm font-medium text-emerald-700">✓ {msg.ok}</span>}
    </div>
  );
}
