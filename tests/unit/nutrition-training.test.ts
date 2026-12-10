import { describe, expect, it } from "vitest";
import { computeMenu, filterFoodsForUser, normalizeCrn, nutritionRiskFlags, shoppingList, validateMenu, type Food } from "@/domain/nutrition";
import { validateTrainingProposal, type CatalogExercise } from "@/domain/training";
import { contraindicationTagsFor } from "@/domain/conditions";
import { trainingProposalSchema } from "@/ai/schemas";

const food = (id: string, kcal: number, p: number, c: number, f: number, allergens: string[] = []): Food => ({
  id, name: id, source: "teste", state: "cozido", kcal, protein_g: p, carb_g: c, fat_g: f, fiber_g: 0,
  household_measure: null, household_grams: null, food_group: "x", allergens, verified_at: null,
});
const foods = new Map([
  ["arroz", food("arroz", 128, 2.5, 28.1, 0.2)],
  ["frango", food("frango", 159, 32, 0, 2.5)],
  ["leite", food("leite", 61, 2.9, 4.3, 3.2, ["lactose", "leite"])],
]);

describe("cardápio", () => {
  const day = (g: number) => ({
    label: "Treino", dayType: "training" as const,
    meals: ["Café", "Almoço", "Jantar"].map((name) => ({ name, items: [{ foodId: "arroz", grams: g }, { foodId: "frango", grams: 200 }] })),
  });
  it("calcula macros pela base", () => {
    const { days } = computeMenu([day(100)], foods);
    expect(days[0].meals[0].totals.kcal).toBe(446);
    expect(days[0].totals.protein_g).toBe(199.5);
  });
  it("aponta alimento inexistente", () => {
    expect(computeMenu([{ ...day(100), meals: [{ name: "x", items: [{ foodId: "pizza", grams: 100 }] }] }], foods).unknownFoods).toEqual(["pizza"]);
  });
  it("rejeita dia abaixo da TMB", () => {
    const { days } = computeMenu([day(10)], foods);
    const r = validateMenu(days, { targetKcal: 2400, bmr: 1600, tdee: 2400, proteinMinG: 130, proteinMaxG: 160 });
    expect(r.ok).toBe(false);
    expect(r.violations.join(" ")).toMatch(/TMB/);
  });
  it("filtra alergênicos antes do modelo", () => {
    expect(filterFoodsForUser([...foods.values()], { allergens: ["lactose"] }).map((f) => f.id)).toEqual(["arroz", "frango"]);
  });
  it("marca perfis de risco", () => {
    expect(nutritionRiskFlags({ conditions: ["kidney_disease"], weightKg: 80, heightCm: 175 })).toContain("Doença renal");
    expect(nutritionRiskFlags({ conditions: [], weightKg: 45, heightCm: 175 })).toContain("IMC abaixo de 18,5");
  });
  it("lista de compras semanal", () => {
    const { days } = computeMenu([day(100)], foods);
    expect(shoppingList(days, foods, { training: 4 }).find((i) => i.foodId === "arroz")?.grams).toBe(1200);
  });
  it("valida CRN", () => {
    expect(normalizeCrn("crn-3 12345")).toBe("CRN-3 12345");
    expect(normalizeCrn("12345")).toBeNull();
  });
});

describe("guardrails de treino", () => {
  const catalog = new Map<string, CatalogExercise>([
    ["leg-press", { slug: "leg-press", name_pt: "Leg press", primary_muscle: "quadriceps", secondary_muscles: [], equipment: ["leg_press"], load_type: "machine_stack", contraindication_tags: [] }],
    ["stiff", { slug: "stiff", name_pt: "Stiff", primary_muscle: "isquiotibiais", secondary_muscles: [], equipment: ["barbell"], load_type: "barbell_total", contraindication_tags: ["loaded_spinal_flexion"] }],
  ]);
  const ex = (slug: string, load: number | null = null, rir = 3) => ({ exerciseSlug: slug, warmupSets: 1, workingSets: 2, repMin: 10, repMax: 15, targetRir: rir, restSeconds: 90, cadence: null, plannedLoadKg: load, notes: null });
  const proposal = (exs: ReturnType<typeof ex>[], phase = "adaptacao_calibracao") =>
    trainingProposalSchema.parse({
      title: "Programa", phase, split: "Full Body", days: [{ name: "A", weekday: 1, exercises: exs }],
      rationale: "Fase inicial de adaptação.", expectedImpact: "Aprender técnica.", cautions: "Parar se houver dor.", progressionCriteria: "Progressão dupla.",
      comparisonWithPrevious: null, evidence: [],
    });
  const ctx = (over = {}) => ({
    catalog, restrictedSlugs: new Set<string>(), contraindicationTags: new Set<string>(), slugsWithLoadHistory: new Set<string>(),
    availableEquipment: null, clearance: "cleared" as const, maxDays: 3, ...over,
  });

  it("aceita proposta válida", () => expect(validateTrainingProposal(proposal([ex("leg-press"), ex("stiff")]), ctx()).ok).toBe(true));
  it("bloqueia contraindicação clínica (osteoporose)", () => {
    const r = validateTrainingProposal(proposal([ex("leg-press"), ex("stiff")]), ctx({ contraindicationTags: contraindicationTagsFor(["osteoporosis"]) }));
    expect(r.violations.join()).toMatch(/Stiff/);
  });
  it("bloqueia carga inicial inventada", () => {
    expect(validateTrainingProposal(proposal([ex("leg-press", 80), ex("stiff")]), ctx()).ok).toBe(false);
  });
  it("liberação pendente: só adaptação e RIR ≥ 3", () => {
    const r = validateTrainingProposal(proposal([ex("leg-press", null, 1), ex("stiff")], "hipertrofia"), ctx({ clearance: "pending_medical" }));
    expect(r.violations.length).toBeGreaterThanOrEqual(2);
  });
  it("sem triagem: nada é gerado", () => {
    expect(validateTrainingProposal(proposal([ex("leg-press"), ex("stiff")]), ctx({ clearance: null })).ok).toBe(false);
  });
  it("schema rejeita repMax < repMin", () => {
    expect(() => proposal([{ ...ex("leg-press"), repMin: 12, repMax: 8 }, ex("stiff")])).toThrow();
  });
});
