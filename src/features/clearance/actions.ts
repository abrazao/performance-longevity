"use server";
import { refresh } from "next/cache";
import { requireHealthConsent } from "@/lib/dal";
import { loadUserState } from "@/features/user-state";
import { validateClearanceInput } from "@/domain/clearance";
import { audit } from "@/ai/usage";

const CLEARANCE_BUCKET = "medical-documents";

/**
 * Registro da liberação profissional. Só esta ação (disparada pelo usuário na tela) destrava o treino;
 * o escopo e as exigências vêm do estado calculado no servidor, nunca do cliente ou do modelo.
 */
export async function registerMedicalClearance(form: FormData): Promise<{ ok: boolean; error?: string }> {
  const { supabase, userId } = await requireHealthConsent();
  const state = await loadUserState(supabase, userId);
  const gate = state.gate;
  const today = new Date().toISOString().slice(0, 10);

  const requiresMedical = gate.status === "needs_medical_clearance";
  const scope = requiresMedical ? "red_flag" : "screening";
  if (gate.status === "emergency_today") {
    return { ok: false, error: "O check-in de hoje registrou sinal de alerta. Com sintomas agora, procure atendimento (SAMU 192). Depois da avaliação, refaça o check-in de hoje e registre a liberação." };
  }
  if (!requiresMedical && gate.status !== "pending_screening_clearance") return { ok: false, error: "Não há liberação pendente no momento." };

  const input = {
    professionalName: String(form.get("professional_name") ?? "").trim().slice(0, 120),
    registry: String(form.get("professional_registry") ?? "").trim().toUpperCase(),
    evaluatedOn: String(form.get("evaluated_on") ?? ""),
    validUntil: String(form.get("valid_until") ?? "") || null,
    acknowledged: form.get("acknowledged") === "on",
  };
  const pendingSince = requiresMedical ? gate.pendingSince : (state.screening?.created_at ?? null);
  const err = validateClearanceInput(input, { today, requiresMedical, pendingSince });
  if (err) return { ok: false, error: err };

  // Documento (opcional): enviado antes pelo navegador ao bucket privado, na pasta do próprio usuário.
  let documentPath: string | null = null;
  const rawPath = String(form.get("document_path") ?? "").trim();
  if (rawPath) {
    const [folder, file, ...rest] = rawPath.split("/");
    if (folder !== userId || !file || rest.length || !/^[\w-]+\.(pdf|jpg|jpeg|png)$/i.test(file)) return { ok: false, error: "Documento inválido." };
    const { data: found } = await supabase.storage.from(CLEARANCE_BUCKET).list(userId, { search: file, limit: 1 });
    if (!found?.some((f) => f.name === file)) return { ok: false, error: "O documento não foi encontrado. Envie de novo." };
    documentPath = rawPath;
  }

  const restrictions = String(form.get("restrictions") ?? "").trim().slice(0, 600) || null;
  const { data, error } = await supabase
    .from("medical_clearances")
    .insert({
      user_id: userId,
      scope,
      related_event_at: pendingSince,
      professional_name: input.professionalName,
      professional_registry: input.registry,
      evaluated_on: input.evaluatedOn,
      valid_until: input.validUntil,
      restrictions,
      document_path: documentPath,
      acknowledged: true,
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Não foi possível registrar a liberação." };

  await audit(supabase, userId, "user", "register_medical_clearance", "medical_clearance", data.id, {
    scope,
    registry_type: input.registry.match(/^(CRM|CREFITO|CREF)/)?.[1] ?? null,
    evaluated_on: input.evaluatedOn,
    valid_until: input.validUntil,
    flags: requiresMedical ? gate.pendingFlags : undefined,
    has_document: Boolean(documentPath),
    has_restrictions: Boolean(restrictions),
  });
  refresh();
  return { ok: true };
}

/** Link temporário (5 min) para o próprio usuário ver o documento enviado. */
export async function clearanceDocumentUrl(clearanceId: string): Promise<string | null> {
  const { supabase, userId } = await requireHealthConsent();
  const { data } = await supabase.from("medical_clearances").select("document_path").eq("id", clearanceId).eq("user_id", userId).maybeSingle();
  if (!data?.document_path) return null;
  const { data: signed } = await supabase.storage.from(CLEARANCE_BUCKET).createSignedUrl(data.document_path, 300);
  return signed?.signedUrl ?? null;
}
