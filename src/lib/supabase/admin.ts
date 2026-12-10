import "server-only";
import { createClient } from "@supabase/supabase-js";
import { MissingEnvError, supabaseConfig } from "./config";

/**
 * Cliente com chave secreta: ignora a RLS. Usado apenas para exclusão de conta.
 * Nunca importar em código que roda no navegador.
 */
export function createAdminClient() {
  const { url } = supabaseConfig();
  const key = process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!key) throw new MissingEnvError(["SUPABASE_SECRET_KEY"]);
  return createClient(url, key, { auth: { persistSession: false } });
}
