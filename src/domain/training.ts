/** Guardrails de saída para propostas de treino: o código valida o que o modelo propôs antes de gravar. */
import type { TrainingProposal } from "@/ai/schemas";
import type { Clearance } from "./safety";
import { allowedIntensity } from "./safety";

export type CatalogExercise = {
  slug: string;
  name_pt: string;
  primary_muscle: string;
  secondary_muscles: string[];
  equipment: string[];
  load_type: string;
  contraindication_tags: string[];
};

export type TrainingGuardContext = {
  catalog: Map<string, CatalogExercise>;
  restrictedSlugs: Set<string>;
  contraindicationTags: Set<string>;
  slugsWithLoadHistory: Set<string>;
  availableEquipment: Set<string> | null; // null = academia completa
  clearance: Clearance | null;
  maxDays: number | null;
};

export function validateTrainingProposal(p: TrainingProposal, ctx: TrainingGuardContext): { ok: boolean; violations: string[] } {
  const v: string[] = [];
  const intensity = allowedIntensity(ctx.clearance);
  if (intensity === "none") v.push("Triagem PAR-Q+ não realizada: nenhum programa pode ser gerado.");
  if (ctx.maxDays !== null && p.days.length > ctx.maxDays) v.push(`Programa com ${p.days.length} dias, acima da disponibilidade (${ctx.maxDays}).`);
  if (intensity === "adaptation_low" && p.phase !== "adaptacao_calibracao") v.push("Liberação médica pendente: só a fase de adaptação e calibração é permitida.");

  for (const d of p.days) {
    for (const e of d.exercises) {
      const ex = ctx.catalog.get(e.exerciseSlug);
      if (!ex) {
        v.push(`Exercício desconhecido: ${e.exerciseSlug}.`);
        continue;
      }
      if (ctx.restrictedSlugs.has(e.exerciseSlug)) v.push(`${ex.name_pt} está suspenso para este usuário.`);
      const bad = ex.contraindication_tags.filter((t) => ctx.contraindicationTags.has(t));
      if (bad.length) v.push(`${ex.name_pt} é contraindicado pelo perfil clínico (${bad.join(", ")}).`);
      if (ctx.availableEquipment && ex.equipment.length && !ex.equipment.some((q) => ctx.availableEquipment!.has(q)))
        v.push(`${ex.name_pt} exige equipamento indisponível (${ex.equipment.join(", ")}).`);
      if (e.plannedLoadKg !== null && !ctx.slugsWithLoadHistory.has(e.exerciseSlug))
        v.push(`${ex.name_pt}: carga inicial sem histórico. Use null para sessão de calibração.`);
      if (intensity === "adaptation_low") {
        if (e.targetRir < 3) v.push(`${ex.name_pt}: com liberação pendente, RIR alvo deve ser ≥ 3.`);
        if (e.workingSets > 3) v.push(`${ex.name_pt}: com liberação pendente, no máximo 3 séries efetivas.`);
      }
    }
  }
  return { ok: v.length === 0, violations: v };
}
