import { requireHealthConsent } from "@/lib/dal";
import { PageHeader, Alert } from "@/components/ui";
import { AnamnesisForm } from "./anamnesis-form";
import Link from "next/link";
import { ParqForm, CompleteButton } from "./screening-forms";
import { BLOCKS } from "@/features/anamnesis/blocks";
import { PARQ_QUESTIONS } from "@/domain/safety";

export const metadata = { title: "Anamnese" };

export default async function AnamnesisPage() {
  const { supabase, userId } = await requireHealthConsent();
  const [{ data: session }, { data: screening }] = await Promise.all([
    supabase.from("anamnesis_sessions").select("answers, block_status, completed_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("screening_results").select("clearance, created_at, professional_name").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  return (
    <>
      <PageHeader title="Anamnese 360°" subtitle="Blocos curtos, salvos automaticamente. Você pode parar e voltar depois." />
      {session?.completed_at && (
        <div className="mb-4">
          <Alert title="Anamnese concluída">Concluída em {new Date(session.completed_at).toLocaleDateString("pt-BR")}. Alterar um bloco abre uma nova versão; confirme medicamentos e condições periodicamente.</Alert>
        </div>
      )}
      <AnamnesisForm blocks={BLOCKS} initialAnswers={(session?.answers ?? {}) as Record<string, Record<string, unknown>>} initialStatus={(session?.block_status ?? {}) as Record<string, string>} />

      <section id="triagem" className="mt-8 flex flex-col gap-4">
        <h2 className="h2">Triagem de segurança (PAR-Q+)</h2>
        {screening ? (
          <Alert tone={screening.clearance === "pending_medical" ? "warn" : "info"} title={screening.clearance === "pending_medical" ? "Liberação médica pendente" : screening.clearance === "cleared_by_professional" ? `Liberado por ${screening.professional_name}` : "Sem restrições na triagem"}>
            {screening.clearance === "pending_medical"
              ? <>Você respondeu sim a ao menos uma pergunta. Procure avaliação médica. Enquanto isso, só programas de adaptação de baixa intensidade são gerados. A ausência de sintomas não garante aptidão clínica. Depois da avaliação, <Link href="/liberacao" className="font-semibold underline">registre a liberação</Link> e o plano segue o curso normal.</>
              : "A triagem não substitui avaliação médica. Refaça se sua saúde mudar."}
          </Alert>
        ) : (
          <p className="text-muted">Responda as 7 perguntas abaixo. Qualquer resposta &quot;sim&quot; pede avaliação profissional antes de treinos mais intensos.</p>
        )}
        <ParqForm questions={PARQ_QUESTIONS.map((q) => ({ id: q.id, text: q.text }))} />
      </section>

      <section className="mt-8">
        <CompleteButton />
      </section>
    </>
  );
}
