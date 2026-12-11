import Link from "next/link";
import { requireHealthConsent } from "@/lib/dal";
import { loadUserState } from "@/features/user-state";
import { Alert, PageHeader } from "@/components/ui";
import { ClearanceAlert } from "@/components/clearance-alert";
import { ClearanceForm } from "./clearance-form";
import { DocumentLink } from "./document-link";

export const metadata = { title: "Liberação profissional" };

export default async function ClearancePage() {
  const { supabase, userId } = await requireHealthConsent();
  const s = await loadUserState(supabase, userId);
  const { data: history } = await supabase
    .from("medical_clearances")
    .select("id, scope, professional_name, professional_registry, evaluated_on, valid_until, restrictions, document_path, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(20);
  const g = s.gate;
  const canRegister = g.status === "needs_medical_clearance" || g.status === "pending_screening_clearance";

  return (
    <>
      <PageHeader title="Liberação profissional" subtitle="Quem libera é o profissional de saúde. O app só registra o que você informar." />
      <div className="flex flex-col gap-4">
        <ClearanceAlert gate={g} />
        {g.status === "cleared" && (
          <Alert title="Plano no curso normal">
            {g.activeClearance
              ? `Liberação de ${g.activeClearance.professional_registry} registrada (avaliação em ${new Date(g.activeClearance.evaluated_on + "T12:00").toLocaleDateString("pt-BR")}${g.activeClearance.valid_until ? `, válida até ${new Date(g.activeClearance.valid_until + "T12:00").toLocaleDateString("pt-BR")}` : ""}).`
              : "Não há liberação pendente."}{" "}
            <Link href="/treino" className="font-semibold underline">Ir para o treino</Link>
          </Alert>
        )}
        {g.status === "no_screening" && (
          <Alert title="Faça a triagem primeiro"><Link href="/anamnese#triagem" className="underline">Responder o PAR-Q+</Link></Alert>
        )}

        <Alert tone="info" title="Como funciona">
          A liberação é uma decisão do médico ou do profissional que avaliou você, não do app nem da IA. Ao registrar, você declara que recebeu essa liberação.
          Depois de um sinal de alerta (dor no peito, desmaio, falta de ar desproporcional, tontura importante, palpitações ou sintomas neurológicos),
          só a liberação de um médico (CRM) com avaliação feita após o sinal destrava o treino. Se o profissional indicar restrições, escreva-as: elas passam a valer no plano.
          Um novo sinal de alerta suspende o treino de novo.
        </Alert>

        {canRegister && <ClearanceForm userId={userId} requiresMedical={g.status === "needs_medical_clearance"} />}

        {(history ?? []).length > 0 && (
          <section className="card">
            <h2 className="h2 mb-3">Registros</h2>
            <ul className="flex flex-col gap-3">
              {history!.map((h) => (
                <li key={h.id} className="border-b border-border pb-3 last:border-0">
                  <p className="font-semibold">{h.professional_name} · {h.professional_registry}</p>
                  <p className="text-sm text-muted">
                    {h.scope === "red_flag" ? "Após sinal de alerta" : "Triagem PAR-Q+"} · avaliação em {new Date(h.evaluated_on + "T12:00").toLocaleDateString("pt-BR")}
                    {h.valid_until ? ` · válida até ${new Date(h.valid_until + "T12:00").toLocaleDateString("pt-BR")}` : ""} · registrado em {new Date(h.created_at).toLocaleDateString("pt-BR")}
                  </p>
                  {h.restrictions && <p className="text-sm">Restrições: {h.restrictions}</p>}
                  {h.document_path && <DocumentLink id={h.id} />}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
