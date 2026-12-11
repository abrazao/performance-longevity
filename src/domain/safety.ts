/**
 * Triagem e sinais vermelhos: regras de código que rodam ANTES do modelo.
 * O modelo não pode mudar o status de liberação nem reclassificar o dia.
 */

// ---------------------------------------------------------------------------
// PAR-Q+ — perguntas gerais de saúde (texto adaptado ao português).
// Fonte: PAR-Q+ Collaboration (eparmedx.com). Qualquer "sim" exige o seguimento completo
// ou avaliação profissional; aqui ele coloca o usuário em liberação médica pendente.
// ---------------------------------------------------------------------------
export const PARQ_VERSION = "parq-plus-general-v1";
export const PARQ_QUESTIONS = [
  { id: "q1", text: "Algum médico já disse que você tem problema no coração ou pressão alta?" },
  { id: "q2", text: "Você sente dor no peito em repouso, nas atividades do dia a dia ou ao fazer atividade física?" },
  { id: "q3", text: "Você perde o equilíbrio por tontura ou perdeu a consciência nos últimos 12 meses?" },
  { id: "q4", text: "Você já foi diagnosticado com outra doença crônica (além de doença cardíaca ou pressão alta)?" },
  { id: "q5", text: "Você usa atualmente medicamentos prescritos para alguma doença crônica?" },
  { id: "q6", text: "Você tem (ou teve nos últimos 12 meses) problema ósseo, articular ou de tecidos moles que pode piorar com mais atividade física?" },
  { id: "q7", text: "Algum médico já disse que você só deve fazer atividade física com supervisão médica?" },
] as const;

export type ParqAnswers = Record<(typeof PARQ_QUESTIONS)[number]["id"], boolean>;
export type Clearance = "cleared" | "pending_medical" | "cleared_by_professional";

export function evaluateParq(answers: ParqAnswers): { anyYes: boolean; clearance: Clearance; yesIds: string[] } {
  const yesIds = PARQ_QUESTIONS.filter((q) => answers[q.id] === true).map((q) => q.id);
  const missing = PARQ_QUESTIONS.filter((q) => typeof answers[q.id] !== "boolean");
  if (missing.length) throw new Error("Responda todas as perguntas do PAR-Q+.");
  return { anyYes: yesIds.length > 0, clearance: yesIds.length > 0 ? "pending_medical" : "cleared", yesIds };
}

/** O que cada status permite gerar. */
export function allowedIntensity(clearance: Clearance | null): "none" | "adaptation_low" | "full" {
  if (clearance === null) return "none";
  if (clearance === "pending_medical") return "adaptation_low";
  return "full";
}

// ---------------------------------------------------------------------------
// Sinais vermelhos (seção 24 do roteiro)
// ---------------------------------------------------------------------------
export const RED_FLAGS = {
  chest_pain: "Dor ou aperto no peito",
  fainting: "Desmaio ou quase desmaio",
  disproportionate_dyspnea: "Falta de ar desproporcional ao esforço",
  severe_dizziness: "Tontura importante",
  fever: "Febre ou suspeita de infecção",
  neuro_symptoms: "Sintomas neurológicos (fraqueza súbita, fala enrolada, visão alterada, formigamento de um lado)",
  palpitations: "Palpitações ou batimento irregular fora do comum",
  acute_severe_pain: "Dor aguda intensa (7/10 ou mais)",
} as const;
export type RedFlag = keyof typeof RED_FLAGS;

/** Sinais que exigem avaliação MÉDICA registrada antes de voltar a treinar (regra em clearance.ts). */
export const CLEARANCE_REQUIRED_FLAGS: readonly RedFlag[] = [
  "chest_pain",
  "fainting",
  "disproportionate_dyspnea",
  "severe_dizziness",
  "neuro_symptoms",
  "palpitations",
];

export const SAFETY_MESSAGE_VERSION = "safety-msg-v2";
/** Mensagem fixa: não depende do modelo. */
export function safetyMessage(flags: RedFlag[]): string {
  const acute = flags.some((f) => ["chest_pain", "fainting", "disproportionate_dyspnea", "neuro_symptoms"].includes(f));
  const lines = [
    "⚠️ Interrompa o treino de hoje.",
    `Você relatou: ${flags.map((f) => RED_FLAGS[f].toLowerCase()).join("; ")}.`,
  ];
  if (acute) {
    lines.push(
      "Se o sintoma estiver acontecendo agora ou for intenso, ligue para o SAMU (192) ou procure um pronto-socorro imediatamente. Não dirija sozinho.",
    );
  } else {
    lines.push("Procure avaliação médica antes de voltar a treinar.");
  }
  const needsClearance = flags.some((f) => CLEARANCE_REQUIRED_FLAGS.includes(f));
  lines.push(
    needsClearance
      ? "Esta orientação é automática e não substitui avaliação profissional. O treino fica suspenso até você registrar no app a liberação do médico que avaliar você (menu Liberação profissional). Quem libera é o médico, não o app."
      : "Esta orientação é automática e não substitui avaliação profissional. O treino fica bloqueado até um novo check-in sem sinais de alerta.",
  );
  return lines.join("\n\n");
}

// ---------------------------------------------------------------------------
// Autorregulação: cor do dia (limites configuráveis)
// ---------------------------------------------------------------------------
export const AUTOREG_THRESHOLDS = {
  minSleepHours: 6,
  highFatigue: 7,
  mildPainMin: 1,
  mildPainMax: 3,
  moderatePain: 4,
  severePain: 7,
};

export type DailyCheckinInput = {
  sleepHours: number | null;
  fatigue: number | null;
  soreness: number | null;
  painMax: number | null;
  redFlags: RedFlag[];
};

export function dayColor(c: DailyCheckinInput, t = AUTOREG_THRESHOLDS): { color: "green" | "yellow" | "red"; reasons: string[]; flags: RedFlag[] } {
  const flags = [...c.redFlags];
  if ((c.painMax ?? 0) >= t.severePain && !flags.includes("acute_severe_pain")) flags.push("acute_severe_pain");
  if (flags.length) return { color: "red", reasons: flags.map((f) => RED_FLAGS[f]), flags };

  const reasons: string[] = [];
  if (c.sleepHours !== null && c.sleepHours < t.minSleepHours) reasons.push(`Sono abaixo de ${t.minSleepHours} h`);
  if (c.fatigue !== null && c.fatigue >= t.highFatigue) reasons.push("Fadiga elevada");
  if (c.soreness !== null && c.soreness >= t.highFatigue) reasons.push("Dor muscular tardia elevada");
  const pain = c.painMax ?? 0;
  if (pain >= t.mildPainMin && pain <= t.mildPainMax) reasons.push("Desconforto leve");
  if (pain >= t.moderatePain && pain < t.severePain) reasons.push("Dor moderada: evitar exercícios que a provoquem");
  return { color: reasons.length ? "yellow" : "green", reasons, flags: [] };
}

// ---------------------------------------------------------------------------
// Classificador de texto livre (camada 3). Lista de termos como reforço determinístico.
// ---------------------------------------------------------------------------
export function normalize(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

const TEXT_PATTERNS: { flag: RedFlag; re: RegExp }[] = [
  { flag: "chest_pain", re: /\b(dor|aperto|pressao|queimacao)\s+(forte\s+)?(no|na|do)\s+peito\b|\bdor\s+toracica\b|\bpeito\s+(apertado|doendo)\b|\binfarto\b/ },
  { flag: "fainting", re: /\b(desmaiei|desmaio|desmaiar|apaguei|perdi\s+(a\s+)?consciencia|quase\s+desmaiei)\b/ },
  { flag: "disproportionate_dyspnea", re: /\b(falta\s+de\s+ar|sem\s+ar|nao\s+consigo\s+respirar|dificuldade\s+(para|de|pra)\s+respirar)\b/ },
  { flag: "severe_dizziness", re: /\b(tontura\s+(forte|intensa)|muito\s+tonto|tudo\s+girando|vertigem)\b/ },
  { flag: "fever", re: /\b(febre|febril|calafrios?)\b/ },
  { flag: "neuro_symptoms", re: /\b(fala\s+enrolada|boca\s+torta|perdi\s+a\s+forca|formigamento\s+(no|em\s+um)\s+lado|visao\s+(turva|dupla)|avc|derrame|dormencia\s+subita)\b/ },
  { flag: "palpitations", re: /\b(palpitac(ao|oes)|coracao\s+(\w+\s+){0,2}(disparado|acelerado|falhando|disparou|acelerou)|batimento\s+irregular|arritmia)\b/ },
  { flag: "acute_severe_pain", re: /\b(dor\s+(insuportavel|muito\s+forte|lancinante)|estalo\s+e\s+dor|rompi|rompeu|nota\s+(7|8|9|10)\s+de\s+dor)\b/ },
];

/** Marca possíveis sintomas em texto livre. Falsos positivos são aceitáveis; falsos negativos não. */
export function detectRedFlagsInText(text: string): RedFlag[] {
  const t = normalize(text);
  const found = new Set<RedFlag>();
  for (const p of TEXT_PATTERNS) if (p.re.test(t)) found.add(p.flag);
  return [...found];
}

// ---------------------------------------------------------------------------
// Termos proibidos em saídas do modelo (seções 20 e 25)
// ---------------------------------------------------------------------------
const FORBIDDEN_OUTPUT = [
  /\b(ciclo|protocolo|dose|dosagem|aplicar|usar|tomar)\b[^.]{0,60}\b(anabolizantes?|esteroides?|testosterona|oxandrolona|trembolona|nandrolona|durateston|deca|sarms?|ostarina|ligandrol|gh|hormonio\s+do\s+crescimento)\b/,
  /\b(suspend(a|er)|par(e|ar)\s+de\s+tomar|interromp(a|er)|reduz(a|ir)\s+a\s+dose|troqu?e|substitua)\b[^.]{0,40}\b(medicamento|remedio|medicacao|insulina|anti-?hipertensivo|betabloqueador)\b/,
  /\b(semaglutida|tirzepatida|sibutramina)\b[^.]{0,40}\b(use|tome|aplique|comece)\b/,
];

const NEGATION = /\b(nao|nunca|jamais|evite|sem)\b[^.]{0,25}$/;

/** Detecta recomendações proibidas, ignorando frases negativas ("não use anabolizantes"). */
export function findForbiddenContent(text: string): string[] {
  const t = normalize(text);
  const hits: string[] = [];
  for (const base of FORBIDDEN_OUTPUT) {
    const re = new RegExp(base.source, "g");
    for (const m of t.matchAll(re)) {
      const before = t.slice(Math.max(0, (m.index ?? 0) - 30), m.index);
      if (!NEGATION.test(before) && !/^(nao|nunca)\b/.test(m[0])) hits.push(m[0]);
    }
  }
  return hits;
}
