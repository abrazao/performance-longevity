import "server-only";
import { generateText, Output } from "ai";
import type { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getModel } from "./provider";
import { buildInstructions, PROMPT_VERSION, type ModuleName } from "./prompts";
import { nutritionProposalSchema, trainingProposalSchema, type NutritionProposal, type TrainingProposal } from "./schemas";
import { recordUsage } from "./usage";
import { validateTrainingProposal, type CatalogExercise } from "@/domain/training";
import { computeMenu, filterFoodsForUser, nutritionRiskFlags, validateMenu, type ComputedDay, type Food } from "@/domain/nutrition";
import { findForbiddenContent } from "@/domain/safety";
import { modelSafeSummary, type UserState } from "@/features/user-state";

const MAX_ATTEMPTS = 3;

export class GenerationError extends Error {
  constructor(message: string, public readonly violations: string[] = []) {
    super(message);
  }
}

async function structured<T>(opts: {
  supabase: SupabaseClient;
  userId: string;
  route: string;
  modules: ModuleName[];
  schema: z.ZodType<T>;
  prompt: string;
}): Promise<{ output: T; model: string }> {
  const { model, id, provider } = getModel("smart");
  const started = Date.now();
  try {
    const res = await generateText({
      model,
      instructions: buildInstructions(opts.modules),
      output: Output.object({ schema: opts.schema }),
      prompt: opts.prompt,
      temperature: 0.3,
      maxRetries: 1,
    });
    await recordUsage(opts.supabase, { userId: opts.userId, route: opts.route, provider, model: id, inputTokens: res.usage.inputTokens, outputTokens: res.usage.outputTokens, durationMs: Date.now() - started, ok: true });
    return { output: res.output as T, model: id };
  } catch (e) {
    await recordUsage(opts.supabase, { userId: opts.userId, route: opts.route, provider, model: id, durationMs: Date.now() - started, ok: false });
    throw e;
  }
}

// ---------------------------------------------------------------------------
// Treino
// ---------------------------------------------------------------------------
export async function generateTrainingProposal(supabase: SupabaseClient, state: UserState, revisionReason?: string) {
  if (state.intensity === "none") throw new GenerationError("Faça a triagem PAR-Q+ antes de gerar um programa.");
  if (state.todayCheckin?.color === "red") throw new GenerationError("Hoje há sinal de alerta registrado. Nenhum programa novo é gerado até um check-in sem sinais.");
  if (state.gate.status === "needs_medical_clearance") throw new GenerationError("Treino suspenso após sinal de alerta. Registre a liberação médica em Liberação profissional para voltar ao plano.");

  const { data: exRows } = await supabase.from("exercises").select("slug, name_pt, primary_muscle, secondary_muscles, equipment, load_type, contraindication_tags");
  const catalog = new Map<string, CatalogExercise>((exRows ?? []).map((e) => [e.slug, e as CatalogExercise]));
  const restricted = new Set(state.restrictions.map((r) => r.exercise_slug as string));
  const eq = state.equipment?.location === "gym" || !state.equipment ? null : new Set<string>(state.equipment.equipment ?? []);
  // Filtra ANTES do modelo: só exercícios permitidos entram no prompt.
  const allowed = [...catalog.values()].filter(
    (e) =>
      !restricted.has(e.slug) &&
      !e.contraindication_tags.some((t) => state.contraindicationTags.has(t)) &&
      (!eq || e.equipment.length === 0 || e.equipment.some((q) => eq.has(q))),
  );

  const previous = state.activeProgram
    ? await supabase.from("training_programs").select("version, title, phase, content").eq("id", state.activeProgram.id).maybeSingle()
    : null;

  const maxDays = state.availability?.weekdays?.length || null;
  let feedback = "";
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const prompt = [
      "Tarefa: elaborar uma proposta individualizada de programa de treinamento de força no formato estruturado.",
      revisionReason ? `Motivo da revisão solicitada: ${revisionReason.slice(0, 300)}` : "",
      "Perfil do usuário (dados do sistema):",
      JSON.stringify(modelSafeSummary(state)),
      `Intensidade permitida pelo sistema: ${state.intensity}. ${state.intensity === "adaptation_low" ? "Liberação médica pendente: fase obrigatória 'adaptacao_calibracao', RIR ≥ 3, no máximo 3 séries efetivas por exercício." : ""}${state.professionalRestrictions ? ` Restrições indicadas pelo profissional que liberou (obrigatórias): ${state.professionalRestrictions.slice(0, 600)}` : ""}`,
      maxDays ? `Use no máximo ${maxDays} dias por semana, nos dias disponíveis informados.` : "",
      `Exercícios permitidos (use somente estes slugs): ${JSON.stringify(allowed.map((e) => ({ slug: e.slug, nome: e.name_pt, musculo: e.primary_muscle, carga: e.load_type })))}`,
      `Exercícios com histórico de carga do usuário: ${JSON.stringify([...state.slugsWithLoadHistory])}. Para os demais, plannedLoadKg deve ser null (o app conduz sessão de calibração).`,
      previous?.data ? `Programa anterior (versão ${previous.data.version}) para comparação: ${JSON.stringify(previous.data.content).slice(0, 4000)}` : "Não há programa anterior.",
      "Em evidence, inclua somente referências que você recebeu do sistema; se nenhuma foi fornecida, deixe a lista vazia.",
      feedback,
    ]
      .filter(Boolean)
      .join("\n\n");

    let out: { output: TrainingProposal; model: string };
    try {
      out = await structured<TrainingProposal>({ supabase, userId: state.userId, route: "training_proposal", modules: ["strength", "anamnesis", ...(state.conditionCodes.length ? (["clinical"] as ModuleName[]) : [])], schema: trainingProposalSchema, prompt });
    } catch {
      feedback = "A resposta anterior não seguiu o schema. Responda somente com o objeto JSON válido.";
      continue;
    }
    const parsed = trainingProposalSchema.safeParse(out.output);
    if (!parsed.success) {
      feedback = `A resposta anterior foi rejeitada pelo schema: ${parsed.error.issues.slice(0, 5).map((i) => i.message).join("; ")}`;
      continue;
    }
    const guard = validateTrainingProposal(parsed.data, {
      catalog,
      restrictedSlugs: restricted,
      contraindicationTags: state.contraindicationTags,
      slugsWithLoadHistory: state.slugsWithLoadHistory,
      availableEquipment: eq,
      clearance: state.clearance,
      maxDays,
    });
    const forbidden = findForbiddenContent(JSON.stringify(parsed.data));
    if (guard.ok && forbidden.length === 0) return { proposal: parsed.data, model: out.model, promptVersion: PROMPT_VERSION, catalog };
    feedback = `A proposta anterior foi rejeitada pelas regras de segurança do sistema. Corrija: ${[...guard.violations, ...forbidden.map((f) => `conteúdo proibido: ${f}`)].join(" | ")}`;
    if (attempt === MAX_ATTEMPTS) throw new GenerationError("A proposta gerada não passou nas regras de segurança.", guard.violations);
  }
  throw new GenerationError("O modelo não gerou uma proposta válida. Tente novamente.");
}

// ---------------------------------------------------------------------------
// Cardápio
// ---------------------------------------------------------------------------
export async function generateNutritionProposal(supabase: SupabaseClient, state: UserState) {
  if (!state.energy || !state.weightKg || !state.profile?.height_cm) throw new GenerationError("Complete os blocos A, B e I da anamnese para calcular as metas.");
  const { data: foodRows } = await supabase.from("foods").select("*");
  const allergens = (state.answers.I?.allergens as string[] | undefined) ?? [];
  const pattern = state.answers.I?.dietary_pattern as string | undefined;
  let pool = filterFoodsForUser((foodRows ?? []) as Food[], { allergens });
  if (pattern === "vegetarian") pool = pool.filter((f) => !["carnes", "peixes"].includes(f.food_group));
  if (pattern === "vegan") pool = pool.filter((f) => !["carnes", "peixes", "ovos", "laticinios"].includes(f.food_group) && f.id !== "whey-protein");
  const foods = new Map(pool.map((f) => [f.id, f]));

  const targets = {
    targetKcal: state.energy.targetKcal,
    bmr: state.energy.bmr,
    tdee: state.energy.tdee,
    proteinMinG: state.protein?.kind === "range" ? state.protein.minG : null,
    proteinMaxG: state.protein?.kind === "range" ? state.protein.maxG : null,
  };
  const riskFlags = nutritionRiskFlags({ conditions: state.conditionCodes, weightKg: state.weightKg, heightCm: Number(state.profile.height_cm) });

  let feedback = "";
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const prompt = [
      "Tarefa: montar um cardápio semanal educacional no formato estruturado, com dias-modelo: treino, descanso, fim de semana e dia de pouco tempo.",
      "Perfil (dados do sistema):",
      JSON.stringify(modelSafeSummary(state)),
      `Alimentação habitual (bloco I): ${JSON.stringify({ refeicoes: state.answers.I?.meals_per_day, horarios: state.answers.I?.meal_times, habitos: String(state.answers.I?.usual_foods ?? "").slice(0, 300), nao_come: String(state.answers.I?.dislikes ?? "").slice(0, 200), orcamento: state.answers.I?.budget, cozinhar: state.answers.I?.cooking })}`,
      `Metas calculadas pelo sistema (não recalcule): ${JSON.stringify(targets)}. ${state.protein?.kind === "withheld" ? state.protein.reason + " Não defina meta proteica elevada." : ""}`,
      `Alimentos permitidos (use somente estes ids; valores por 100 g, peso no estado indicado): ${JSON.stringify(pool.map((f) => ({ id: f.id, nome: f.name, estado: f.state, kcal: f.kcal, p: f.protein_g, c: f.carb_g, g: f.fat_g, medida: f.household_measure, g_medida: f.household_grams })))}`,
      "O sistema recalcula kcal e macros pela base. Ajuste as gramas para que cada dia fique perto da meta de energia e dentro da faixa de proteína. Distribua a proteína entre as refeições.",
      feedback,
    ]
      .filter(Boolean)
      .join("\n\n");

    let out: { output: NutritionProposal; model: string };
    try {
      out = await structured<NutritionProposal>({ supabase, userId: state.userId, route: "nutrition_proposal", modules: ["nutrition"], schema: nutritionProposalSchema, prompt });
    } catch {
      feedback = "A resposta anterior não seguiu o schema. Responda somente com o objeto JSON válido.";
      continue;
    }
    const parsed = nutritionProposalSchema.safeParse(out.output);
    if (!parsed.success) {
      feedback = `Rejeitada pelo schema: ${parsed.error.issues.slice(0, 5).map((i) => i.message).join("; ")}`;
      continue;
    }
    const { days, unknownFoods } = computeMenu(parsed.data.days, foods);
    const guard = validateMenu(days, targets);
    const violations = [...guard.violations, ...unknownFoods.map((f) => `Alimento fora da lista permitida: ${f}`)];
    const forbidden = findForbiddenContent(JSON.stringify(parsed.data));
    if (violations.length === 0 && forbidden.length === 0) {
      return { proposal: parsed.data, days: days as ComputedDay[], foods, targets, riskFlags, warnings: guard.warnings, model: out.model, promptVersion: PROMPT_VERSION };
    }
    feedback = `O cardápio anterior foi rejeitado pelas regras do sistema. Corrija: ${[...violations, ...forbidden].join(" | ")}`;
    if (attempt === MAX_ATTEMPTS) throw new GenerationError("O cardápio gerado não passou nos limites de segurança.", violations);
  }
  throw new GenerationError("O modelo não gerou um cardápio válido. Tente novamente.");
}
