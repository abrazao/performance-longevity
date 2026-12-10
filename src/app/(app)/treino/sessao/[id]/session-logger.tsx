"use client";
import { useEffect, useState, useTransition } from "react";
import { finishWorkout, logSet } from "@/features/training/actions";
import { Alert } from "@/components/ui";

type Ex = {
  id: string; exercise_slug: string; warmup_sets: number; working_sets: number; rep_min: number; rep_max: number; target_rir: number | null;
  planned_load_kg: number | null; load_type: string; rest_seconds: number; needs_calibration: boolean; notes: string | null;
  info: { name_pt: string; execution: string | null; breathing: string | null; common_errors: string | null; substitutes: string[] } | null;
};
type Logged = { workout_exercise_id: string | null; set_index: number; set_type: string; load_kg: number; reps: number; rir: number | null; pain: number | null };
const LOAD_HINT: Record<string, string> = { barbell_total: "kg total (barra + anilhas)", per_dumbbell: "kg por halter", per_side: "kg por lado", machine_stack: "kg na máquina", bodyweight: "carga extra (kg)", band: "kg equivalente / 0" };

function RestTimer({ seconds, onDone }: { seconds: number; onDone: () => void }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (left <= 0) { onDone(); if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(300); return; }
    const t = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(t);
  }, [left, onDone]);
  return (
    <div role="timer" aria-live="polite" className="fixed inset-x-4 bottom-24 z-30 flex items-center justify-between rounded-2xl bg-primary p-4 text-on-primary shadow-lg md:bottom-6 md:left-auto md:w-80">
      <span className="text-lg font-bold">Descanso: {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>
      <button className="rounded-lg bg-black/20 px-3 py-2 font-semibold" onClick={onDone}>Pular</button>
    </div>
  );
}

export function SessionLogger({ sessionId, finished, dayColor, exercises, logged, previous }: { sessionId: string; finished: boolean; dayColor: string | null; exercises: Ex[]; logged: Logged[]; previous: Record<string, { load: number; reps: number[]; suggestion: string }> }) {
  const [sets, setSets] = useState<Logged[]>(logged);
  const [rest, setRest] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [energy, setEnergy] = useState(7);
  const [notes, setNotes] = useState("");
  const [pending, start] = useTransition();
  const [stopped, setStopped] = useState(finished);

  if (stopped && !pending) {
    return <Alert tone={msg ? "danger" : "info"} title="Sessão encerrada">{msg ? <p className="whitespace-pre-line">{msg}</p> : "Os registros foram salvos."}</Alert>;
  }

  return (
    <div className="flex flex-col gap-4">
      {dayColor === "yellow" && <Alert tone="warn" title="Dia amarelo">Considere reduzir a carga em 5–10% ou fazer uma série a menos. Pare se a dor passar de 3/10.</Alert>}
      {msg && <Alert tone="warn"><p className="whitespace-pre-line">{msg}</p></Alert>}
      {exercises.map((e) => {
        const mine = sets.filter((s) => s.workout_exercise_id === e.id);
        const total = e.warmup_sets + e.working_sets;
        const nextIndex = mine.length;
        const nextType = nextIndex < e.warmup_sets ? "warmup" : "working";
        return (
          <ExerciseCard key={e.id} e={e} mine={mine} prev={previous[e.id]} done={nextIndex >= total} nextType={nextType}
            onLog={(v) => start(async () => {
              const r = await logSet({ sessionId, workoutExerciseId: e.id, exerciseSlug: e.exercise_slug, setIndex: nextIndex, setType: nextType, loadKg: v.load, loadType: e.load_type as never, reps: v.reps, rir: v.rir, pain: v.pain });
              if (!r.ok) { setMsg(r.error ?? "Erro"); return; }
              setSets((s) => [...s, { workout_exercise_id: e.id, set_index: nextIndex, set_type: nextType, load_kg: v.load, reps: v.reps, rir: v.rir, pain: v.pain }]);
              if (r.message) { setMsg(r.message); if ((v.pain ?? 0) >= 7) setStopped(true); return; }
              if (nextType === "working") setRest(e.rest_seconds);
            })}
          />
        );
      })}
      <section className="card flex flex-col gap-3">
        <h2 className="h2">Encerrar sessão</h2>
        <label htmlFor="en" className="label">Energia percebida: {energy}/10</label>
        <input id="en" type="range" min={0} max={10} value={energy} onChange={(e) => setEnergy(Number(e.target.value))} className="accent-[var(--primary)]" />
        <label htmlFor="nt" className="label">Observações</label>
        <textarea id="nt" className="input min-h-20 py-2" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <button className="btn-primary" disabled={pending} onClick={() => start(async () => { await finishWorkout(sessionId, energy, notes); })}>Finalizar treino</button>
      </section>
      {rest !== null && <RestTimer seconds={rest} onDone={() => setRest(null)} />}
    </div>
  );
}

function ExerciseCard({ e, mine, prev, done, nextType, onLog }: { e: Ex; mine: Logged[]; prev?: { load: number; reps: number[]; suggestion: string }; done: boolean; nextType: string; onLog: (v: { load: number; reps: number; rir: number | null; pain: number | null }) => void }) {
  const last = mine[mine.length - 1];
  const [load, setLoad] = useState<number | "">(last?.load_kg ?? e.planned_load_kg ?? prev?.load ?? "");
  const [reps, setReps] = useState<number | "">(e.rep_max);
  const [rir, setRir] = useState<number>(e.target_rir ?? 2);
  const [pain, setPain] = useState(0);
  const [showInfo, setShowInfo] = useState(false);
  return (
    <section className="card flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="h2">{e.info?.name_pt ?? e.exercise_slug}</h2>
          <p className="text-sm text-muted">{e.warmup_sets ? `${e.warmup_sets} aquecimento + ` : ""}{e.working_sets} × {e.rep_min}–{e.rep_max} · RIR {e.target_rir ?? "—"} · descanso {e.rest_seconds}s</p>
          {e.needs_calibration && !prev && <p className="text-sm text-warn">Calibração: comece leve e aumente até a carga que permite {e.rep_min}–{e.rep_max} repetições com RIR {e.target_rir}, sem perder a técnica.</p>}
          {prev && <p className="text-sm">Última vez: {prev.load} kg × {prev.reps.join("/")}. <span className="text-primary">{prev.suggestion}</span></p>}
        </div>
        <button type="button" className="text-sm underline" onClick={() => setShowInfo((s) => !s)} aria-expanded={showInfo}>Técnica</button>
      </div>
      {showInfo && e.info && (
        <div className="rounded-xl bg-surface-2 p-3 text-sm">
          {e.info.execution && <p><strong>Execução:</strong> {e.info.execution}</p>}
          {e.info.breathing && <p><strong>Respiração:</strong> {e.info.breathing}</p>}
          {e.info.common_errors && <p><strong>Erros comuns:</strong> {e.info.common_errors}</p>}
          {e.notes && <p><strong>Cuidados:</strong> {e.notes}</p>}
          {e.info.substitutes?.length ? <p><strong>Substitutos:</strong> {e.info.substitutes.join(", ")}</p> : null}
        </div>
      )}
      {mine.length > 0 && (
        <ol className="text-sm">
          {mine.map((s) => <li key={s.set_index}>{s.set_type === "warmup" ? "Aquec." : "Série"} {s.set_index + 1}: {s.load_kg} kg × {s.reps}{s.rir !== null ? ` · RIR ${s.rir}` : ""}{s.pain ? ` · dor ${s.pain}` : ""}</li>)}
        </ol>
      )}
      {!done ? (
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor={`l-${e.id}`}>Carga ({LOAD_HINT[e.load_type]})</label><input id={`l-${e.id}`} type="number" inputMode="decimal" step="0.5" min={0} className="input text-lg" value={load} onChange={(x) => setLoad(x.target.value === "" ? "" : Number(x.target.value))} /></div>
          <div><label className="label" htmlFor={`r-${e.id}`}>Repetições</label><input id={`r-${e.id}`} type="number" inputMode="numeric" min={0} className="input text-lg" value={reps} onChange={(x) => setReps(x.target.value === "" ? "" : Number(x.target.value))} /></div>
          <div><label className="label" htmlFor={`rir-${e.id}`}>RIR (reps em reserva)</label><input id={`rir-${e.id}`} type="number" inputMode="numeric" min={0} max={10} className="input text-lg" value={rir} onChange={(x) => setRir(Number(x.target.value))} /></div>
          <div><label className="label" htmlFor={`p-${e.id}`}>Dor (0–10)</label><input id={`p-${e.id}`} type="number" inputMode="numeric" min={0} max={10} className="input text-lg" value={pain} onChange={(x) => setPain(Number(x.target.value))} /></div>
          <button className="btn-primary col-span-2" disabled={load === "" || reps === ""} onClick={() => onLog({ load: Number(load), reps: Number(reps), rir, pain })}>
            Registrar {nextType === "warmup" ? "aquecimento" : "série"} {mine.length + 1}
          </button>
        </div>
      ) : <p className="font-semibold text-primary">Exercício concluído ✓</p>}
    </section>
  );
}
