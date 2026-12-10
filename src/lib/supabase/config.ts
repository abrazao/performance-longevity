/**
 * Lê e valida a configuração pública do Supabase. Os nomes ficam escritos por extenso
 * (process.env.NEXT_PUBLIC_...) porque o Next só embute no navegador referências estáticas.
 */
export const ENV_HELP =
  "Preencha o arquivo .env.local na pasta do projeto (a mesma onde está o package.json) e reinicie o `npm run dev`. " +
  "Com o Supabase local, rode `npx supabase start` (Docker Desktop aberto) e depois `npx supabase status` para ver a URL e a Publishable key. " +
  "Verifique a configuração com `npm run check-env`.";

export class MissingEnvError extends Error {
  constructor(public readonly missing: string[]) {
    super(`Variável de ambiente ausente ou vazia: ${missing.join(", ")}. ${ENV_HELP}`);
    this.name = "MissingEnvError";
  }
}

export function supabaseConfig(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  // Aceita também o nome antigo usado pelo Supabase ("anon key").
  const key = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)?.trim();
  const missing: string[] = [];
  if (!url) missing.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!key) missing.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  if (missing.length) throw new MissingEnvError(missing);
  if (!/^https?:\/\//.test(url!)) throw new MissingEnvError(["NEXT_PUBLIC_SUPABASE_URL (deve começar com http:// ou https://)"]);
  if (key!.startsWith("sb_secret_")) throw new MissingEnvError(["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (você colou a chave secreta; use a Publishable key)"]);
  return { url: url!, key: key! };
}
