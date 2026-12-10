import { requireHealthConsent } from "@/lib/dal";
import { PageHeader } from "@/components/ui";
import { ActionButton } from "@/components/action-button";
import { createTrainingProposal } from "@/features/training/actions";

export const metadata = { title: "Revisão do programa" };

export default async function RevisionRequest({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireHealthConsent();
  const sp = await searchParams;
  const motivo = typeof sp.motivo === "string" ? sp.motivo.slice(0, 300) : "";
  return (
    <>
      <PageHeader title="Revisar o programa" subtitle="A nova versão só vale depois que você aprovar. A versão atual fica guardada para comparação." />
      <div className="card flex flex-col gap-4">
        {motivo && <p><span className="text-muted">Motivo sugerido pelo coach:</span> {motivo}</p>}
        <ActionButton action={async () => { "use server"; return createTrainingProposal(motivo || undefined); }} label="Gerar proposta de revisão" pendingLabel="Gerando proposta…" />
      </div>
    </>
  );
}
