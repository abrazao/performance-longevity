"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { completeAnamnesis, registerProfessionalClearance, submitParq } from "@/features/anamnesis/actions";

export function ParqForm({ questions }: { questions: { id: string; text: string }[] }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="card flex flex-col gap-4"
      action={(fd) => start(async () => {
        const r = await submitParq(fd);
        setMsg(r.ok ? (r.clearance === "pending_medical" ? "Registrado: liberação médica pendente." : "Registrado: sem restrições na triagem.") : r.error ?? "Erro.");
      })}
    >
      {questions.map((q, i) => (
        <fieldset key={q.id}>
          <legend className="mb-2">{i + 1}. {q.text}</legend>
          <div className="flex gap-4">
            <label className="flex min-h-11 items-center gap-2"><input type="radio" name={q.id} value="sim" required className="size-5" /> Sim</label>
            <label className="flex min-h-11 items-center gap-2"><input type="radio" name={q.id} value="nao" className="size-5" /> Não</label>
          </div>
        </fieldset>
      ))}
      <button className="btn-primary" disabled={pending}>Registrar triagem</button>
      {msg && <p role="status">{msg}</p>}
    </form>
  );
}

export function ClearanceForm() {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form className="card flex flex-col gap-3" action={(fd) => start(async () => { const r = await registerProfessionalClearance(fd); setMsg(r.ok ? "Liberação registrada." : r.error ?? "Erro."); })}>
      <h3 className="font-semibold">Registrar liberação profissional</h3>
      <p className="text-sm text-muted">Depois da avaliação, informe quem liberou. O app guarda o registro para auditoria.</p>
      <div><label className="label" htmlFor="pn">Nome do profissional</label><input id="pn" name="professional_name" className="input" required /></div>
      <div><label className="label" htmlFor="pr">Registro (ex.: CRM-SP 123456, CREF 012345-G/SP)</label><input id="pr" name="professional_registry" className="input" required /></div>
      <div><label className="label" htmlFor="vu">Válido até (opcional)</label><input id="vu" name="valid_until" type="date" className="input" /></div>
      <button className="btn-primary" disabled={pending}>Registrar</button>
      {msg && <p role="status">{msg}</p>}
    </form>
  );
}

export function CompleteButton() {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="flex flex-col gap-2">
      <button className="btn-primary w-full" disabled={pending} onClick={() => start(async () => {
        const r = await completeAnamnesis();
        if (r.ok) router.push("/treino");
        else setMsg(`Faltam: ${r.missing?.join(", ")}`);
      })}>Concluir anamnese</button>
      {msg && <p role="alert" className="text-danger">{msg}</p>}
    </div>
  );
}
