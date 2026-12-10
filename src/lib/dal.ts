import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";

/** Camada de acesso a dados: identifica o usuário pela sessão verificada. O user_id nunca vem do cliente nem do modelo. */
export const requireUser = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) redirect("/login");
  return { supabase, userId: data.claims.sub as string, email: (data.claims.email as string | undefined) ?? null };
});

/** Para Route Handlers: retorna null em vez de redirecionar. */
export async function getUserForApi() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return null;
  return { supabase, userId: data.claims.sub as string };
}

export const CONSENT_TERM_VERSION = "termo-v1-2026-12";

export async function getActiveConsents(userId: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("user_consents").select("purpose").eq("user_id", userId).is("revoked_at", null);
  return new Set((data ?? []).map((c) => c.purpose as string));
}

/** Páginas com dados de saúde exigem o consentimento específico (LGPD art. 11). */
export async function requireHealthConsent() {
  const u = await requireUser();
  const consents = await getActiveConsents(u.userId);
  if (!consents.has("health_data")) redirect("/consentimento");
  return { ...u, consents };
}
