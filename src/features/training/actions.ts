"use server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireHealthConsent } from "@/lib/dal";
import { loadUserState } from "@/features/user-state";
import { generateTrainingProposal, GenerationError } from "@/ai/generators";
import { checkRateLimit, audit } from "@/ai/usage";
import { RED_FLAGS, safetyMessage, type RedFlag } from "@/domain/safety";

export type ActionResult = { ok: boolean; error?: string; violations?: string[]; message?: string };

export async function createTrainingProposal(reason?: string): Promise<ActionResult> {
  const { supabase, userId, consents } = await requireHealthConsent();
  if (!consents.has("ai_processing")) return { ok: false, error: "Autorize o processamento pelo modelo de IA em Conta → Privacidade para gerar propostas." };
  const limit = await checkRateLimit(supabase, userId);
  if (!limit.ok) return { ok: false, error: "Limite diário de uso do modelo atingido." };
  const state = await loadUserState(supabase, userId);
  if (!state.anamnesisComplete) return { ok: false, error: "Conclua a anamnese antes de gerar o programa." };

  let gen;
  try {
    gen = await generateTrainingProposal(supabase, state, reason);
  } catch (e) {
    if (e instanceof GenerationError) return { ok: false, error: e.message, violations: e.violations };
    return { ok: false, error: "O modelo de IA não respondeu. Verifique se o Ollama está rodando e tente novamente." };
  }
  const p = gen.proposal;
  const { data: maxV } = await supabase.from("training_programs").select("version").eq("user_id", userId).order("version", { ascending: false }).limit(1).maybeSingle();
  // Propostas pendentes anteriores são substituídas (rejeitadas) pela nova.
  await supabase.from("training_programs").update({ status: "rejected" }).eq("user_id", userId).eq("status", "proposed");
  const { data: program, error } = await supabase
    .from("training_programs")
    .insert({
      user_id: userId,
      version: (maxV?.version ?? 0) + 1,
      status: "proposed",
      previous_id: state.activeProgram?.id ?? null,
      title: p.title,
      phase: p.phase,
      content: p,
      rationale: p.rationale,
      evidence: p.evidence,
      expected_impact: p.expectedImpact,
      cautions: p.cautions,
      model: gen.model,
      prompt_version: gen.promptVersion,
    })
    .select("id")
    .single();
  if (error || !program) return { ok: false, error: "Falha ao salvar a proposta." };

  for (const [i, d] of p.days.entries()) {
    const { data: day } = await supabase.from("workout_days").insert({ user_id: userId, program_id: program.id, day_index: i, name: d.name, weekday: d.weekday }).select("id").single();
    if (!day) continue;
    await supabase.from("workout_exercises").insert(
      d.exercises.map((e, j) => ({
        user_id: userId,
        workout_day_id: day.id,
        position: j,
        exercise_slug: e.exerciseSlug,
        warmup_sets: e.warmupSets,
        working_sets: e.workingSets,
        rep_min: e.repMin,
        rep_max: e.repMax,
        target_rir: e.targetRir,
        planned_load_kg: e.plannedLoadKg,
        needs_calibration: e.plannedLoadKg === null,
        load_type: gen.catalog.get(e.exerciseSlug)!.load_type,
        rest_seconds: e.restSeconds,
        cadence: e.cadence,
        notes: e.notes,
      })),
    );
  }
  await audit(supabase, userId, "agent", "propose", "training_program", program.id, { model: gen.model, prompt: gen.promptVersion });
  redirect(`/treino/proposta/${program.id}`);
}

export async function approveTrainingProgram(programId: string): Promise<ActionResult> {
  const { supabase } = await requireHealthConsent();
  const { error } = await supabase.rpc("approve_training_program", { p_program_id: z.string().uuid().parse(programId) });
  if (error) return { ok: false, error: "Não foi possível aprovar." };
  redirect("/treino");
}

export async function rejectTrainingProgram(programId: string): Promise<ActionResult> {
  const { supabase, userId } = await requireHealthConsent();
  await supabase.from("training_programs").update({ status: "rejected" }).eq("id", programId).eq("user_id", userId).eq("status", "proposed");
  await audit(supabase, userId, "user", "reject", "training_program", programId);
  redirect("/treino");
}

// ---------------------------------------------------------------------------
// Sessão e séries
// ---------------------------------------------------------------------------
export async function startWorkout(workoutDayId: string): Promise<ActionResult> {
  const { supabase, userId } = await requireHealthConsent();
  const today = new Date().toISOString().slice(0, 10);
  const { data: checkin } = await supabase.from("daily_checkins").select("color").eq("user_id", userId).eq("checkin_date", today).maybeSingle();
  if (!checkin) return { ok: false, error: "Faça o check-in de hoje antes de treinar." };
  if (checkin.color === "red") return { ok: false, error: "Treino bloqueado: o check-in de hoje registrou sinal de alerta." };
  const { gate } = await loadUserState(supabase, userId);
  if (gate.status === "needs_medical_clearance") return { ok: false, error: "Treino suspenso após sinal de alerta. Registre a liberação médica em Liberação profissional." };
  if (!gate.canTrainToday) return { ok: false, error: "Treino indisponível: faça a triagem PAR-Q+." };
  const { data: s } = await supabase.from("workout_sessions").insert({ user_id: userId, workout_day_id: workoutDayId, day_color: checkin.color }).select("id").single();
  if (!s) return { ok: false, error: "Falha ao iniciar a sessão." };
  redirect(`/treino/sessao/${s.id}`);
}

const setSchema = z.object({
  sessionId: z.string().uuid(),
  workoutExerciseId: z.string().uuid().nullable(),
  exerciseSlug: z.string().min(1),
  setIndex: z.number().int().min(0).max(30),
  setType: z.enum(["warmup", "working"]),
  loadKg: z.number().min(0).max(1000),
  loadType: z.enum(["barbell_total", "per_dumbbell", "per_side", "machine_stack", "bodyweight", "band"]),
  reps: z.number().int().min(0).max(100),
  rir: z.number().int().min(0).max(10).nullable(),
  pain: z.number().int().min(0).max(10).nullable(),
});

export async function logSet(input: z.infer<typeof setSchema>): Promise<ActionResult> {
  const { supabase, userId } = await requireHealthConsent();
  const p = setSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Dados da série inválidos." };
  const d = p.data;
  const { data: session } = await supabase.from("workout_sessions").select("id, finished_at").eq("id", d.sessionId).eq("user_id", userId).maybeSingle();
  if (!session || session.finished_at) return { ok: false, error: "Sessão não encontrada ou encerrada." };
  await supabase.from("workout_sets").insert({
    user_id: userId, session_id: d.sessionId, workout_exercise_id: d.workoutExerciseId, exercise_slug: d.exerciseSlug, set_index: d.setIndex,
    set_type: d.setType, load_kg: d.loadKg, load_type: d.loadType, reps: d.reps, rir: d.rir, pain: d.pain,
  });
  if ((d.pain ?? 0) >= 4) await supabase.from("pain_logs").insert({ user_id: userId, region: "durante exercício", intensity: d.pain, timing: "during", exercise_slug: d.exerciseSlug });
  if ((d.pain ?? 0) >= 7) {
    const flags: RedFlag[] = ["acute_severe_pain"];
    await supabase.from("safety_events").insert({ user_id: userId, source: "workout_set", flags, action: "stop_exercise" });
    await supabase.from("workout_sessions").update({ finished_at: new Date().toISOString(), day_color: "red", notes: "Encerrada por dor intensa" }).eq("id", d.sessionId).eq("user_id", userId);
    return { ok: true, message: safetyMessage(flags) };
  }
  if ((d.pain ?? 0) >= 4) return { ok: true, message: `Dor ${d.pain}/10 registrada. Não continue este exercício hoje; ${RED_FLAGS.acute_severe_pain.toLowerCase()} exige parar o treino.` };
  return { ok: true };
}

export async function finishWorkout(sessionId: string, energy: number | null, notes: string): Promise<ActionResult> {
  const { supabase, userId } = await requireHealthConsent();
  await supabase.from("workout_sessions").update({ finished_at: new Date().toISOString(), energy, notes: notes.slice(0, 1000) }).eq("id", sessionId).eq("user_id", userId);
  refresh();
  redirect("/historico");
}
