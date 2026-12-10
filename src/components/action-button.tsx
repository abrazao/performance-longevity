"use client";
import { useState, useTransition } from "react";

type Result = { ok: boolean; error?: string; violations?: string[]; message?: string };
type R = Result | void;

/** Botão que chama uma Server Action e mostra erro/violação de forma acessível. */
export function ActionButton({ action, label, pendingLabel, className = "btn-primary", confirm }: { action: () => Promise<R>; label: string; pendingLabel?: string; className?: string; confirm?: string }) {
  const [pending, start] = useTransition();
  const [res, setRes] = useState<Result | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        className={className}
        disabled={pending}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          start(async () => setRes((await action()) ?? null));
        }}
      >
        {pending ? pendingLabel ?? "Aguarde…" : label}
      </button>
      {pending && pendingLabel && <p aria-live="polite" className="text-sm text-muted">Com modelo local, a geração pode levar alguns minutos.</p>}
      {res && !res.ok && (
        <div role="alert" className="text-sm text-danger">
          <p>{res.error}</p>
          {res.violations?.length ? <ul className="mt-1 list-disc pl-5">{res.violations.slice(0, 8).map((v) => <li key={v}>{v}</li>)}</ul> : null}
        </div>
      )}
      {res?.message && <p role="status" className="whitespace-pre-line text-sm">{res.message}</p>}
    </div>
  );
}
