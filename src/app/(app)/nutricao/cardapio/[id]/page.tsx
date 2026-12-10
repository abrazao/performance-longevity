import { notFound } from "next/navigation";
import { requireHealthConsent } from "@/lib/dal";
import { Alert, PageHeader } from "@/components/ui";
import { EDUCATIONAL_NOTICE, type ComputedDay } from "@/domain/nutrition";
import { ApproveForm, PrintButton, ValidationForm } from "./forms";

export const metadata = { title: "Cardápio" };
const DAYTYPE: Record<string, string> = { training: "Dia de treino", rest: "Dia de descanso", weekend: "Fim de semana", short_on_time: "Dia de pouco tempo", restaurant: "Restaurante", travel: "Viagem" };

export default async function MenuPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, userId } = await requireHealthConsent();
  const { data: plan } = await supabase.from("nutrition_plans").select("*").eq("id", id).eq("user_id", userId).maybeSingle();
  if (!plan) notFound();
  const menu = plan.menu as { days: ComputedDay[]; restaurantTips: string[]; travelTips: string[]; warnings: string[] };
  const t = plan.targets as { targetKcal: number; proteinMinG: number | null; proteinMaxG: number | null; bmr: number; tdee: number };
  const list = plan.shopping_list as { foodId: string; name: string; grams: number; state: string }[];
  const { data: unverified } = await supabase.from("foods").select("id").is("verified_at", null);
  const hasUnverified = (unverified ?? []).length > 0;

  return (
    <>
      <PageHeader title={`Cardápio · versão ${plan.version}`} subtitle={`Meta: ${t.targetKcal} kcal${t.proteinMinG ? ` · proteína ${t.proteinMinG}–${t.proteinMaxG} g` : ""}`} action={<PrintButton />} />
      <div className="flex flex-col gap-4">
        <Alert tone="warn" title="Proposta educacional">{EDUCATIONAL_NOTICE}</Alert>
        {plan.requires_validation && (
          <Alert tone="danger" title="Requer validação profissional">
            Seu perfil tem condição que exige acompanhamento de nutricionista: {(plan.risk_flags as string[]).join(", ")}. Não siga este cardápio sem validação.
          </Alert>
        )}
        {plan.validated_by_crn && <Alert title="Validado por nutricionista">{plan.validated_by_name} · {plan.validated_by_crn} · {new Date(plan.validated_at + "T00:00:00").toLocaleDateString("pt-BR")}</Alert>}
        {hasUnverified && <p className="text-xs text-muted">Parte dos valores nutricionais da base ainda está marcada como &quot;a conferir&quot; contra a TACO/TBCA.</p>}
        {menu.warnings?.length ? <Alert>{menu.warnings.join(" ")}</Alert> : null}
        <section className="card"><h2 className="h2 mb-1">Estratégia</h2><p>{plan.rationale}</p></section>

        {menu.days.map((d) => (
          <section key={d.label} className="card">
            <h2 className="h2">{d.label} <span className="text-sm font-normal text-muted">({DAYTYPE[d.dayType] ?? d.dayType})</span></h2>
            <p className="mb-3 text-sm text-muted">{Math.round(d.totals.kcal)} kcal · P {d.totals.protein_g} g · C {d.totals.carb_g} g · G {d.totals.fat_g} g · fibras {d.totals.fiber_g} g</p>
            {d.meals.map((m) => (
              <div key={m.name} className="mb-4">
                <h3 className="font-semibold">{m.name}{m.time ? ` · ${m.time}` : ""} <span className="text-sm font-normal text-muted">({Math.round(m.totals.kcal)} kcal · P {m.totals.protein_g} g)</span></h3>
                <div className="overflow-x-auto">
                  <table className="table">
                    <thead><tr><th>Alimento</th><th>Quantidade</th><th>kcal</th><th>P</th><th>C</th><th>G</th></tr></thead>
                    <tbody>
                      {m.itemsDetailed.map((i) => (
                        <tr key={i.foodId}><td>{i.name} <span className="text-xs text-muted">({i.state})</span></td><td>{i.grams} g{i.householdMeasure ? ` · ${i.householdMeasure}` : ""}</td><td>{Math.round(i.kcal)}</td><td>{i.protein_g}</td><td>{i.carb_g}</td><td>{i.fat_g}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {m.substitutions?.length ? <p className="mt-1 text-sm"><strong>Substituições:</strong> {m.substitutions.join("; ")}</p> : null}
                {m.preparation && <p className="text-sm"><strong>Preparo:</strong> {m.preparation}</p>}
              </div>
            ))}
          </section>
        ))}
        {(menu.restaurantTips?.length || menu.travelTips?.length) ? (
          <section className="card text-sm">
            {menu.restaurantTips?.length ? <><h2 className="h2">Em restaurantes</h2><ul className="mb-2 list-disc pl-5">{menu.restaurantTips.map((x) => <li key={x}>{x}</li>)}</ul></> : null}
            {menu.travelTips?.length ? <><h2 className="h2">Em viagens</h2><ul className="list-disc pl-5">{menu.travelTips.map((x) => <li key={x}>{x}</li>)}</ul></> : null}
          </section>
        ) : null}
        <section className="card">
          <h2 className="h2 mb-2">Lista de compras da semana</h2>
          <ul className="columns-2 text-sm">{list.map((i) => <li key={i.foodId}>{i.name}: {i.grams >= 1000 ? `${(i.grams / 1000).toFixed(1)} kg` : `${i.grams} g`} <span className="text-muted">({i.state})</span></li>)}</ul>
          <p className="mt-2 text-xs text-muted">Pesos no estado indicado (cozido/cru). Ajuste para compra considerando o rendimento no preparo.</p>
        </section>
        {plan.status === "proposed" && <ApproveForm planId={plan.id} />}
        {plan.status === "active" && !plan.validated_by_crn && <ValidationForm planId={plan.id} />}
        <p className="text-xs text-muted">Valores calculados pela base de alimentos ({t.bmr} kcal TMB / {t.tdee} kcal gasto estimado). Gerado por {plan.model}.</p>
      </div>
    </>
  );
}
