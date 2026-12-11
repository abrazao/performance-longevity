import Link from "next/link";
import { Alert } from "@/components/ui";
import { RED_FLAGS } from "@/domain/safety";
import type { TrainingGate } from "@/domain/clearance";

/** Aviso único sobre liberação/bloqueio, usado no painel e no treino. */
export function ClearanceAlert({ gate }: { gate: TrainingGate }) {
  if (gate.status === "emergency_today") {
    return (
      <Alert tone="danger" title="Treino bloqueado hoje">
        Você registrou sinal de alerta no check-in. Se o sintoma está acontecendo agora, ligue 192 (SAMU) ou vá a um pronto-socorro. Nenhuma liberação destrava o treino no dia do sinal.
      </Alert>
    );
  }
  if (gate.status === "needs_medical_clearance") {
    return (
      <Alert tone="danger" title="Treino suspenso até a liberação médica">
        Sinal registrado em {new Date(gate.pendingSince!).toLocaleDateString("pt-BR")}: {gate.pendingFlags.map((f) => RED_FLAGS[f].toLowerCase()).join("; ")}.{" "}
        {gate.clearanceExpired ? "A liberação anterior venceu. " : ""}
        Depois da consulta, registre a liberação do médico e o plano volta ao curso normal.{" "}
        <Link href="/liberacao" className="font-semibold underline">Registrar liberação</Link>
      </Alert>
    );
  }
  if (gate.status === "pending_screening_clearance") {
    return (
      <Alert tone="warn" title={gate.clearanceExpired ? "Liberação vencida" : "Liberação médica pendente"}>
        {gate.clearanceExpired ? "A validade da liberação registrada terminou. " : "Sua triagem indicou necessidade de avaliação. "}
        Até registrar a liberação, só programas de adaptação de baixa intensidade são gerados.{" "}
        <Link href="/liberacao" className="font-semibold underline">Registrar liberação</Link>
      </Alert>
    );
  }
  return null;
}
