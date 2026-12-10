import "server-only";
import { z } from "zod";
import { ENV_HELP } from "./supabase/config";

/** Variáveis do servidor. Valores vazios no .env.local contam como ausentes (e usam o padrão quando houver). */
const schema = z.object({
  LLM_PROVIDER: z.enum(["ollama", "openai-compatible"]).default("ollama"),
  LLM_BASE_URL: z.string().url().default("http://localhost:11434/v1"),
  LLM_API_KEY: z.string().optional(),
  LLM_MODEL_SMART: z.string().default("qwen3:14b"),
  LLM_MODEL_FAST: z.string().default("qwen3:4b"),
  LLM_EMBEDDING_MODEL: z.string().default("nomic-embed-text"),
  LLM_SUPPORTS_STRUCTURED_OUTPUTS: z.enum(["true", "false"]).default("true"),
  AI_DAILY_CALL_LIMIT: z.coerce.number().int().positive().default(80),
  NCBI_API_KEY: z.string().optional(),
  NCBI_TOOL_EMAIL: z.string().optional(),
});

function load() {
  const raw = Object.fromEntries(Object.keys(schema.shape).map((k) => [k, process.env[k]?.trim() || undefined]));
  const r = schema.safeParse(raw);
  if (!r.success) {
    const vars = r.error.issues.map((i) => `${String(i.path[0])} (${i.message})`).join("; ");
    throw new Error(`Valor inválido no .env.local: ${vars}. ${ENV_HELP}`);
  }
  return r.data;
}

export const env = load();
