"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import type { Block, Field } from "@/features/anamnesis/blocks";
import { saveAnamnesisBlock } from "@/features/anamnesis/actions";

type Values = Record<string, unknown>;

export function AnamnesisForm({ blocks, initialAnswers, initialStatus }: { blocks: Block[]; initialAnswers: Record<string, Values>; initialStatus: Record<string, string> }) {
  const [current, setCurrent] = useState(blocks[0].id);
  const [answers, setAnswers] = useState(initialAnswers);
  const [status, setStatus] = useState(initialStatus);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const block = blocks.find((b) => b.id === current)!;
  const values = answers[current] ?? {};

  function update(fieldId: string, v: unknown) {
    const next = { ...values, [fieldId]: v };
    setAnswers((a) => ({ ...a, [current]: next }));
    setSaveState("saving");
    if (timer.current) clearTimeout(timer.current);
    const blockId = current;
    timer.current = setTimeout(() => {
      startTransition(async () => {
        const r = await saveAnamnesisBlock(blockId, next);
        if (r.ok) {
          setStatus((s) => ({ ...s, [blockId]: r.status }));
          setSaveState("saved");
          setError(null);
        } else {
          setSaveState("error");
          setError(r.error);
        }
      });
    }, 800);
  }

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const idx = blocks.findIndex((b) => b.id === current);

  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Blocos da anamnese" className="flex flex-wrap gap-2">
        {blocks.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => setCurrent(b.id)}
            aria-current={b.id === current ? "step" : undefined}
            className={`min-h-11 min-w-11 rounded-lg border px-3 font-semibold ${b.id === current ? "border-primary bg-primary text-on-primary" : status[b.id] === "done" ? "border-primary-2 text-primary" : "border-border text-muted"}`}
            title={b.title}
          >
            {b.id}{status[b.id] === "done" ? " ✓" : ""}
          </button>
        ))}
      </nav>
      <section className="card flex flex-col gap-4" aria-labelledby={`bloco-${block.id}`}>
        <div>
          <h2 id={`bloco-${block.id}`} className="h2">Bloco {block.id}: {block.title}</h2>
          <p className="text-sm text-muted">{block.intro}</p>
        </div>
        {block.fields.map((f) => <FieldInput key={f.id} field={f} value={values[f.id]} onChange={(v) => update(f.id, v)} />)}
        <p aria-live="polite" className="text-sm text-muted">
          {saveState === "saving" && "Salvando…"}
          {saveState === "saved" && "Salvo."}
          {saveState === "error" && <span className="text-danger">{error ?? "Erro ao salvar."}</span>}
        </p>
        <div className="flex justify-between">
          <button type="button" className="btn-ghost" disabled={idx === 0} onClick={() => setCurrent(blocks[idx - 1].id)}>Anterior</button>
          <button type="button" className="btn-primary" disabled={idx === blocks.length - 1} onClick={() => setCurrent(blocks[idx + 1].id)}>Próximo</button>
        </div>
      </section>
    </div>
  );
}

function FieldInput({ field: f, value, onChange }: { field: Field; value: unknown; onChange: (v: unknown) => void }) {
  const id = `f-${f.id}`;
  const label = (
    <label htmlFor={id} className="label">
      {f.label}{f.unit ? ` (${f.unit})` : ""}{f.required ? " *" : ""}
    </label>
  );
  switch (f.type) {
    case "textarea":
      return <div>{label}<textarea id={id} className="input min-h-24 py-2" value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />{f.help && <p className="mt-1 text-xs text-muted">{f.help}</p>}</div>;
    case "number":
      return <div>{label}<input id={id} type="number" inputMode="decimal" step="any" min={f.min} max={f.max} className="input" value={(value as number | string) ?? ""} onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))} /></div>;
    case "date":
      return <div>{label}<input id={id} type="date" className="input" value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} /></div>;
    case "select":
      return (
        <div>{label}
          <select id={id} className="input" value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)}>
            <option value="">Selecione…</option>
            {f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      );
    case "boolean":
      return (
        <fieldset>
          <legend className="label">{f.label}</legend>
          <div className="flex gap-2">
            {[["true", "Sim"], ["false", "Não"]].map(([v, l]) => (
              <button key={v} type="button" aria-pressed={String(value) === v} onClick={() => onChange(v === "true")} className={String(value) === v ? "btn-primary" : "btn-ghost"}>{l}</button>
            ))}
          </div>
        </fieldset>
      );
    case "scale":
      return (
        <div>{label}
          <div className="flex items-center gap-3">
            <input id={id} type="range" min={f.min ?? 0} max={f.max ?? 10} className="w-full accent-[var(--primary)]" value={(value as number) ?? 0} onChange={(e) => onChange(Number(e.target.value))} />
            <output htmlFor={id} className="w-10 text-right font-semibold">{(value as number) ?? 0}</output>
          </div>
        </div>
      );
    case "multiselect": {
      const arr = (value as string[]) ?? [];
      return (
        <fieldset>
          <legend className="label">{f.label}{f.required ? " *" : ""}</legend>
          <div className="flex flex-wrap gap-2">
            {f.options!.map((o) => {
              const on = arr.includes(o.value);
              return (
                <button key={o.value} type="button" aria-pressed={on} onClick={() => onChange(on ? arr.filter((x) => x !== o.value) : [...arr, o.value])} className={`min-h-11 rounded-lg border px-3 text-sm ${on ? "border-primary bg-primary text-on-primary" : "border-border"}`}>
                  {o.label}
                </button>
              );
            })}
          </div>
        </fieldset>
      );
    }
    default:
      return <div>{label}<input id={id} type="text" className="input" value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} /></div>;
  }
}
