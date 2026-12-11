import Link from "next/link";
import { requireHealthConsent } from "@/lib/dal";
import { loadUserState } from "@/features/user-state";
import { Alert, DayColorBadge, Empty, PageHeader } from "@/components/ui";
import { ActionButton } from "@/components/action-button";
import { ClearanceAlert } from "@/components/clearance-alert";
import { createTrainingProposal, startWorkout } from "@/features/training/actions";

export const metadata = { title: "Meu treino" };
const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const LOAD_LABEL: Record<string, string> = { barbell_total: "total na barra", per_dumbbell: "por halter", per_side: "por lado", machine_stack: "na máquina", bodyweight: "peso corporal", band: "elástico" };

export default async function TrainingPage() {
  const { supabase, userId } = await requireHealthConsent();
  const s = await loadUserState(supabase, userId);
  const { data: pending } = await supabase.from("training_programs").select("id, title").eq("user_id", userId).eq("status", "proposed").maybeSingle();
  const { data: days } = s.activeProgram
    ? await supabase
        .from("workout_days")
        .select("id, name, weekday, day_index, workout_exercises(id, position, exercise_slug, warmup_sets, working_sets, rep_min, rep_max, target_rir, planned_load_kg, load_type, rest_seconds, needs_calibration, exercises(name_pt, name_en))")
        .eq("user_id", userId)
        .eq("program_id", s.activeProgram.id)
        .order("day_index")
    : { data: null };
  const today = new Date().getDay();
  const canGenerate = s.anamnesisComplete && s.gate.canGenerate;
  const canTrain = Boolean(s.todayCheckin) && s.gate.canTrainToday;

  return (
    <>
      <PageHeader title="Meu treino" subtitle={s.activeProgram ? `${s.activeProgram.title} · versão ${s.activeProgram.version}` : undefined} action={<DayColorBadge color={s.todayCheckin?.color} />} />
      <div className="flex flex-col gap-4">
        {!s.todayCheckin && <Alert title="Faça o check-in antes de treinar"><Link className="underline" href="/checkin">Check-in do dia</Link></Alert>}
        <ClearanceAlert gate={s.gate} />
        {s.todayCheckin?.color === "yellow" && <Alert tone="warn" title="Dia amarelo">{(s.todayCheckin.reasons as string[]).join("; ")}. Reduza carga ou volume; pergunte ao coach se precisar.</Alert>}
        {pending && <Alert title="Proposta pendente"><Link className="font-semibold underline" href={`/treino/proposta/${pending.id}`}>Revisar e aprovar: {pending.title}</Link></Alert>}

        {!s.activeProgram && !pending && (
          <Empty title="Nenhum programa ativo">
            {canGenerate ? "Gere uma proposta individualizada a partir da sua anamnese." : s.gate.status === "needs_medical_clearance" || s.gate.status === "emergency_today" ? "Treino suspenso pelo sinal de alerta." : "Conclua a anamnese e a triagem PAR-Q+ para gerar o programa."}
          </Empty>
        )}
        {canGenerate && !pending && (
          <ActionButton action={() => createTrainingProposal()} label={s.activeProgram ? "Pedir revisão do programa" : "Gerar proposta de programa"} pendingLabel="Gerando proposta…" className={s.activeProgram ? "btn-ghost" : "btn-primary"} />
        )}
        {!canGenerate && s.gate.status === "needs_medical_clearance" && <Link href="/liberacao" className="btn-primary">Registrar liberação médica</Link>}
        {!canGenerate && (s.gate.status === "no_screening" || !s.anamnesisComplete) && s.gate.status !== "needs_medical_clearance" && s.gate.status !== "emergency_today" && <Link href="/anamnese" className="btn-primary">Ir para a anamnese</Link>}

        {(days ?? []).map((d) => (
          <section key={d.id} className="card">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="h2">{d.name}{d.weekday !== null ? ` · ${WEEKDAYS[d.weekday]}` : ""}{d.weekday === today ? " (hoje)" : ""}</h2>
              {canTrain && <ActionButton action={() => startWorkout(d.id)} label="Iniciar" className="btn-primary" />}
            </div>
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Exercício</th><th>Séries</th><th>Reps</th><th>RIR</th><th>Carga</th><th>Desc.</th></tr></thead>
                <tbody>
                  {[...d.workout_exercises].sort((a, b) => a.position - b.position).map((e) => {
                    const ex = e.exercises as unknown as { name_pt: string; name_en: string } | null;
                    return (
                      <tr key={e.id}>
                        <td><span className="font-semibold">{ex?.name_pt ?? e.exercise_slug}</span><span className="block text-xs text-muted">{ex?.name_en}</span></td>
                        <td>{e.warmup_sets ? `${e.warmup_sets}A + ` : ""}{e.working_sets}</td>
                        <td>{e.rep_min}–{e.rep_max}</td>
                        <td>{e.target_rir ?? "—"}</td>
                        <td>{e.needs_calibration ? <span className="text-warn">Calibrar</span> : `${e.planned_load_kg} kg ${LOAD_LABEL[e.load_type]}`}</td>
                        <td>{Math.round(e.rest_seconds / 60 * 10) / 10} min</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ))}
        {s.activeProgram && <p className="text-xs text-muted">&quot;Calibrar&quot;: sem histórico de carga. Na primeira sessão, aumente a carga aos poucos até encontrar a que permite a faixa de repetições com o RIR indicado, sem perder a técnica. A = séries de aquecimento.</p>}
      </div>
    </>
  );
}
