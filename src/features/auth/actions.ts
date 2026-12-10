"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const creds = z.object({ email: z.string().email(), password: z.string().min(8, "A senha precisa ter ao menos 8 caracteres.") });
export type AuthState = { error?: string; info?: string };

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const p = creds.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!p.success) return { error: p.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(p.data);
  if (error) return { error: "E-mail ou senha inválidos." };
  redirect("/painel");
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const p = creds.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!p.success) return { error: p.error.issues[0].message };
  const supabase = await createClient();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const { data, error } = await supabase.auth.signUp({ ...p.data, options: { emailRedirectTo: `${origin}/auth/confirm` } });
  if (error) return { error: "Não foi possível criar a conta. Tente outro e-mail." };
  if (data.session) redirect("/consentimento");
  return { info: "Conta criada. Confirme pelo link enviado ao seu e-mail." };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
