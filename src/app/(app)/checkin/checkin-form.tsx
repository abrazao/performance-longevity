"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { submitDailyCheckin, type CheckinResult } from "@/features/checkin/actions";
import type { RedFlag } from "@/domain/safety";
import { Alert, DayColorBadge } from "@/components/ui";

function Scale({ id, label, value, onChange }: { id: string; label: string; value: number; onChange: (n: number) => void }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}: <strong className="text-text">{value}</strong>/10</label>
      <input id={id} type="range" min={0} max={10} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[var(--primary)]" />
    </div>
  );
}

export function CheckinForm({ flags }: { flags: { id: string; label: string }[] }) {
  const [sleepHours, setSleep] = useState<number | "">(7);
  const [sleepQuality, setSQ] = useState(7);
  const [fatigue, setFatigue] = useState(3);
  const [stress, setStress] = useState(3);
  const [soreness, setSoreness] = useState(2);
  const [painMax, setPain] = useState(0);
  const [weight, setWeight] = useState<number | "">("");
  const [selected, setSelected] = useState<RedFlag[]>([]);
  const [result, setResult] = useState<CheckinResult | null>(null);
  const [pending, start] = useTransition();

  const submit = () =>
    start(async () => {
      setResult(
        await submitDailyCheckin({
          sleepHours: sleepHours === "" ? null : sleepHours, sleepQuality, fatigue, stress, soreness, painMax, redFlags: selected, weightKg: weight === "" ? null : weight,
        }),
      );
    });

  if (result?.ok) {
    return (
      <div className="flex flex-col gap-4">
        <div className="card flex items-center justify-between"><span className="font-semibold">Resultado</span><DayColorBadge color={result.color} /></div>
        {result.safety ? (
          <Alert tone="danger" title="Sinal de alerta"><p className="whitespace-pre-line">{result.safety}</p></Alert>
        ) : result.color === "yellow" ? (
          <Alert tone="warn" title="Dia amarelo">{result.reasons?.join("; ")}. Considere reduzir carga, volume ou trocar exercícios que incomodem. O coach pode sugerir ajustes.</Alert>
        ) : (
          <Alert title="Dia verde">Treino planejado liberado. Avalie a progressão ao final.</Alert>
        )}
        {result.color !== "red" && <Link href="/treino" className="btn-primary">Ir para o treino</Link>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="card flex flex-col gap-4">
        <div>
          <label htmlFor="sleep" className="label">Horas de sono</label>
          <input id="sleep" type="number" inputMode="decimal" step="0.5" min={0} max={24} className="input" value={sleepHours} onChange={(e) => setSleep(e.target.value === "" ? "" : Number(e.target.value))} />
        </div>
        <Scale id="sq" label="Qualidade do sono" value={sleepQuality} onChange={setSQ} />
        <Scale id="fat" label="Fadiga" value={fatigue} onChange={setFatigue} />
        <Scale id="str" label="Estresse" value={stress} onChange={setStress} />
        <Scale id="sor" label="Dor muscular tardia" value={soreness} onChange={setSoreness} />
        <Scale id="pain" label="Dor articular ou aguda mais forte" value={painMax} onChange={setPain} />
        <div>
          <label htmlFor="w" className="label">Peso em jejum (opcional, kg)</label>
          <input id="w" type="number" inputMode="decimal" step="0.1" className="input" value={weight} onChange={(e) => setWeight(e.target.value === "" ? "" : Number(e.target.value))} />
        </div>
      </section>
      <fieldset className="card">
        <legend className="h2 mb-2">Nas últimas 24 horas você teve:</legend>
        <div className="flex flex-col gap-2">
          {flags.map((f) => {
            const on = selected.includes(f.id as RedFlag);
            return (
              <label key={f.id} className="flex min-h-11 items-center gap-3">
                <input type="checkbox" className="size-6 accent-[var(--red)]" checked={on} onChange={() => setSelected((s) => (on ? s.filter((x) => x !== f.id) : [...s, f.id as RedFlag]))} />
                {f.label}
              </label>
            );
          })}
        </div>
      </fieldset>
      {result?.error && <p role="alert" className="text-danger">{result.error}</p>}
      <button className="btn-primary" disabled={pending} onClick={submit}>{pending ? "Calculando…" : "Registrar check-in"}</button>
    </div>
  );
}
