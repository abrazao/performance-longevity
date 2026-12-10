import { notFound } from "next/navigation";
import { requireHealthConsent } from "@/lib/dal";
import { Alert, PageHeader } from "@/components/ui";
import { ActionButton } from "@/components/action-button";
import { approveTrainingProgram, rejectTrainingProgram } from "@/features/training/actions";
import type { TrainingProposal } from "@/ai/schemas";

export const metadata = { title: "Proposta de programa" };
const PHASE: Record<string, string> = { adaptacao_calibracao: "Adaptação e calibração", desenvolvimento_tecnico: "Desenvolvimento técnico", hipertrofia: "Hipertrofia", forca: "Força", recuperacao: "Recuperação" };

export default async function ProposalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, userId } = await requireHealthConsent();
  const { data: prog } = await supabase.from("training_programs").select("*").eq("id", id).eq("user_id", userId).maybeSingle();
  if (!prog) notFound();
  const p = prog.content as TrainingProposal;
  const { data: names } = await supabase.from("exercises").select("slug, name_pt, name_en");
  const nm = new Map((names ?? []).map((n) => [n.slug, n]));
  const isPending = prog.status === "proposed";

  return (
    <>
      <PageHeader title={p.title} subtitle={`${PHASE[p.phase] ?? p.phase} · ${p.split} · versão ${prog.version}`} />
      <div className="flex flex-col gap-4">
        {!isPending && <Alert>Esta proposta está com status &quot;{prog.status}&quot;.</Alert>}
        <section className="card space-y-3">
          <h2 className="h2">Por que esta proposta</h2>
          <p>{p.rationale}</p>
          <p><strong>Impacto esperado:</strong> {p.expectedImpact}</p>
          <p><strong>Cuidados:</strong> {p.cautions}</p>
          <p><strong>Critério de progressão:</strong> {p.progressionCriteria}</p>
          {p.comparisonWithPrevious && <p><strong>Comparação com a versão anterior:</strong> {p.comparisonWithPrevious}</p>}
        </section>
        <section className="card">
          <h2 className="h2 mb-2">Evidências citadas</h2>
          {p.evidence.length ? (
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {p.evidence.map((e, i) => (
                <li key={i}>{e.title}{e.year ? ` (${e.year})` : ""}{e.doi ? <> · <a className="underline" href={`https://doi.org/${e.doi}`} target="_blank" rel="noreferrer">DOI {e.doi}</a></> : ""}{e.pmid ? <> · <a className="underline" href={`https://pubmed.ncbi.nlm.nih.gov/${e.pmid}/`} target="_blank" rel="noreferrer">PMID {e.pmid}</a></> : ""} · confiança {e.confidence}</li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">Nenhuma referência recuperada da base para esta proposta.</p>}
        </section>
        {p.days.map((d, i) => (
          <section key={i} className="card">
            <h2 className="h2 mb-2">{d.name}</h2>
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Exercício</th><th>Aquec.</th><th>Séries</th><th>Reps</th><th>RIR</th><th>Carga</th><th>Desc.</th></tr></thead>
                <tbody>
                  {d.exercises.map((e, j) => (
                    <tr key={j}>
                      <td><span className="font-semibold">{nm.get(e.exerciseSlug)?.name_pt ?? e.exerciseSlug}</span><span className="block text-xs text-muted">{nm.get(e.exerciseSlug)?.name_en}</span>{e.notes && <span className="block text-xs">{e.notes}</span>}</td>
                      <td>{e.warmupSets}</td><td>{e.workingSets}</td><td>{e.repMin}–{e.repMax}</td><td>{e.targetRir}</td>
                      <td>{e.plannedLoadKg === null ? "Calibrar" : `${e.plannedLoadKg} kg`}</td><td>{e.restSeconds}s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
        {isPending && (
          <div className="grid grid-cols-2 gap-3">
            <ActionButton action={async () => { "use server"; return rejectTrainingProgram(id); }} label="Recusar" className="btn-ghost" />
            <ActionButton action={async () => { "use server"; return approveTrainingProgram(id); }} label="Aprovar e ativar" />
          </div>
        )}
        <p className="text-xs text-muted">Gerado por {prog.model} · roteiro {prog.prompt_version}. Proposta educacional; não substitui acompanhamento profissional.</p>
      </div>
    </>
  );
}
