"use client";
import { useActionState } from "react";
import { lockRun, saveDraft } from "./actions";

export default function RunButtons({ month, status, canRun }: { month: string; status: "none" | "draft" | "locked"; canRun: boolean }) {
  const [s1, save, saving] = useActionState(saveDraft.bind(null, month), undefined);
  const [s2, lock, locking] = useActionState(lockRun.bind(null, month), undefined);
  if (status === "locked") return <p className="text-sm text-slate-600">This run is locked and read-only.</p>;
  const msg = s1 ?? s2;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <form action={save}>
        <button disabled={saving || !canRun} className="rounded bg-slate-900 px-4 py-2 text-white disabled:opacity-50">
          {saving ? "Calculating…" : status === "draft" ? "Recalculate" : "Create draft"}
        </button>
      </form>
      {status === "draft" && (
        <form action={lock} onSubmit={(e) => { if (!confirm("Lock this run? It cannot be edited afterwards.")) e.preventDefault(); }}>
          <button disabled={locking} className="rounded border border-slate-900 px-4 py-2 disabled:opacity-50">{locking ? "Locking…" : "Lock run"}</button>
        </form>
      )}
      {msg?.error && <span className="text-sm text-red-600">{msg.error}</span>}
      {msg?.ok && <span className="text-sm text-green-700">{msg.ok}</span>}
    </div>
  );
}
