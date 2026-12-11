import { describe, expect, it } from "vitest";
import { computeTrainingGate, validateClearanceInput, type ClearanceRecord } from "@/domain/clearance";
import { safetyMessage } from "@/domain/safety";

const today = "2026-12-20";
const parqYes = { clearance: "pending_medical" as const, created_at: "2026-12-01T10:00:00Z" };
const parqNo = { clearance: "cleared" as const, created_at: "2026-12-01T10:00:00Z" };
const chestPain = { source: "checkin", flags: ["chest_pain"], created_at: "2026-12-10T08:00:00Z" };
const crm = (over: Partial<ClearanceRecord> = {}): ClearanceRecord => ({
  evaluated_on: "2026-12-12",
  valid_until: null,
  professional_registry: "CRM-SP 123456",
  created_at: "2026-12-12T15:00:00Z",
  ...over,
});
const gate = (o: Partial<Parameters<typeof computeTrainingGate>[0]>) =>
  computeTrainingGate({ screening: parqNo, clearances: [], safetyEvents: [], todayCheckin: { color: "green" }, today, ...o });

describe("liberação profissional", () => {
  it("sem triagem: nada é gerado", () => {
    const g = gate({ screening: null });
    expect(g.status).toBe("no_screening");
    expect(g.canGenerate).toBe(false);
  });

  it("PAR-Q+ positivo sem registro: só adaptação de baixa intensidade", () => {
    const g = gate({ screening: parqYes });
    expect(g.status).toBe("pending_screening_clearance");
    expect(g.intensity).toBe("adaptation_low");
    expect(g.canTrainToday).toBe(true);
  });

  it("PAR-Q+ positivo + liberação registrada: plano segue o curso normal", () => {
    const g = gate({ screening: parqYes, clearances: [crm({ professional_registry: "CREF 012345-G/SP" })] });
    expect(g.status).toBe("cleared");
    expect(g.intensity).toBe("full");
    expect(g.clearance).toBe("cleared_by_professional");
  });

  it("liberação com avaliação anterior à triagem não vale", () => {
    const g = gate({ screening: parqYes, clearances: [crm({ evaluated_on: "2026-11-20" })] });
    expect(g.intensity).toBe("adaptation_low");
  });

  it("liberação vencida volta a pendente", () => {
    const g = gate({ screening: parqYes, clearances: [crm({ valid_until: "2026-12-15" })] });
    expect(g.status).toBe("pending_screening_clearance");
    expect(g.clearanceExpired).toBe(true);
  });

  it("sinal vermelho cardiovascular suspende o treino mesmo com triagem limpa", () => {
    const g = gate({ safetyEvents: [chestPain] });
    expect(g.status).toBe("needs_medical_clearance");
    expect(g.canTrainToday).toBe(false);
    expect(g.canGenerate).toBe(false);
    expect(g.pendingFlags).toEqual(["chest_pain"]);
  });

  it("um check-in limpo depois do sinal não destrava sozinho", () => {
    expect(gate({ safetyEvents: [chestPain], todayCheckin: { color: "green" } }).status).toBe("needs_medical_clearance");
  });

  it("liberação médica (CRM) registrada após o sinal destrava", () => {
    const g = gate({ safetyEvents: [chestPain], clearances: [crm()] });
    expect(g.status).toBe("cleared");
    expect(g.canTrainToday).toBe(true);
    expect(g.intensity).toBe("full");
  });

  it("após sinal vermelho, CREF não destrava", () => {
    expect(gate({ safetyEvents: [chestPain], clearances: [crm({ professional_registry: "CREF 012345-G/SP" })] }).status).toBe("needs_medical_clearance");
  });

  it("liberação anterior ao sinal não vale para o novo sinal", () => {
    const old = crm({ evaluated_on: "2026-12-05", created_at: "2026-12-05T10:00:00Z" });
    expect(gate({ safetyEvents: [chestPain], clearances: [old] }).status).toBe("needs_medical_clearance");
  });

  it("emergência hoje bloqueia mesmo com liberação", () => {
    const g = gate({ safetyEvents: [chestPain], clearances: [crm()], todayCheckin: { color: "red" } });
    expect(g.status).toBe("emergency_today");
    expect(g.canTrainToday).toBe(false);
  });

  it("dor aguda e febre não exigem liberação médica (bloqueio só do dia)", () => {
    const g = gate({ safetyEvents: [{ source: "workout_set", flags: ["acute_severe_pain"], created_at: "2026-12-10T08:00:00Z" }] });
    expect(g.status).toBe("cleared");
  });

  it("depois da liberação médica, a liberação da triagem positiva também vale", () => {
    const g = gate({ screening: parqYes, safetyEvents: [chestPain], clearances: [crm()] });
    expect(g.status).toBe("cleared");
    expect(g.intensity).toBe("full");
  });
});

describe("validação do registro", () => {
  const base = { professionalName: "Dra. Ana Souza", registry: "CRM-SP 123456", evaluatedOn: "2026-12-12", validUntil: null, acknowledged: true };
  const ctx = { today, requiresMedical: true, pendingSince: "2026-12-10T08:00:00Z" };
  it("aceita registro completo", () => expect(validateClearanceInput(base, ctx)).toBeNull());
  it("exige a declaração", () => expect(validateClearanceInput({ ...base, acknowledged: false }, ctx)).toMatch(/Confirme/));
  it("exige CRM após sinal vermelho", () => expect(validateClearanceInput({ ...base, registry: "CREF 012345-G/SP" }, ctx)).toMatch(/médico/));
  it("aceita CREF para triagem", () => expect(validateClearanceInput({ ...base, registry: "CREF 012345-G/SP" }, { ...ctx, requiresMedical: false })).toBeNull());
  it("recusa avaliação futura", () => expect(validateClearanceInput({ ...base, evaluatedOn: "2026-12-25" }, ctx)).toMatch(/futuro/));
  it("recusa avaliação anterior ao sinal", () => expect(validateClearanceInput({ ...base, evaluatedOn: "2026-12-09" }, ctx)).toMatch(/depois/));
  it("recusa validade passada", () => expect(validateClearanceInput({ ...base, validUntil: "2026-12-19" }, ctx)).toMatch(/validade/));
});

describe("mensagem fixa de segurança", () => {
  it("sinal cardiovascular pede liberação médica registrada", () => expect(safetyMessage(["chest_pain"])).toMatch(/liberação do médico/));
  it("dor aguda continua liberando com novo check-in", () => expect(safetyMessage(["acute_severe_pain"])).toMatch(/novo check-in/));
});
