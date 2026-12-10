"use client";
import { useState, useTransition } from "react";
import { acknowledgeAndApprove, saveNutritionistValidation } from "@/features/nutrition/actions";

export function PrintButton() {
  return <button className="btn-ghost no-print" onClick={() => window.print()}>Exportar PDF para o nutricionista</button>;
}

export function ApproveForm({ planId }: { planId: string }) {
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form className="card no-print flex flex-col gap-3" action={(fd) => start(async () => { const r = await acknowledgeAndApprove(planId, fd); if (r && !r.ok) setErr(r.error ?? "Erro"); })}>
      <label className="flex gap-3">
        <input type="checkbox" name="ack" required className="mt-1 size-6 accent-[var(--primary)]" />
        <span>Entendo que este cardápio é uma proposta educacional, que não substitui nutricionista, e que devo levá-lo para validação profissional.</span>
      </label>
      {err && <p role="alert" className="text-danger">{err}</p>}
      <button className="btn-primary" disabled={pending}>Aprovar cardápio</button>
    </form>
  );
}

export function ValidationForm({ planId }: { planId: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form className="card no-print flex flex-col gap-3" action={(fd) => start(async () => { const r = await saveNutritionistValidation(planId, fd); setMsg(r.ok ? "Validação registrada." : r.error ?? "Erro"); })}>
      <h2 className="h2">Validado por nutricionista?</h2>
      <p className="text-sm text-muted">Depois da consulta, registre quem validou o plano.</p>
      <div><label className="label" htmlFor="vn">Nome</label><input id="vn" name="name" className="input" required /></div>
      <div><label className="label" htmlFor="vc">CRN (ex.: CRN-3 12345)</label><input id="vc" name="crn" className="input" required pattern="^[Cc][Rr][Nn]-?[0-9]{1,2}[ /-]*[0-9]{3,6}(/[A-Za-z]{1,2})?$" /></div>
      <div><label className="label" htmlFor="vd">Data</label><input id="vd" name="date" type="date" className="input" required /></div>
      <button className="btn-primary" disabled={pending}>Registrar validação</button>
      {msg && <p role="status">{msg}</p>}
    </form>
  );
}
