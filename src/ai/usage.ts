import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/** Limite diário de chamadas ao modelo por usuário (controle de custo/carga, mesmo com modelo local). */
export async function checkRateLimit(supabase: SupabaseClient, userId: string): Promise<{ ok: boolean; used: number; limit: number }> {
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await supabase.from("ai_usage").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", since);
  const used = count ?? 0;
  return { ok: used < env.AI_DAILY_CALL_LIMIT, used, limit: env.AI_DAILY_CALL_LIMIT };
}

export async function recordUsage(
  supabase: SupabaseClient,
  u: { userId: string; route: string; provider: string; model: string; inputTokens?: number; outputTokens?: number; durationMs: number; ok: boolean },
) {
  // Sem conteúdo clínico no registro: só metadados.
  await supabase.from("ai_usage").insert({
    user_id: u.userId,
    route: u.route,
    provider: u.provider,
    model: u.model,
    input_tokens: u.inputTokens ?? null,
    output_tokens: u.outputTokens ?? null,
    duration_ms: u.durationMs,
    ok: u.ok,
  });
}

export async function audit(supabase: SupabaseClient, userId: string, actor: "user" | "agent" | "system", action: string, entity: string, entityId?: string, details?: Record<string, unknown>) {
  await supabase.from("audit_log").insert({ user_id: userId, actor, action, entity, entity_id: entityId ?? null, details: details ?? null });
}
