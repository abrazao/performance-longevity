import { requireHealthConsent } from "@/lib/dal";
import { DayColorBadge, Empty, PageHeader } from "@/components/ui";
import { LineSeries } from "@/components/weight-chart";
import { epley1RM } from "@/domain/calculations";

export const metadata = { title: "Histórico" };

export default async function HistoryPage() {
  const { supabase, userId } = await requireHealthConsent();
  const [{ data: sessions }, { data: sets }, { data: ex }] = await Promise.all([
    supabase.from("workout_sessions").select("id, started_at, finished_at, day_color, energy, notes").eq("user_id", userId).order("started_at", { ascending: false }).limit(30),
    supabase.from("workout_sets").select("exercise_slug, created_at, load_kg, reps, rir, set_type").eq("user_id", userId).eq("set_type", "working").order("created_at").limit(2000),
    supabase.from("exercises").select("slug, name_pt"),
  ]);
  const names = new Map((ex ?? []).map((e) => [e.slug, e.name_pt]));
  // Melhor 1RM estimada por dia e exercício (Epley; só séries ≤ 10 reps com RIR).
  const byEx = new Map<string, Map<string, number>>();
  for (const s of sets ?? []) {
    const rm = epley1RM(Number(s.load_kg), s.reps, { rirRecorded: s.rir !== null });
    if (rm === null) continue;
    const day = s.created_at.slice(0, 10);
    const m = byEx.get(s.exercise_slug) ?? new Map();
    m.set(day, Math.max(m.get(day) ?? 0, rm));
    byEx.set(s.exercise_slug, m);
  }
  return (
    <>
      <PageHeader title="Histórico" subtitle="Força estimada não é o mesmo que ganho muscular comprovado." />
      <div className="flex flex-col gap-4">
        {!sessions?.length && <Empty title="Nenhum treino registrado ainda" />}
        {[...byEx.entries()].map(([slug, m]) => (
          <section key={slug} className="card">
            <h2 className="h2 mb-2">{names.get(slug) ?? slug}: 1RM estimada</h2>
            <LineSeries label="1RM estimada" unit=" kg" data={[...m.entries()].map(([d, y]) => ({ x: new Date(d + "T00:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), y }))} />
          </section>
        ))}
        {(sessions ?? []).length > 0 && (
          <section className="card">
            <h2 className="h2 mb-2">Sessões</h2>
            <ul className="divide-y divide-border">
              {sessions!.map((s) => (
                <li key={s.id} className="flex items-center justify-between py-2 text-sm">
                  <span>{new Date(s.started_at).toLocaleDateString("pt-BR")} {s.finished_at ? "" : "(em andamento)"}{s.energy !== null ? ` · energia ${s.energy}/10` : ""}{s.notes ? ` · ${s.notes}` : ""}</span>
                  <DayColorBadge color={s.day_color} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
