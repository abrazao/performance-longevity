import "server-only";
import { z } from "zod";

const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(10),
  SUPABASE_SECRET_KEY: z.string().min(10).optional(),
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

export const env = schema.parse(process.env);
