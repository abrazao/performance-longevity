import Link from "next/link";
import { requireHealthConsent } from "@/lib/dal";
import { loadUserState } from "@/features/user-state";
import { Alert, Empty, PageHeader } from "@/components/ui";
import { ActionButton } from "@/components/action-button";
import { createNutritionProposal } from "@/features/nutrition/actions";
import { EDUCATIONAL_NOTICE } from "@/domain/nutrition";
import { WaterButtons } from "./water";

export const metadata = { title: "Nutrição" };

export default async function NutritionPage() {
  const { supabase, userId } = await requireHealthConsent();
  const s = await loadUserState(supabase, userId);
  const today = new Date().toISOString().slice(0, 10);
  const [{ data: active }, { data: pending }, { data: water }] = await Promise.all([
    supabase.from("nutrition_plans").select("id, version, requires_validation, validated_by_crn, approved_at").eq("user_id", userId).eq("status", "active").maybeSingle(),
    supabase.from("nutrition_plans").select("id, version").eq("user_id", userId).eq("status", "proposed").maybeSingle(),
    supabase.from("hydration_logs").select("ml").eq("user_id", userId).eq("logged_on", today),
  ]);
  const waterMl = (water ?? []).reduce((a, w) => a + w.ml, 0);
  const waterTarget = s.weightKg ? Math.round(s.weightKg * 35 / 100) * 100 : null;

  return (
    <>
      <PageHeader title="Nutrição" subtitle="Metas calculadas em código; cardápio montado com a base de alimentos." />
      <div className="flex flex-col gap-4">
        <Alert tone="warn" title="Caráter educacional">{EDUCATIONAL_NOTICE}</Alert>
        <section className="card grid grid-cols-2 gap-4">
          <div><p className="text-sm text-muted">Taxa metabólica basal (estimada)</p><p className="text-xl font-semibold">{s.energy ? `${s.energy.bmr} kcal` : "—"}</p></div>
          <div><p className="text-sm text-muted">Gasto diário (estimado)</p><p className="text-xl font-semibold">{s.energy ? `${s.energy.tdee} kcal` : "—"}</p></div>
          <div><p className="text-sm text-muted">Meta inicial</p><p className="text-xl font-semibold">{s.energy ? `${s.energy.targetKcal} kcal` : "—"}</p>{s.energy && <p className="text-xs text-muted">{s.energy.adjustmentPct > 0 ? `+${s.energy.adjustmentPct}%` : s.energy.adjustmentPct < 0 ? `${s.energy.adjustmentPct}%` : "manutenção"}{s.energy.floorApplied ? " · limitada à TMB" : ""}</p>}</div>
          <div><p className="text-sm text-muted">Proteína</p><p className="text-xl font-semibold">{s.protein?.kind === "range" ? `${s.protein.minG}–${s.protein.maxG} g` : s.protein?.kind === "withheld" ? "Com profissional" : "—"}</p>{s.protein?.kind === "range" && <p className="text-xs text-muted">{s.protein.perKgMin}–{s.protein.perKgMax} g/kg/dia</p>}</div>
          {s.energy && <p className="col-span-2 text-xs text-muted">{s.energy.note}</p>}
          {s.protein?.kind === "withheld" && <p className="col-span-2 text-sm text-warn">{s.protein.reason}</p>}
        </section>

        {!s.energy && <Empty title="Metas indisponíveis">Preencha os blocos A (perfil), B (objetivo) e o peso na anamnese. <Link className="underline" href="/anamnese">Abrir anamnese</Link></Empty>}

        {pending && <Alert title="Cardápio aguardando aprovação"><Link className="font-semibold underline" href={`/nutricao/cardapio/${pending.id}`}>Revisar versão {pending.version}</Link></Alert>}
        {active && (
          <Link href={`/nutricao/cardapio/${active.id}`} className="card hover:bg-surface-2">
            <p className="font-semibold">Cardápio ativo · versão {active.version}</p>
            <p className="text-sm text-muted">{active.validated_by_crn ? `Validado por nutricionista (${active.validated_by_crn})` : active.requires_validation ? "Requer validação profissional" : "Não validado por nutricionista"}</p>
          </Link>
        )}
        {s.energy && !pending && <ActionButton action={createNutritionProposal} label={active ? "Gerar nova versão do cardápio" : "Gerar cardápio semanal"} pendingLabel="Montando cardápio…" className={active ? "btn-ghost" : "btn-primary"} />}

        <section className="card">
          <h2 className="h2">Hidratação hoje</h2>
          <p className="my-2 text-2xl font-semibold">{(waterMl / 1000).toFixed(2)} L{waterTarget ? <span className="text-base font-normal text-muted"> de ~{(waterTarget / 1000).toFixed(1)} L (estimativa de 35 ml/kg)</span> : null}</p>
          <WaterButtons />
        </section>
      </div>
    </>
  );
}
