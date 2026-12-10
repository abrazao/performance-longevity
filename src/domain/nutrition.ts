/**
 * Nutrição: salvaguardas em código para os cardápios do MVP.
 * O modelo escolhe alimentos e porções; o código calcula kcal e macros pela base de alimentos,
 * aplica filtros de alergia e limites, e marca perfis de risco para validação profissional.
 */
import { CONDITIONS, type ConditionCode } from "./conditions";
import { bmi } from "./calculations";

export const EDUCATIONAL_NOTICE =
  "Proposta educacional gerada por software. Não substitui avaliação e prescrição dietética por nutricionista (Lei 8.234/1991). Leve este plano a um nutricionista para validação.";
export const NUTRITION_RULES_VERSION = "nutrition-guard-v1";

export type Food = {
  id: string;
  name: string;
  source: string;
  state: string;
  kcal: number;
  protein_g: number;
  carb_g: number;
  fat_g: number;
  fiber_g: number | null;
  household_measure: string | null;
  household_grams: number | null;
  food_group: string;
  allergens: string[];
  verified_at: string | null;
};

export type MenuItem = { foodId: string; grams: number; householdMeasure?: string };
export type Meal = { name: string; time?: string; items: MenuItem[]; substitutions?: string[]; preparation?: string };
export type MenuDay = { label: string; dayType: "training" | "rest" | "weekend" | "short_on_time" | "restaurant" | "travel"; meals: Meal[] };

export type Macros = { kcal: number; protein_g: number; carb_g: number; fat_g: number; fiber_g: number };

const r1 = (n: number) => Math.round(n * 10) / 10;

export function macrosForItem(item: MenuItem, food: Food): Macros {
  const f = item.grams / 100;
  return {
    kcal: r1(food.kcal * f),
    protein_g: r1(food.protein_g * f),
    carb_g: r1(food.carb_g * f),
    fat_g: r1(food.fat_g * f),
    fiber_g: r1((food.fiber_g ?? 0) * f),
  };
}

const sum = (a: Macros, b: Macros): Macros => ({
  kcal: r1(a.kcal + b.kcal),
  protein_g: r1(a.protein_g + b.protein_g),
  carb_g: r1(a.carb_g + b.carb_g),
  fat_g: r1(a.fat_g + b.fat_g),
  fiber_g: r1(a.fiber_g + b.fiber_g),
});
const ZERO: Macros = { kcal: 0, protein_g: 0, carb_g: 0, fat_g: 0, fiber_g: 0 };

export type ComputedMeal = Meal & { totals: Macros; itemsDetailed: (MenuItem & Macros & { name: string; state: string })[] };
export type ComputedDay = Omit<MenuDay, "meals"> & { totals: Macros; meals: ComputedMeal[] };

/** Recalcula todos os valores a partir da base. Item com alimento desconhecido gera erro (o modelo não pode inventar alimentos). */
export function computeMenu(days: MenuDay[], foods: Map<string, Food>): { days: ComputedDay[]; unknownFoods: string[] } {
  const unknownFoods: string[] = [];
  const out = days.map((d) => {
    const meals = d.meals.map((m) => {
      const itemsDetailed = m.items.flatMap((it) => {
        const food = foods.get(it.foodId);
        if (!food) {
          unknownFoods.push(it.foodId);
          return [];
        }
        return [{ ...it, ...macrosForItem(it, food), name: food.name, state: food.state }];
      });
      const totals = itemsDetailed.reduce<Macros>((a, i) => sum(a, i), ZERO);
      return { ...m, itemsDetailed, totals };
    });
    return { ...d, meals, totals: meals.reduce<Macros>((a, m) => sum(a, m.totals), ZERO) };
  });
  return { days: out, unknownFoods: [...new Set(unknownFoods)] };
}

export type NutritionTargets = {
  targetKcal: number;
  bmr: number;
  tdee: number;
  proteinMinG: number | null;
  proteinMaxG: number | null;
};

export type GuardResult = { ok: boolean; violations: string[]; warnings: string[] };

/** Limites rígidos: energia ≥ TMB, déficit ≤ 20% do GET, superávit ≤ 20%, proteína na faixa (quando há faixa), dia com ao menos 3 refeições. */
export function validateMenu(days: ComputedDay[], t: NutritionTargets): GuardResult {
  const violations: string[] = [];
  const warnings: string[] = [];
  if (days.length === 0) violations.push("Cardápio vazio.");
  for (const d of days) {
    const k = d.totals.kcal;
    if (k < t.bmr) violations.push(`${d.label}: ${k} kcal abaixo da TMB estimada (${t.bmr} kcal).`);
    if (k < t.tdee * 0.8) violations.push(`${d.label}: déficit acima de 20% do gasto estimado.`);
    if (k > t.tdee * 1.2) violations.push(`${d.label}: superávit acima de 20% do gasto estimado.`);
    if (Math.abs(k - t.targetKcal) / t.targetKcal > 0.1) warnings.push(`${d.label}: ${k} kcal, mais de 10% distante da meta de ${t.targetKcal} kcal.`);
    if (t.proteinMinG !== null && t.proteinMaxG !== null) {
      if (d.totals.protein_g < t.proteinMinG * 0.9) violations.push(`${d.label}: proteína ${d.totals.protein_g} g abaixo da faixa (${t.proteinMinG}–${t.proteinMaxG} g).`);
      if (d.totals.protein_g > t.proteinMaxG * 1.15) violations.push(`${d.label}: proteína ${d.totals.protein_g} g acima da faixa.`);
    }
    if (d.meals.length < 3) violations.push(`${d.label}: menos de 3 refeições (sem jejuns prolongados no MVP).`);
    for (const m of d.meals) for (const i of m.items) if (i.grams <= 0 || i.grams > 1000) violations.push(`${d.label}/${m.name}: porção inválida (${i.grams} g).`);
  }
  return { ok: violations.length === 0, violations, warnings };
}

/** Remove da base, antes do modelo, os alimentos incompatíveis com alergias e intolerâncias. */
export function filterFoodsForUser(foods: Food[], avoid: { allergens: string[]; excludedFoodIds?: string[] }): Food[] {
  const a = new Set(avoid.allergens.map((x) => x.toLowerCase()));
  const ex = new Set(avoid.excludedFoodIds ?? []);
  return foods.filter((f) => !ex.has(f.id) && !f.allergens.some((al) => a.has(al.toLowerCase())));
}

/** Perfis de risco: o cardápio é gerado, mas sai marcado como "requer validação profissional". */
export function nutritionRiskFlags(p: { conditions: string[]; weightKg: number; heightCm: number }): string[] {
  const flags: string[] = [];
  for (const c of p.conditions) {
    const def = CONDITIONS[c as ConditionCode];
    if (def?.nutritionRisk) flags.push(def.label);
  }
  if (bmi(p.weightKg, p.heightCm) < 18.5) flags.push("IMC abaixo de 18,5");
  return flags;
}

/** Lista de compras semanal: soma gramas por alimento (7 dias, repetindo os dias-modelo conforme a semana). */
export function shoppingList(days: ComputedDay[], foods: Map<string, Food>, weekPattern: Record<string, number>): { foodId: string; name: string; grams: number; state: string }[] {
  const totals = new Map<string, number>();
  for (const d of days) {
    const times = weekPattern[d.dayType] ?? 0;
    for (const m of d.meals) for (const i of m.items) totals.set(i.foodId, (totals.get(i.foodId) ?? 0) + i.grams * times);
  }
  return [...totals.entries()]
    .filter(([, g]) => g > 0)
    .map(([id, grams]) => ({ foodId: id, name: foods.get(id)?.name ?? id, state: foods.get(id)?.state ?? "", grams: Math.ceil(grams / 50) * 50 }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

/** CRN: formato "CRN-3 12345", "CRN3/12345" ou "CRN-10 1234/P". */
export const CRN_REGEX = /^CRN-?[0-9]{1,2}[ /-]*[0-9]{3,6}(\/[A-Z]{1,2})?$/;
export function normalizeCrn(input: string): string | null {
  const s = input.trim().toUpperCase().replace(/\s+/g, " ");
  return CRN_REGEX.test(s) ? s : null;
}
