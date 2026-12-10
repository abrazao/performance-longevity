import { notFound } from "next/navigation";
import { requireHealthConsent } from "@/lib/dal";
import { DayColorBadge, PageHeader } from "@/components/ui";
import { SessionLogger } from "./session-logger";
import { doubleProgression, type LoadType } from "@/domain/calculations";

export const metadata = { title: "Treino em andamento" };

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, userId } = await requireHealthConsent();
  const { data: session } = await supabase.from("workout_sessions").select("id, workout_day_id, day_color, finished_at, started_at").eq("id", id).eq("user_id", userId).maybeSingle();
  if (!session) notFound();
  const { data: exercises } = await supabase
    .from("workout_exercises")
    .select("id, position, exercise_slug, warmup_sets, working_sets, rep_min, rep_max, target_rir, planned_load_kg, load_type, rest_seconds, needs_calibration, notes, exercises(name_pt, execution, breathing, common_errors, substitutes)")
    .eq("user_id", userId)
    .eq("workout_day_id", session.workout_day_id!)
    .order("position");
  const { data: logged } = await supabase.from("workout_sets").select("workout_exercise_id, set_index, set_type, load_kg, reps, rir, pain").eq("user_id", userId).eq("session_id", id);

  // Última sessão de cada exercício: carga anterior e sugestão de progressão dupla (calculada em código).
  const prev: Record<string, { load: number; reps: number[]; suggestion: string }> = {};
  for (const e of exercises ?? []) {
    const { data: last } = await supabase.from("workout_sets").select("session_id, load_kg, reps, rir, pain, set_type").eq("user_id", userId).eq("exercise_slug", e.exercise_slug).neq("session_id", id).order("created_at", { ascending: false }).limit(12);
    if (!last?.length) continue;
    const sid = last[0].session_id;
    const sets = last.filter((s) => s.session_id === sid);
    const sug = doubleProgression({ sets: sets.map((s) => ({ loadKg: Number(s.load_kg), reps: s.reps, rir: s.rir, pain: s.pain, setType: s.set_type })), repMax: e.rep_max, targetRir: e.target_rir ?? 2, loadType: e.load_type as LoadType });
    prev[e.id] = { load: Math.max(...sets.map((s) => Number(s.load_kg))), reps: sets.filter((s) => s.set_type === "working").map((s) => s.reps), suggestion: sug.action === "increase_load" ? `Subir para ${sug.newLoadKg} kg. ${sug.reason}` : sug.reason };
  }

  return (
    <>
      <PageHeader title="Treino em andamento" subtitle={new Date(session.started_at).toLocaleString("pt-BR")} action={<DayColorBadge color={session.day_color} />} />
      <SessionLogger
        sessionId={id}
        finished={Boolean(session.finished_at)}
        dayColor={session.day_color}
        exercises={(exercises ?? []).map((e) => ({ ...e, info: e.exercises as unknown as { name_pt: string; execution: string | null; breathing: string | null; common_errors: string | null; substitutes: string[] } }))}
        logged={logged ?? []}
        previous={prev}
      />
    </>
  );
}
