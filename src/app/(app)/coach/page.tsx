import { requireHealthConsent } from "@/lib/dal";
import { PageHeader, Alert } from "@/components/ui";
import { Chat } from "./chat";
import Link from "next/link";

export const metadata = { title: "Coach" };

export default async function CoachPage() {
  const { supabase, userId, consents } = await requireHealthConsent();
  if (!consents.has("ai_processing")) {
    return (
      <>
        <PageHeader title="Coach" />
        <Alert title="Coach desativado">Você não autorizou o processamento pelo modelo de IA. <Link className="underline" href="/conta">Alterar em Conta</Link>.</Alert>
      </>
    );
  }
  let { data: conv } = await supabase.from("agent_conversations").select("id").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!conv) conv = (await supabase.from("agent_conversations").insert({ user_id: userId, title: "Conversa" }).select("id").single()).data;
  const { data: history } = await supabase.from("agent_messages").select("id, role, content").eq("conversation_id", conv!.id).eq("user_id", userId).order("created_at").limit(40);
  return (
    <>
      <PageHeader title="Coach" subtitle="Consultoria educacional baseada nos seus dados. Não substitui avaliação profissional." />
      <Chat conversationId={conv!.id} initial={(history ?? []).filter((m) => m.role !== "system").map((m) => ({ id: m.id, role: m.role as "user" | "assistant", text: m.content }))} />
    </>
  );
}
