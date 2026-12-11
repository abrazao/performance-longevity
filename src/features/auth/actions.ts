"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const creds = z.object({ email: z.string().email(), password: z.string().min(8, "A senha precisa ter ao menos 8 caracteres.") });
export type AuthState = { error?: string; info?: string };

type SupabaseAuthError = { message: string; status?: number; code?: string; name?: string };

/** Traduz o erro do Supabase Auth numa mensagem útil, sem expor detalhes internos. */
function authErrorMessage(error: SupabaseAuthError, fallback: string): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (error.name === "AuthRetryableFetchError" || !error.status || /fetch failed|network/i.test(error.message)) {
    return /127\.0\.0\.1|localhost/.test(url)
      ? "Não foi possível falar com o Supabase: o .env.local aponta para o Supabase local (127.0.0.1). Para usar a nuvem, coloque a Project URL (https://SEU-PROJETO.supabase.co) em NEXT_PUBLIC_SUPABASE_URL e reinicie o npm run dev."
      : "Não foi possível falar com o Supabase. Confira a internet e a NEXT_PUBLIC_SUPABASE_URL no .env.local.";
  }
  switch (error.code) {
    case "user_already_exists":
    case "email_exists":
      return "Este e-mail já tem conta. Use Entrar.";
    case "weak_password":
      return "Senha fraca. Use ao menos 8 caracteres, misturando letras e números.";
    case "email_address_invalid":
      return "E-mail inválido.";
    case "signup_disabled":
    case "email_provider_disabled":
      return "O cadastro por e-mail está desativado no Supabase (Authentication → Sign In / Providers → Email).";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Muitas tentativas seguidas. Espere alguns minutos ou desative \"Confirm email\" no Supabase para testar.";
    case "email_not_confirmed":
      return "Confirme o e-mail pelo link enviado antes de entrar.";
    case "invalid_api_key":
    case "bad_jwt":
      return "Chave do Supabase inválida. Confira NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY no .env.local (Project Settings → API Keys).";
  }
  if (error.status === 401) return "Chave do Supabase inválida. Confira NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY no .env.local.";
  return fallback;
}

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const p = creds.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!p.success) return { error: p.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(p.data);
  if (error) return { error: authErrorMessage(error, "E-mail ou senha inválidos.") };
  redirect("/painel");
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const p = creds.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!p.success) return { error: p.error.issues[0].message };
  const supabase = await createClient();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const { data, error } = await supabase.auth.signUp({ ...p.data, options: { emailRedirectTo: `${origin}/auth/confirm` } });
  if (error) {
    console.error("[signUp]", error.status, error.code, error.message);
    return { error: authErrorMessage(error, "Não foi possível criar a conta. Tente de novo em instantes.") };
  }
  if (data.session) redirect("/consentimento");
  return { info: "Conta criada. Confirme pelo link enviado ao seu e-mail." };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
