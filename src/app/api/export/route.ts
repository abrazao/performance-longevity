import { getUserForApi } from "@/lib/dal";

const TABLES = [
  "user_consents", "anamnesis_sessions", "screening_results", "medical_clearances", "medical_conditions", "medications", "body_measurements", "fitness_goals",
  "user_equipment", "training_availability", "training_programs", "workout_days", "workout_exercises", "workout_sessions", "workout_sets",
  "exercise_restrictions", "pain_logs", "daily_checkins", "weekly_checkins", "safety_events", "nutrition_plans", "food_logs",
  "hydration_logs", "agent_conversations", "agent_messages", "ai_usage", "user_context_summary", "audit_log",
];

/** Exportação de todos os dados do titular em JSON (LGPD art. 18). */
export async function GET() {
  const auth = await getUserForApi();
  if (!auth) return new Response("Não autenticado", { status: 401 });
  const { supabase, userId } = auth;
  const out: Record<string, unknown> = { exported_at: new Date().toISOString() };
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  out.profile = profile;
  for (const t of TABLES) {
    const { data } = await supabase.from(t).select("*").eq("user_id", userId);
    out[t] = data ?? [];
  }
  await supabase.from("audit_log").insert({ user_id: userId, actor: "user", action: "export", entity: "account" });
  return new Response(JSON.stringify(out, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="meus-dados-${new Date().toISOString().slice(0, 10)}.json"`, "Cache-Control": "no-store" },
  });
}
