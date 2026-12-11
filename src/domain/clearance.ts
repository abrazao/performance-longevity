/**
 * Liberação profissional: regra de código, nunca do modelo.
 *
 * - Triagem PAR-Q+ com "sim" → só adaptação de baixa intensidade até o usuário REGISTRAR a liberação.
 * - Sinal vermelho cardiovascular/neurológico (check-in, chat ou treino) → treino suspenso até o usuário
 *   registrar uma liberação MÉDICA (CRM) com data de avaliação igual ou posterior ao sinal.
 * - Sinal vermelho no check-in de HOJE → treino bloqueado hoje, com ou sem liberação (emergência não é destravada).
 * - Liberação vencida (valid_until no passado) volta ao estado pendente.
 * A IA não grava nem infere liberação: só o registro feito pelo usuário na tela de liberação conta.
 */
import { CLEARANCE_REQUIRED_FLAGS, type Clearance, type RedFlag } from "./safety";
export { CLEARANCE_REQUIRED_FLAGS };


export const REGISTRY_REGEX = /^(CRM|CREF|CREFITO)[- ]?[A-Z0-9/ -]{3,20}$/;
export const MEDICAL_REGISTRY_REGEX = /^CRM[- ]?[A-Z0-9/ -]{3,20}$/;

export type ClearanceRecord = {
  evaluated_on: string; // data da avaliação (AAAA-MM-DD)
  valid_until: string | null;
  professional_registry: string;
  created_at: string;
};
export type ScreeningRecord = { clearance: Clearance; created_at: string; valid_until?: string | null };
export type SafetyEventRecord = { source: string; flags: string[]; created_at: string };

export type GateStatus =
  | "no_screening"
  | "emergency_today"
  | "needs_medical_clearance"
  | "pending_screening_clearance"
  | "cleared";

export type TrainingGate = {
  status: GateStatus;
  /** Status de triagem efetivo, usado pelas regras de geração. */
  clearance: Clearance | null;
  intensity: "none" | "adaptation_low" | "full";
  canTrainToday: boolean;
  canGenerate: boolean;
  /** Sinais que motivaram a suspensão (quando status = needs_medical_clearance). */
  pendingFlags: RedFlag[];
  pendingSince: string | null;
  /** Liberação que está valendo, se houver. */
  activeClearance: ClearanceRecord | null;
  clearanceExpired: boolean;
};

const day = (iso: string) => iso.slice(0, 10);
const isValid = (c: ClearanceRecord, today: string) => !c.valid_until || c.valid_until >= today;

export function computeTrainingGate(input: {
  screening: ScreeningRecord | null;
  clearances: ClearanceRecord[];
  safetyEvents: SafetyEventRecord[];
  todayCheckin: { color: string } | null;
  today: string;
}): TrainingGate {
  const { screening, clearances, safetyEvents, todayCheckin, today } = input;
  const sorted = [...clearances].sort((a, b) => b.created_at.localeCompare(a.created_at));

  // 1. Sinal vermelho que exige avaliação médica: o mais recente.
  const acute = safetyEvents
    .filter((e) => e.source !== "screening" && e.flags.some((f) => CLEARANCE_REQUIRED_FLAGS.includes(f as RedFlag)))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const medicalAfterAcute = acute
    ? sorted.find(
        (c) =>
          MEDICAL_REGISTRY_REGEX.test(c.professional_registry) &&
          c.created_at > acute.created_at &&
          c.evaluated_on >= day(acute.created_at) &&
          isValid(c, today),
      ) ?? null
    : null;

  // 2. Triagem.
  let clearance: Clearance | null = screening?.clearance ?? null;
  let screeningClearance: ClearanceRecord | null = null;
  let clearanceExpired = false;
  if (screening?.clearance === "pending_medical") {
    const after = sorted.filter((c) => c.evaluated_on >= day(screening.created_at) && c.created_at > screening.created_at);
    screeningClearance = after.find((c) => isValid(c, today)) ?? null;
    if (screeningClearance) clearance = "cleared_by_professional";
    else if (after.length) clearanceExpired = true;
  } else if (screening?.clearance === "cleared_by_professional" && screening.valid_until && screening.valid_until < today) {
    // Registro antigo (feito direto na triagem) vencido.
    clearance = "pending_medical";
    clearanceExpired = true;
  }
  const intensity = clearance === null ? "none" : clearance === "pending_medical" ? "adaptation_low" : "full";
  const base = { clearance, intensity, clearanceExpired, pendingFlags: [] as RedFlag[], pendingSince: null as string | null } as const;

  if (todayCheckin?.color === "red") {
    return { ...base, status: "emergency_today", canTrainToday: false, canGenerate: false, activeClearance: medicalAfterAcute ?? screeningClearance };
  }
  if (acute && !medicalAfterAcute) {
    const expired = sorted.some((c) => MEDICAL_REGISTRY_REGEX.test(c.professional_registry) && c.created_at > acute.created_at && !isValid(c, today));
    return {
      ...base,
      status: "needs_medical_clearance",
      canTrainToday: false,
      canGenerate: false,
      pendingFlags: acute.flags.filter((f): f is RedFlag => CLEARANCE_REQUIRED_FLAGS.includes(f as RedFlag)),
      pendingSince: acute.created_at,
      clearanceExpired: base.clearanceExpired || expired,
      activeClearance: null,
    };
  }
  if (clearance === null) {
    return { ...base, status: "no_screening", canTrainToday: false, canGenerate: false, activeClearance: null };
  }
  return {
    ...base,
    status: clearance === "pending_medical" ? "pending_screening_clearance" : "cleared",
    canTrainToday: true,
    canGenerate: true,
    activeClearance: medicalAfterAcute ?? screeningClearance,
  };
}

/** Valida os campos do registro de liberação. Devolve a mensagem de erro ou null. */
export function validateClearanceInput(
  v: { professionalName: string; registry: string; evaluatedOn: string; validUntil: string | null; acknowledged: boolean },
  ctx: { today: string; requiresMedical: boolean; pendingSince: string | null },
): string | null {
  if (!v.acknowledged) return "Confirme que a liberação foi dada pelo profissional após avaliação.";
  if (v.professionalName.trim().length < 3) return "Informe o nome do profissional.";
  if (ctx.requiresMedical && !MEDICAL_REGISTRY_REGEX.test(v.registry)) {
    return "Depois de um sinal de alerta, só a liberação de um médico (CRM) destrava o treino. Ex.: CRM-SP 123456.";
  }
  if (!REGISTRY_REGEX.test(v.registry)) return "Informe o registro profissional (CRM, CREF ou CREFITO). Ex.: CRM-SP 123456.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.evaluatedOn)) return "Informe a data da avaliação.";
  if (v.evaluatedOn > ctx.today) return "A data da avaliação não pode ser no futuro.";
  if (ctx.pendingSince && v.evaluatedOn < day(ctx.pendingSince)) {
    return "A avaliação precisa ter acontecido depois do sinal de alerta registrado.";
  }
  if (v.validUntil && (!/^\d{4}-\d{2}-\d{2}$/.test(v.validUntil) || v.validUntil < ctx.today)) return "A validade precisa ser uma data futura.";
  return null;
}
