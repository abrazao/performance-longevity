import Link from "next/link";
import { daysAgoIso } from "@/lib/dates";
import { requireHealthConsent } from "@/lib/dal";
import { loadUserState } from "@/features/user-state";
import { Alert, DayColorBadge, PageHeader } from "@/components/ui";
import { LineSeries } from "@/components/weight-chart";

export const metadata = { title: "Painel" };

export default async function Dashboard() {
  const { supabase, userId } = await requireHealthConsent();
  const s = await loadUserState(supabase, userId);
  const since = daysAgoIso(7);
  const [{ data: weights }, { count: sessions7 }, { data: pending }, { data: safety }] = await Promise.all([
    supabase.from("body_measurements").select("measured_at, weight_kg").eq("user_id", userId).not("weight_kg", "is", null).order("measured_at").limit(60),
    supabase.from("workout_sessions").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("started_at", since).not("finished_at", "is", null),
    supabase.from("training_programs").select("id, title").eq("user_id", userId).eq("status", "proposed").maybeSingle(),
    supabase.from("safety_events").select("created_at, action, source").eq("user_id", userId).gte("created_at", since).order("created_at", { ascending: false }).limit(3),
  ]);
  const name = s.profile?.display_name;
  const plannedPerWeek = s.availability?.weekdays?.length ?? null;

  return (
    <>
      <PageHeader title={name ? `Olá, ${name}` : "Painel"} subtitle={new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })} action={<DayColorBadge color={s.todayCheckin?.color} />} />
      <div className="flex flex-col gap-4">
        {!s.anamnesisComplete && (
          <Alert title="Comece pela avaliação">
            Conclua a anamnese e a triagem de segurança para receber seu programa. <Link href="/anamnese" className="font-semibold underline">Abrir anamnese</Link>
          </Alert>
        )}
        {s.clearance === "pending_medical" && (
          <Alert tone="warn" title="Liberação médica pendente">
            Sua triagem indicou necessidade de avaliação. Até registrar a liberação, só programas de adaptação de baixa intensidade são gerados. <Link href="/anamnese#triagem" className="underline">Registrar liberação</Link>
          </Alert>
        )}
        {s.todayCheckin?.color === "red" && <Alert tone="danger" title="Treino bloqueado hoje">Você registrou sinal de alerta. Procure avaliação médica. Em emergência, ligue 192.</Alert>}
        {(safety ?? []).length > 0 && s.todayCheckin?.color !== "red" && <Alert tone="warn" title="Alertas de segurança nos últimos 7 dias">{safety!.length} registro(s). Veja o histórico em Conta.</Alert>}
        {pending && <Alert title="Proposta aguardando sua aprovação"><Link className="font-semibold underline" href={`/treino/proposta/${pending.id}`}>{pending.title}</Link></Alert>}

        <section className="grid grid-cols-2 gap-3">
          <Link href="/checkin" className="card hover:bg-surface-2">
            <p className="text-sm text-muted">Check-in</p>
            <p className="mt-1 text-lg font-semibold">{s.todayCheckin ? "Feito hoje" : "Fazer agora"}</p>
          </Link>
          <Link href="/treino" className="card hover:bg-surface-2">
            <p className="text-sm text-muted">Treinos em 7 dias</p>
            <p className="mt-1 text-lg font-semibold">{sessions7 ?? 0}{plannedPerWeek ? ` de ${plannedPerWeek}` : ""}</p>
          </Link>
          <div className="card">
            <p className="text-sm text-muted">Meta de energia</p>
            <p className="mt-1 text-lg font-semibold">{s.energy ? `${s.energy.targetKcal} kcal` : "—"}</p>
            {s.energy && <p className="text-xs text-muted">Estimativa (Mifflin-St Jeor)</p>}
          </div>
          <div className="card">
            <p className="text-sm text-muted">Proteína</p>
            <p className="mt-1 text-lg font-semibold">{s.protein?.kind === "range" ? `${s.protein.minG}–${s.protein.maxG} g` : s.protein?.kind === "withheld" ? "Definir com profissional" : "—"}</p>
          </div>
        </section>

        <section className="card">
          <h2 className="h2 mb-3">Peso</h2>
          <LineSeries label="Peso" unit=" kg" data={(weights ?? []).map((w) => ({ x: new Date(w.measured_at + "T00:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), y: Number(w.weight_kg) }))} />
        </section>

        <section className="grid grid-cols-2 gap-3 text-center">
          <Link href="/historico" className="btn-ghost">Histórico de cargas</Link>
          <Link href="/coach" className="btn-ghost">Falar com o coach</Link>
        </section>
      </div>
    </>
  );
}
