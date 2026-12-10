"use client";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useState } from "react";
import Link from "next/link";

const SUGGESTIONS = ["Como foi minha semana de treino?", "Posso trocar um exercício que incomoda o ombro?", "O que a ciência diz sobre proteína depois dos 50?", "Estou sem energia hoje, o que ajusto?"];

/** Renderiza texto simples com quebras de linha e links internos /treino/proposta?motivo=… */
function Text({ text }: { text: string }) {
  const parts = text.split(/(\/treino\/proposta\?motivo=[^\s)]+)/g);
  return (
    <p className="whitespace-pre-wrap leading-relaxed">
      {parts.map((p, i) => (p.startsWith("/treino/proposta") ? <Link key={i} className="font-semibold underline" href={p}>Abrir revisão do programa</Link> : p))}
    </p>
  );
}

export function Chat({ conversationId, initial }: { conversationId: string; initial: { id: string; role: "user" | "assistant"; text: string }[] }) {
  const { messages, sendMessage, status, stop, error } = useChat({
    messages: initial.map<UIMessage>((m) => ({ id: m.id, role: m.role, parts: [{ type: "text", text: m.text }] })),
    transport: new DefaultChatTransport({ api: "/api/chat", body: { conversationId } }),
  });
  const [input, setInput] = useState("");
  const busy = status === "submitted" || status === "streaming";
  const send = (t: string) => { if (t.trim() && !busy) { sendMessage({ text: t }); setInput(""); } };

  return (
    <div className="flex flex-col gap-4">
      <div role="log" aria-live="polite" className="flex flex-col gap-3">
        {messages.length === 0 && (
          <div className="card">
            <p className="mb-3">Olá. Sou o coach do Performance & Longevity 50+. Leio seus registros autorizados e explico, ajusto e proponho. Mudanças no programa só valem depois da sua aprovação.</p>
            <div className="flex flex-wrap gap-2">{SUGGESTIONS.map((s) => <button key={s} className="rounded-lg border border-border px-3 py-2 text-left text-sm" onClick={() => send(s)}>{s}</button>)}</div>
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`max-w-[92%] rounded-2xl p-3 ${m.role === "user" ? "self-end bg-primary text-on-primary" : "self-start bg-surface"}`}>
            {m.parts.map((p, i) => {
              if (p.type === "text") return <Text key={i} text={p.text} />;
              if (p.type.startsWith("tool-")) return <p key={i} className="text-xs text-muted">Consultando {p.type.replace("tool-", "")}…</p>;
              return null;
            })}
          </div>
        ))}
        {status === "submitted" && <p className="text-sm text-muted">Pensando… (modelo local pode levar alguns segundos)</p>}
        {error && <p role="alert" className="text-danger">Não foi possível obter resposta. Verifique se o Ollama está rodando.</p>}
      </div>
      <form className="no-print sticky bottom-20 flex gap-2 md:bottom-4" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <label htmlFor="msg" className="sr-only">Mensagem</label>
        <input id="msg" className="input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Pergunte sobre treino, alimentação, recuperação…" maxLength={4000} />
        {busy ? <button type="button" className="btn-ghost" onClick={() => stop()}>Parar</button> : <button className="btn-primary" disabled={!input.trim()}>Enviar</button>}
      </form>
    </div>
  );
}
