"use client";
import { useTransition } from "react";
import { setConsent } from "@/features/consent/actions";

export function ConsentToggle({ purpose, label, granted }: { purpose: "health_data" | "ai_processing" | "photos"; label: string; granted: boolean }) {
  const [pending, start] = useTransition();
  return (
    <label className="flex min-h-11 items-center justify-between gap-3">
      <span>{label}</span>
      <input
        type="checkbox"
        role="switch"
        className="size-6 accent-[var(--primary)]"
        checked={granted}
        disabled={pending}
        onChange={(e) => {
          if (purpose === "health_data" && !e.target.checked && !window.confirm("Sem este consentimento o app deixa de funcionar. Para apagar seus dados, use Excluir conta. Revogar mesmo assim?")) return;
          start(() => setConsent(purpose, e.target.checked));
        }}
      />
    </label>
  );
}
