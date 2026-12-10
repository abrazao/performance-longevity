"use client";
import { useActionState, useState } from "react";
import { signIn, signUp, type AuthState } from "@/features/auth/actions";

export function LoginForm() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [state, action, pending] = useActionState<AuthState, FormData>(mode === "in" ? signIn : signUp, {});
  return (
    <form action={action} className="card flex flex-col gap-4">
      <div role="tablist" className="grid grid-cols-2 gap-2">
        <button type="button" role="tab" aria-selected={mode === "in"} onClick={() => setMode("in")} className={mode === "in" ? "btn-primary" : "btn-ghost"}>Entrar</button>
        <button type="button" role="tab" aria-selected={mode === "up"} onClick={() => setMode("up")} className={mode === "up" ? "btn-primary" : "btn-ghost"}>Criar conta</button>
      </div>
      <div>
        <label htmlFor="email" className="label">E-mail</label>
        <input id="email" name="email" type="email" autoComplete="email" required className="input" />
      </div>
      <div>
        <label htmlFor="password" className="label">Senha (mínimo 8 caracteres)</label>
        <input id="password" name="password" type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} minLength={8} required className="input" />
      </div>
      {state.error && <p role="alert" className="text-danger">{state.error}</p>}
      {state.info && <p role="status" className="text-primary">{state.info}</p>}
      <button type="submit" disabled={pending} className="btn-primary">{pending ? "Aguarde…" : mode === "in" ? "Entrar" : "Criar conta"}</button>
    </form>
  );
}
