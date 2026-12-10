import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Cliente com chave secreta: ignora a RLS. Usado apenas para exclusão de conta.
 * Nunca importar em código que roda no navegador.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY não configurada");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false } });
}
