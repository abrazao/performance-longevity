"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { requireHealthConsent } from "@/lib/dal";
import { BLOCKS, FORM_VERSION, blockStatus } from "./blocks";
import { CONDITIONS } from "@/domain/conditions";
import { evaluateParq, PARQ_QUESTIONS, PARQ_VERSION, type ParqAnswers } from "@/domain/safety";
import { audit } from "@/ai/usage";

const num = (v: unknown) => (v === "" || v === null || v === undefined ? null : Number(v));

/** Valida os campos do bloco pela definição do formulário (tipos, limites e opções). */
function sanitizeBlock(blockId: string, raw: Record<string, unknown>) {
  const block = BLOCKS.find((b) => b.id === blockId);
  if (!block) throw new Error("Bloco inválido");
  const out: Record<string, unknown> = {};
  for (const f of block.fields) {
    const v = raw[f.id];
    if (v === undefined || v === "" || v === null) continue;
    switch (f.type) {
      case "number":
      case "scale": {
        const n = Number(v);
        if (!Number.isFinite(n)) continue;
        if ((f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max)) throw new Error(`${f.label}: valor fora do intervalo.`);
        out[f.id] = n;
        break;
      }
      case "boolean":
        out[f.id] = v === true || v === "true" || v === "on";
        break;
      case "select":
        if (f.options?.some((o) => o.value === v)) out[f.id] = v;
        break;
      case "multiselect": {
        const arr = (Array.isArray(v) ? v : [v]).map(String).filter((x) => f.options?.some((o) => o.value === x));
        out[f.id] = arr;
        break;
      }
      case "date":
        if (/^\d{4}-\d{2}-\d{2}$/.test(String(v))) out[f.id] = String(v);
        break;
      default:
        out[f.id] = String(v).slice(0, 2000);
    }
  }
  return { block, values: out };
}

export async function saveAnamnesisBlock(blockId: string, raw: Record<string, unknown>): Promise<{ ok: true; status: string } | { ok: false; error: string }> {
  const { supabase, userId } = await requireHealthConsent();
  let block, values;
  try {
    ({ block, values } = sanitizeBlock(blockId, raw));
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  let { data: session } = await supabase.from("anamnesis_sessions").select("*").eq("user_id", userId).is("completed_at", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!session) {
    const { data: last } = await supabase.from("anamnesis_sessions").select("answers").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle();
    const ins = await supabase.from("anamnesis_sessions").insert({ user_id: userId, form_version: FORM_VERSION, answers: last?.answers ?? {} }).select().single();
    session = ins.data;
  }
  if (!session) return { ok: false, error: "Não foi possível salvar." };
  const answers = { ...(session.answers as Record<string, unknown>), [blockId]: values };
  const status = blockStatus(block, values);
  const block_status = { ...(session.block_status as Record<string, string>), [blockId]: status };
  await supabase.from("anamnesis_sessions").update({ answers, block_status }).eq("id", session.id).eq("user_id", userId);

  // Sincroniza tabelas estruturadas usadas pelos cálculos e pelas regras.
  if (blockId === "A") {
    await supabase.from("profiles").update({ display_name: values.display_name ?? null, birth_date: values.birth_date ?? null, sex: values.sex ?? null, height_cm: num(values.height_cm), activity_level: values.activity_level ?? null }).eq("id", userId);
  }
  if ((blockId === "A" && values.weight_kg) || blockId === "C") {
    const today = new Date().toISOString().slice(0, 10);
    const row: Record<string, unknown> = { user_id: userId, measured_at: today };
    if (blockId === "A") row.weight_kg = num(values.weight_kg);
    if (blockId === "C") for (const k of ["waist_cm", "abdomen_cm", "hip_cm", "chest_cm", "arm_cm", "thigh_cm", "calf_cm", "body_fat_pct", "lean_mass_kg"]) row[k] = num(values[k]);
    if (blockId === "C") row.method = values.measure_method ?? null;
    const { data: existing } = await supabase.from("body_measurements").select("id").eq("user_id", userId).eq("measured_at", today).maybeSingle();
    if (existing) await supabase.from("body_measurements").update(row).eq("id", existing.id).eq("user_id", userId);
    else await supabase.from("body_measurements").insert(row);
  }
  if (blockId === "D") {
    const codes = ((values.conditions as string[]) ?? []).filter((c) => c in CONDITIONS);
    await supabase.from("medical_conditions").update({ active: false }).eq("user_id", userId).eq("active", true);
    if (codes.length) await supabase.from("medical_conditions").insert(codes.map((code) => ({ user_id: userId, code })));
  }
  if (blockId === "E") {
    await supabase.from("medications").update({ active: false }).eq("user_id", userId).eq("active", true);
    const lines = String(values.medications ?? "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 30);
    const hr = values.beta_blocker === true;
    const hypo = values.hypoglycemia_risk === true;
    if (lines.length) await supabase.from("medications").insert(lines.map((name) => ({ user_id: userId, name: name.slice(0, 200), affects_heart_rate: hr, hypoglycemia_risk: hypo })));
    else if (hr || hypo) await supabase.from("medications").insert({ user_id: userId, name: "Não especificado", affects_heart_rate: hr, hypoglycemia_risk: hypo });
  }
  if (blockId === "K") {
    await supabase.from("user_equipment").upsert({ user_id: userId, location: values.location ?? null, equipment: (values.equipment as string[]) ?? [], updated_at: new Date().toISOString() });
    await supabase.from("training_availability").upsert({ user_id: userId, weekdays: ((values.weekdays as string[]) ?? []).map(Number), minutes_per_session: num(values.minutes_per_session), preferred_time: values.preferred_time ?? null, updated_at: new Date().toISOString() });
  }
  return { ok: true, status };
}

export async function completeAnamnesis(): Promise<{ ok: boolean; missing?: string[] }> {
  const { supabase, userId } = await requireHealthConsent();
  const { data: session } = await supabase.from("anamnesis_sessions").select("*").eq("user_id", userId).is("completed_at", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!session) return { ok: false, missing: ["Nenhum bloco preenchido"] };
  const answers = session.answers as Record<string, Record<string, unknown>>;
  const missing = BLOCKS.filter((b) => ["A", "B", "D", "E", "G", "K"].includes(b.id) && blockStatus(b, answers[b.id]) !== "done" && !(b.fields.every((f) => !f.required) && answers[b.id])).map((b) => `${b.id}. ${b.title}`);
  if (missing.length) return { ok: false, missing };
  await supabase.from("anamnesis_sessions").update({ completed_at: new Date().toISOString() }).eq("id", session.id).eq("user_id", userId);
  await supabase.from("profiles").update({ onboarding_completed_at: new Date().toISOString() }).eq("id", userId);
  await audit(supabase, userId, "user", "complete", "anamnesis", session.id);
  refresh();
  return { ok: true };
}

const parqSchema = z.object(Object.fromEntries(PARQ_QUESTIONS.map((q) => [q.id, z.enum(["sim", "nao"])])));

export async function submitParq(form: FormData): Promise<{ ok: boolean; clearance?: string; error?: string }> {
  const { supabase, userId } = await requireHealthConsent();
  const p = parqSchema.safeParse(Object.fromEntries(PARQ_QUESTIONS.map((q) => [q.id, form.get(q.id)])));
  if (!p.success) return { ok: false, error: "Responda todas as perguntas." };
  const answers = Object.fromEntries(Object.entries(p.data).map(([k, v]) => [k, v === "sim"])) as ParqAnswers;
  const r = evaluateParq(answers);
  await supabase.from("screening_results").insert({ user_id: userId, instrument: PARQ_VERSION, answers, any_yes: r.anyYes, clearance: r.clearance });
  if (r.anyYes) await supabase.from("safety_events").insert({ user_id: userId, source: "screening", flags: r.yesIds, action: "pending_medical_clearance" });
  refresh();
  return { ok: true, clearance: r.clearance };
}

/** Registro de liberação por profissional (nome + registro obrigatório). */
export async function registerProfessionalClearance(form: FormData): Promise<{ ok: boolean; error?: string }> {
  const { supabase, userId } = await requireHealthConsent();
  const name = String(form.get("professional_name") ?? "").trim();
  const registry = String(form.get("professional_registry") ?? "").trim().toUpperCase();
  const validUntil = String(form.get("valid_until") ?? "");
  if (name.length < 3 || !/^(CRM|CREF|CREFITO)[- ]?[A-Z0-9/ -]{3,20}$/.test(registry)) return { ok: false, error: "Informe o nome e o registro profissional (CRM, CREF ou CREFITO)." };
  const { data: last } = await supabase.from("screening_results").select("answers, any_yes").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!last) return { ok: false, error: "Faça a triagem primeiro." };
  await supabase.from("screening_results").insert({ user_id: userId, instrument: PARQ_VERSION, answers: last.answers, any_yes: last.any_yes, clearance: "cleared_by_professional", professional_name: name, professional_registry: registry, valid_until: /^\d{4}-\d{2}-\d{2}$/.test(validUntil) ? validUntil : null });
  await audit(supabase, userId, "user", "professional_clearance", "screening", undefined, { registry });
  refresh();
  return { ok: true };
}
