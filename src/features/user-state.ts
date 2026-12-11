import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ageFromBirthDate, energyTarget, proteinTarget, type ActivityLevel, type Goal, type Sex } from "@/domain/calculations";
import { CONDITIONS, contraindicationTagsFor, type ConditionCode } from "@/domain/conditions";
import type { Clearance } from "@/domain/safety";
import { computeTrainingGate, type ClearanceRecord, type SafetyEventRecord } from "@/domain/clearance";
import type { Answers } from "./anamnesis/blocks";

/** Carrega o estado consolidado do usuário. Toda consulta usa o cliente com sessão (RLS) e filtra por user_id. */
export async function loadUserState(supabase: SupabaseClient, userId: string) {
  const today = new Date().toISOString().slice(0, 10);
  const yearAgo = new Date(Date.now() - 365 * 86_400_000).toISOString();
  const [profile, anamnesis, screening, conditions, meds, measurement, equipment, availability, checkin, program, restrictions, loadHistory, clearances, safetyEvents] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
    supabase.from("anamnesis_sessions").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("screening_results").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("medical_conditions").select("code").eq("user_id", userId).eq("active", true),
    supabase.from("medications").select("name,dose,frequency,affects_heart_rate,hypoglycemia_risk").eq("user_id", userId).eq("active", true),
    supabase.from("body_measurements").select("*").eq("user_id", userId).not("weight_kg", "is", null).order("measured_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("user_equipment").select("*").eq("user_id", userId).maybeSingle(),
    supabase.from("training_availability").select("*").eq("user_id", userId).maybeSingle(),
    supabase.from("daily_checkins").select("*").eq("user_id", userId).eq("checkin_date", today).maybeSingle(),
    supabase.from("training_programs").select("id,version,title,phase,status,approved_at").eq("user_id", userId).eq("status", "active").maybeSingle(),
    supabase.from("exercise_restrictions").select("exercise_slug,reason").eq("user_id", userId).is("lifted_at", null),
    supabase.from("workout_sets").select("exercise_slug").eq("user_id", userId).eq("set_type", "working").limit(1000),
    supabase.from("medical_clearances").select("evaluated_on, valid_until, professional_registry, restrictions, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(20),
    supabase.from("safety_events").select("source, flags, created_at").eq("user_id", userId).neq("source", "screening").gte("created_at", yearAgo).order("created_at", { ascending: false }).limit(50),
  ]);

  const answers = (anamnesis.data?.answers ?? {}) as Answers;
  const conditionCodes = (conditions.data ?? []).map((c) => c.code as string);
  const p = profile.data;
  const weightKg = measurement.data?.weight_kg ? Number(measurement.data.weight_kg) : null;
  const age = p?.birth_date ? ageFromBirthDate(p.birth_date) : null;
  const goal = (answers.B?.main_goal as Goal | undefined) ?? null;
  const gate = computeTrainingGate({
    screening: screening.data ? { clearance: screening.data.clearance as Clearance, created_at: screening.data.created_at, valid_until: screening.data.valid_until } : null,
    clearances: (clearances.data ?? []) as ClearanceRecord[],
    safetyEvents: (safetyEvents.data ?? []) as SafetyEventRecord[],
    todayCheckin: checkin.data,
    today,
  });
  const activeRestrictions = (clearances.data ?? []).find((c) => c.created_at === gate.activeClearance?.created_at)?.restrictions ?? null;
  const hrMed = (meds.data ?? []).some((m) => m.affects_heart_rate);

  // Ferramentas de cálculo: só quando há dados suficientes.
  let energy = null;
  let protein = null;
  if (weightKg && p?.height_cm && age && p?.sex && p?.activity_level && goal) {
    energy = energyTarget({ weightKg, heightCm: Number(p.height_cm), age, sex: p.sex as Sex, activity: p.activity_level as ActivityLevel, goal });
    protein = proteinTarget(weightKg, goal, { kidneyDisease: conditionCodes.includes("kidney_disease") });
  }

  return {
    userId,
    profile: p,
    age,
    weightKg,
    goal,
    answers,
    anamnesisId: anamnesis.data?.id ?? null,
    anamnesisComplete: Boolean(anamnesis.data?.completed_at),
    screening: screening.data,
    clearance: gate.clearance,
    intensity: gate.intensity,
    gate,
    professionalRestrictions: activeRestrictions as string | null,
    conditionCodes,
    contraindicationTags: contraindicationTagsFor(conditionCodes),
    medications: meds.data ?? [],
    hrAffectingMedication: hrMed,
    equipment: equipment.data,
    availability: availability.data,
    todayCheckin: checkin.data,
    activeProgram: program.data,
    restrictions: restrictions.data ?? [],
    slugsWithLoadHistory: new Set((loadHistory.data ?? []).map((s) => s.exercise_slug as string)),
    energy,
    protein,
  };
}
export type UserState = Awaited<ReturnType<typeof loadUserState>>;

/**
 * Resumo mínimo enviado ao modelo (minimização, LGPD): sem nome, e-mail, data de nascimento ou texto livre longo.
 */
export function modelSafeSummary(s: UserState) {
  const a = s.answers;
  const trunc = (v: unknown, n = 300) => (typeof v === "string" ? v.slice(0, n) : undefined);
  return {
    idade: s.age,
    sexo: s.profile?.sex ?? null,
    altura_cm: s.profile?.height_cm ? Number(s.profile.height_cm) : null,
    peso_kg: s.weightKg,
    nivel_atividade: s.profile?.activity_level ?? null,
    experiencia_musculacao: a.A?.strength_experience ?? null,
    objetivo_principal: s.goal,
    objetivos_secundarios: trunc(a.B?.secondary_goals),
    condicoes: s.conditionCodes.map((c) => CONDITIONS[c as ConditionCode]?.label ?? c),
    medicamento_altera_fc: s.hrAffectingMedication,
    risco_hipoglicemia: s.medications.some((m) => m.hypoglycemia_risk),
    restricoes_medicas: trunc(a.D?.medical_restrictions),
    dores: { regioes: a.G?.pain_regions ?? [], maxima: a.G?.pain_max ?? null, momento: a.G?.pain_timing ?? null, movimentos: trunc(a.G?.painful_movements) },
    historico_treino: trunc(a.H?.current_exercises, 600),
    exercicios_que_doem: trunc(a.H?.painful_exercises),
    sono_horas: a.J?.sleep_hours ?? null,
    estresse: a.J?.stress ?? null,
    local_treino: s.equipment?.location ?? null,
    equipamentos: s.equipment?.equipment ?? [],
    dias_disponiveis: s.availability?.weekdays ?? [],
    minutos_por_sessao: s.availability?.minutes_per_session ?? null,
    triagem: s.clearance ?? "não realizada",
    liberacao: s.gate.status, // registrada pelo usuário; o modelo não altera
    restricoes_do_profissional: trunc(s.professionalRestrictions),
    intensidade_permitida: s.intensity,
    cor_do_dia: s.todayCheckin?.color ?? "sem check-in hoje",
    programa_ativo: s.activeProgram ? { titulo: s.activeProgram.title, fase: s.activeProgram.phase, versao: s.activeProgram.version } : null,
    exercicios_suspensos: s.restrictions.map((r) => r.exercise_slug),
  };
}
