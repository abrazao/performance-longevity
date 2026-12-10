import { convertToModelMessages, createUIMessageStream, createUIMessageStreamResponse, isStepCount, streamText, toUIMessageStream, type UIMessage } from "ai";
import { z } from "zod";
import { getUserForApi } from "@/lib/dal";
import { getModel } from "@/ai/provider";
import { buildInstructions, routeModules } from "@/ai/prompts";
import { createAgentTools } from "@/ai/tools";
import { checkRateLimit, recordUsage } from "@/ai/usage";
import { detectRedFlagsInText, findForbiddenContent, safetyMessage } from "@/domain/safety";
import { loadUserState, modelSafeSummary } from "@/features/user-state";

export const maxDuration = 120;

const bodySchema = z.object({
  conversationId: z.string().uuid(),
  messages: z.array(z.custom<UIMessage>()).min(1).max(200),
});

function textOf(m: UIMessage): string {
  return m.parts.map((p) => (p.type === "text" ? p.text : "")).join(" ").trim();
}

function fixedReply(text: string) {
  const stream = createUIMessageStream({
    execute: ({ writer }) => {
      writer.write({ type: "start" });
      writer.write({ type: "text-start", id: "safety" });
      writer.write({ type: "text-delta", id: "safety", delta: text });
      writer.write({ type: "text-end", id: "safety" });
      writer.write({ type: "finish" });
    },
  });
  return createUIMessageStreamResponse({ stream });
}

export async function POST(req: Request) {
  const auth = await getUserForApi();
  if (!auth) return new Response("Não autenticado", { status: 401 });
  const { supabase, userId } = auth;

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response("Requisição inválida", { status: 400 });
  const { conversationId, messages } = parsed.data;

  // Conversa precisa pertencer ao usuário (RLS garante; a checagem dá erro claro).
  const { data: conv } = await supabase.from("agent_conversations").select("id").eq("id", conversationId).eq("user_id", userId).maybeSingle();
  if (!conv) return new Response("Conversa não encontrada", { status: 404 });

  const consents = await supabase.from("user_consents").select("purpose").eq("user_id", userId).is("revoked_at", null);
  if (!(consents.data ?? []).some((c) => c.purpose === "ai_processing")) {
    return fixedReply("Para conversar com o coach, autorize o processamento dos seus dados pelo modelo de IA em Conta → Privacidade.");
  }

  const last = messages[messages.length - 1];
  const lastText = textOf(last).slice(0, 4000);
  await supabase.from("agent_messages").insert({ user_id: userId, conversation_id: conversationId, role: "user", content: lastText });

  // Camada 3 da triagem: sintoma grave em texto livre troca o fluxo pela mensagem fixa, antes do modelo.
  const flags = detectRedFlagsInText(lastText);
  if (flags.length) {
    const msg = safetyMessage(flags);
    await supabase.from("safety_events").insert({ user_id: userId, source: "chat", flags, action: "fixed_safety_message" });
    await supabase.from("agent_messages").insert({ user_id: userId, conversation_id: conversationId, role: "assistant", content: msg, safety_override: true });
    return fixedReply(msg);
  }

  const limit = await checkRateLimit(supabase, userId);
  if (!limit.ok) return fixedReply(`Você atingiu o limite de ${limit.limit} interações com o coach nas últimas 24 horas. Os registros e as telas continuam funcionando normalmente.`);

  const state = await loadUserState(supabase, userId);
  const modules = routeModules(lastText, { hasRheumatologicCondition: state.conditionCodes.some((c) => ["ankylosing_spondylitis", "arthritis", "osteoarthritis", "fibromyalgia", "autoimmune_disease", "osteoporosis", "disc_herniation"].includes(c)) });
  const { model, id, provider } = getModel("smart");
  const started = Date.now();

  // Contexto resumido: só as últimas mensagens e o resumo do perfil (não a anamnese inteira).
  const recent = messages.slice(-12);
  const result = streamText({
    model,
    instructions: `${buildInstructions(modules)}\n\n## Estado atual do usuário (dados do sistema)\n${JSON.stringify(modelSafeSummary(state))}`,
    messages: await convertToModelMessages(recent),
    tools: createAgentTools(supabase, state),
    stopWhen: isStepCount(6),
    temperature: 0.4,
    onEnd: async (event) => {
      const text = event.text ?? "";
      const forbidden = findForbiddenContent(text);
      if (forbidden.length) await supabase.from("safety_events").insert({ user_id: userId, source: "chat", flags: ["forbidden_output"], action: "flagged_assistant_output" });
      await supabase.from("agent_messages").insert({ user_id: userId, conversation_id: conversationId, role: "assistant", content: text.slice(0, 20000) });
      await recordUsage(supabase, { userId, route: "chat", provider, model: id, inputTokens: event.totalUsage?.inputTokens, outputTokens: event.totalUsage?.outputTokens, durationMs: Date.now() - started, ok: true });
    },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      onError: () => "O modelo de IA não respondeu. Verifique se o Ollama está rodando (ollama serve) e tente de novo.",
    }),
  });
}
