"use server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireHealthConsent } from "@/lib/dal";
import { loadUserState } from "@/features/user-state";
import { generateNutritionProposal, GenerationError } from "@/ai/generators";
import { audit, checkRateLimit } from "@/ai/usage";
import { normalizeCrn, NUTRITION_RULES_VERSION, shoppingList } from "@/domain/nutrition";

export type NutritionActionResult = { ok: boolean; error?: string; violations?: string[] };

export async function createNutritionProposal(): Promise<NutritionActionResult> {
  const { supabase, userId, consents } = await requireHealthConsent();
  if (!consents.has("ai_processing")) return { ok: false, error: "Autorize o processamento pelo modelo de IA em Conta → Privacidade." };
  const limit = await checkRateLimit(supabase, userId);
  if (!limit.ok) return { ok: false, error: "Limite diário de uso do modelo atingido." };
  const state = await loadUserState(supabase, userId);
  let gen;
  try {
    gen = await generateNutritionProposal(supabase, state);
  } catch (e) {
    if (e instanceof GenerationError) return { ok: false, error: e.message, violations: e.violations };
    return { ok: false, error: "O modelo de IA não respondeu. Verifique se o Ollama está rodando e tente novamente." };
  }
  const weekPattern = { training: state.availability?.weekdays?.length ?? 3, rest: Math.max(0, 5 - (state.availability?.weekdays?.length ?? 3)), weekend: 2, short_on_time: 0, restaurant: 0, travel: 0 };
  const list = shoppingList(gen.days, gen.foods, weekPattern);
  const { data: maxV } = await supabase.from("nutrition_plans").select("version").eq("user_id", userId).order("version", { ascending: false }).limit(1).maybeSingle();
  const { data: active } = await supabase.from("nutrition_plans").select("id").eq("user_id", userId).eq("status", "active").maybeSingle();
  await supabase.from("nutrition_plans").update({ status: "rejected" }).eq("user_id", userId).eq("status", "proposed");
  const { data: plan, error } = await supabase
    .from("nutrition_plans")
    .insert({
      user_id: userId,
      version: (maxV?.version ?? 0) + 1,
      status: "proposed",
      previous_id: active?.id ?? null,
      targets: { ...gen.targets, protein: state.protein, energyNote: state.energy?.note, rules: NUTRITION_RULES_VERSION },
      menu: { days: gen.days, restaurantTips: gen.proposal.restaurantTips, travelTips: gen.proposal.travelTips, warnings: gen.warnings },
      shopping_list: list,
      risk_flags: gen.riskFlags,
      requires_validation: gen.riskFlags.length > 0,
      rationale: gen.proposal.rationale,
      model: gen.model,
      prompt_version: gen.promptVersion,
    })
    .select("id")
    .single();
  if (error || !plan) return { ok: false, error: "Falha ao salvar o cardápio." };
  await audit(supabase, userId, "agent", "propose", "nutrition_plan", plan.id, { model: gen.model });
  redirect(`/nutricao/cardapio/${plan.id}`);
}

export async function acknowledgeAndApprove(planId: string, form: FormData): Promise<NutritionActionResult> {
  const { supabase, userId } = await requireHealthConsent();
  if (form.get("ack") !== "on") return { ok: false, error: "Confirme que leu o aviso educacional." };
  const id = z.string().uuid().parse(planId);
  await supabase.from("nutrition_plans").update({ educational_ack_at: new Date().toISOString() }).eq("id", id).eq("user_id", userId).eq("status", "proposed");
  const { error } = await supabase.rpc("approve_nutrition_plan", { p_plan_id: id });
  if (error) return { ok: false, error: "Não foi possível aprovar." };
  redirect("/nutricao");
}

export async function saveNutritionistValidation(planId: string, form: FormData): Promise<NutritionActionResult> {
  const { supabase, userId } = await requireHealthConsent();
  const name = String(form.get("name") ?? "").trim();
  const crn = normalizeCrn(String(form.get("crn") ?? ""));
  const date = String(form.get("date") ?? "");
  if (name.length < 3) return { ok: false, error: "Informe o nome do nutricionista." };
  if (!crn) return { ok: false, error: "CRN inválido. Use o formato CRN-3 12345." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(date) > new Date()) return { ok: false, error: "Data de validação inválida." };
  await supabase.from("nutrition_plans").update({ validated_by_name: name.slice(0, 120), validated_by_crn: crn, validated_at: date }).eq("id", planId).eq("user_id", userId);
  await audit(supabase, userId, "user", "nutritionist_validation", "nutrition_plan", planId, { crn });
  refresh();
  return { ok: true };
}

export async function logWater(ml: number) {
  const { supabase, userId } = await requireHealthConsent();
  const v = z.number().int().min(50).max(2000).parse(ml);
  await supabase.from("hydration_logs").insert({ user_id: userId, ml: v });
  refresh();
}

export async function logFood(form: FormData): Promise<NutritionActionResult> {
  const { supabase, userId } = await requireHealthConsent();
  const p = z.object({ foodId: z.string().min(1), grams: z.coerce.number().min(1).max(3000), meal: z.string().min(2).max(40) }).safeParse({ foodId: form.get("foodId"), grams: form.get("grams"), meal: form.get("meal") });
  if (!p.success) return { ok: false, error: "Dados inválidos." };
  await supabase.from("food_logs").insert({ user_id: userId, food_id: p.data.foodId, grams: p.data.grams, meal: p.data.meal });
  refresh();
  return { ok: true };
}
