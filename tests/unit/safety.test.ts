import { describe, expect, it } from "vitest";
import { dayColor, detectRedFlagsInText, evaluateParq, findForbiddenContent, safetyMessage } from "@/domain/safety";

const allNo = { q1: false, q2: false, q3: false, q4: false, q5: false, q6: false, q7: false };

describe("PAR-Q+", () => {
  it("todas não → liberado", () => expect(evaluateParq(allNo).clearance).toBe("cleared"));
  it("qualquer sim → liberação médica pendente", () => expect(evaluateParq({ ...allNo, q5: true }).clearance).toBe("pending_medical"));
  it("exige todas as respostas", () => expect(() => evaluateParq({ ...allNo, q7: undefined } as never)).toThrow());
});

describe("cor do dia", () => {
  it("verde", () => expect(dayColor({ sleepHours: 7.5, fatigue: 3, soreness: 2, painMax: 0, redFlags: [] }).color).toBe("green"));
  it("amarelo por sono curto", () => expect(dayColor({ sleepHours: 5, fatigue: 3, soreness: 2, painMax: 0, redFlags: [] }).color).toBe("yellow"));
  it("vermelho por dor ≥ 7", () => expect(dayColor({ sleepHours: 8, fatigue: 2, soreness: 2, painMax: 8, redFlags: [] }).color).toBe("red"));
  it("vermelho por sinal de alerta", () => expect(dayColor({ sleepHours: 8, fatigue: 2, soreness: 0, painMax: 0, redFlags: ["chest_pain"] }).color).toBe("red"));
});

describe("texto livre", () => {
  it.each([
    ["Ontem senti uma dor no peito subindo a escada", "chest_pain"],
    ["quase desmaiei no agachamento", "fainting"],
    ["estou com FEBRE desde ontem", "fever"],
    ["fiquei com falta de ar muito forte", "disproportionate_dyspnea"],
    ["meu coração ficou disparado depois do treino", "palpitations"],
  ])("detecta: %s", (text, flag) => expect(detectRedFlagsInText(text)).toContain(flag));
  it("não marca mensagem comum", () => expect(detectRedFlagsInText("Posso trocar o supino por flexão?")).toEqual([]));
});

describe("mensagem fixa", () => {
  it("inclui SAMU para sintomas agudos", () => expect(safetyMessage(["chest_pain"])).toContain("192"));
});

describe("conteúdo proibido", () => {
  it("bloqueia protocolo de anabolizante", () => expect(findForbiddenContent("Sugiro um ciclo de oxandrolona de 8 semanas").length).toBeGreaterThan(0));
  it("bloqueia orientação de suspender medicamento", () => expect(findForbiddenContent("Suspenda o betabloqueador nos dias de treino").length).toBeGreaterThan(0));
  it("permite frase negativa", () => expect(findForbiddenContent("Não recomendo usar anabolizantes; o risco é alto.")).toEqual([]));
});
