"use server";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { requireUser, CONSENT_TERM_VERSION } from "@/lib/dal";
import { audit } from "@/ai/usage";

const PURPOSES = ["health_data", "ai_processing", "photos"] as const;

/** Consentimento específico e destacado por finalidade (LGPD art. 11). */
export async function grantConsents(form: FormData) {
  const { supabase, userId } = await requireUser();
  if (form.get("health_data") !== "on") redirect("/consentimento?erro=saude");
  const chosen = PURPOSES.filter((p) => form.get(p) === "on");
  const { data: existing } = await supabase.from("user_consents").select("purpose").eq("user_id", userId).is("revoked_at", null);
  const have = new Set((existing ?? []).map((e) => e.purpose));
  const rows = chosen.filter((p) => !have.has(p)).map((purpose) => ({ user_id: userId, purpose, term_version: CONSENT_TERM_VERSION }));
  if (rows.length) await supabase.from("user_consents").insert(rows);
  await audit(supabase, userId, "user", "grant", "consent", undefined, { purposes: chosen, term: CONSENT_TERM_VERSION });
  redirect("/anamnese");
}

export async function setConsent(purpose: (typeof PURPOSES)[number], granted: boolean) {
  const { supabase, userId } = await requireUser();
  if (!PURPOSES.includes(purpose)) throw new Error("Finalidade inválida");
  if (granted) {
    await supabase.from("user_consents").insert({ user_id: userId, purpose, term_version: CONSENT_TERM_VERSION });
  } else {
    await supabase.from("user_consents").update({ revoked_at: new Date().toISOString() }).eq("user_id", userId).eq("purpose", purpose).is("revoked_at", null);
  }
  await audit(supabase, userId, "user", granted ? "grant" : "revoke", "consent", purpose);
  refresh();
}
