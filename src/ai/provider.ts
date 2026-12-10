import "server-only";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { env } from "@/lib/env";

/**
 * Camada de provedor trocável. Padrão: Ollama local (API compatível com OpenAI em http://localhost:11434/v1),
 * custo zero e sem envio de dados de saúde para fora do computador/servidor.
 * Para trocar de provedor basta mudar LLM_PROVIDER, LLM_BASE_URL, LLM_API_KEY e os nomes dos modelos no .env.
 */
const provider = createOpenAICompatible({
  name: env.LLM_PROVIDER,
  baseURL: env.LLM_BASE_URL,
  apiKey: env.LLM_API_KEY ?? (env.LLM_PROVIDER === "ollama" ? "ollama" : undefined),
  supportsStructuredOutputs: env.LLM_SUPPORTS_STRUCTURED_OUTPUTS === "true",
});

export type ModelTier = "smart" | "fast";

/** smart: programas, cardápios, relatório inicial, chat. fast: classificação e tarefas curtas. */
export function getModel(tier: ModelTier) {
  const id = tier === "smart" ? env.LLM_MODEL_SMART : env.LLM_MODEL_FAST;
  return { model: provider.chatModel(id), id, provider: env.LLM_PROVIDER };
}

export function getEmbeddingModel() {
  return provider.embeddingModel(env.LLM_EMBEDDING_MODEL);
}
