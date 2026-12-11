"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { registerMedicalClearance } from "@/features/clearance/actions";

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };

export function ClearanceForm({ userId, requiresMedical }: { userId: string; requiresMedical: boolean }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const today = new Date().toLocaleDateString("sv-SE"); // AAAA-MM-DD no fuso local

  async function submit(fd: FormData) {
    setMsg(null);
    const file = fd.get("document") as File | null;
    fd.delete("document");
    if (file && file.size > 0) {
      const ext = TYPES[file.type];
      if (!ext) return setMsg({ ok: false, text: "Envie PDF, JPG ou PNG." });
      if (file.size > MAX_BYTES) return setMsg({ ok: false, text: "O arquivo passa de 5 MB." });
      const path = `${userId}/${crypto.randomUUID()}.${ext}`;
      const { error } = await createClient().storage.from("medical-documents").upload(path, file, { contentType: file.type, upsert: false });
      if (error) return setMsg({ ok: false, text: "Não foi possível enviar o documento. Tente de novo ou registre sem ele." });
      fd.set("document_path", path);
    }
    const r = await registerMedicalClearance(fd);
    if (r.ok) {
      setMsg({ ok: true, text: "Liberação registrada. O plano de treino volta ao curso normal." });
      router.refresh();
    } else setMsg({ ok: false, text: r.error ?? "Erro." });
  }

  return (
    <form className="card flex flex-col gap-3" action={(fd) => start(() => submit(fd))}>
      <h2 className="h2">{requiresMedical ? "Registrar liberação médica" : "Registrar liberação profissional"}</h2>
      <div>
        <label className="label" htmlFor="pn">Nome do profissional</label>
        <input id="pn" name="professional_name" className="input" required minLength={3} maxLength={120} />
      </div>
      <div>
        <label className="label" htmlFor="pr">{requiresMedical ? "CRM (ex.: CRM-SP 123456)" : "Registro (ex.: CRM-SP 123456, CREF 012345-G/SP)"}</label>
        <input id="pr" name="professional_registry" className="input" required />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="eo">Data da avaliação</label>
          <input id="eo" name="evaluated_on" type="date" max={today} className="input" required />
        </div>
        <div>
          <label className="label" htmlFor="vu">Válida até (se o profissional indicou)</label>
          <input id="vu" name="valid_until" type="date" min={today} className="input" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="rs">Restrições indicadas pelo profissional (opcional)</label>
        <textarea id="rs" name="restrictions" className="input min-h-20" maxLength={600} placeholder="Ex.: evitar exercícios acima da cabeça; frequência cardíaca até 120 bpm" />
      </div>
      <div>
        <label className="label" htmlFor="doc">Documento da liberação (opcional, PDF/JPG/PNG até 5 MB)</label>
        <input id="doc" name="document" type="file" accept="application/pdf,image/jpeg,image/png" className="input" />
        <p className="mt-1 text-xs text-muted">Guardado em área privada, visível só para você.</p>
      </div>
      <label className="flex items-start gap-3">
        <input type="checkbox" name="acknowledged" required className="mt-1 size-5" />
        <span>Declaro que fui avaliado e liberado para exercício por este profissional. Entendo que o app não faz avaliação clínica e que um novo sinal de alerta suspende o treino de novo.</span>
      </label>
      <button className="btn-primary" disabled={pending}>{pending ? "Registrando…" : "Registrar liberação"}</button>
      {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "" : "text-danger"}>{msg.text}</p>}
    </form>
  );
}
