import { describe, expect, it } from "vitest";
import {
  ageFromBirthDate, doubleProgression, energyTarget, epley1RM, heartRateZones, mifflinStJeor,
  proteinTarget, totalLoadKg, weeklyAverageWeight, weeklyVolumeByMuscle,
} from "@/domain/calculations";

describe("Mifflin-St Jeor", () => {
  it("homem 60 anos, 80 kg, 175 cm", () => {
    // 10*80 + 6.25*175 - 5*60 + 5 = 800 + 1093.75 - 300 + 5 = 1598.75
    expect(mifflinStJeor({ weightKg: 80, heightCm: 175, age: 60, sex: "male" })).toBe(1599);
  });
  it("mulher 55 anos, 65 kg, 162 cm", () => {
    // 650 + 1012.5 - 275 - 161 = 1226.5
    expect(mifflinStJeor({ weightKg: 65, heightCm: 162, age: 55, sex: "female" })).toBe(1227);
  });
  it("rejeita dados inválidos", () => {
    expect(() => mifflinStJeor({ weightKg: 0, heightCm: 170, age: 50, sex: "male" })).toThrow();
  });
});

describe("meta energética", () => {
  it("déficit nunca abaixo da TMB", () => {
    const r = energyTarget({ weightKg: 50, heightCm: 150, age: 80, sex: "female", activity: "sedentary", goal: "fat_loss" });
    expect(r.targetKcal).toBeGreaterThanOrEqual(Math.round(r.bmr / 10) * 10);
  });
  it("hipertrofia = superávit de 10%", () => {
    const r = energyTarget({ weightKg: 80, heightCm: 175, age: 60, sex: "male", activity: "moderate", goal: "hypertrophy" });
    expect(r.adjustmentPct).toBe(10);
    expect(r.targetKcal).toBe(Math.round((r.tdee * 1.1) / 10) * 10);
  });
});

describe("proteína", () => {
  it("faixa 1,6–2,0 g/kg para hipertrofia", () => {
    expect(proteinTarget(80, "hypertrophy", { kidneyDisease: false })).toMatchObject({ kind: "range", minG: 128, maxG: 160 });
  });
  it("doença renal: sem meta", () => {
    expect(proteinTarget(80, "hypertrophy", { kidneyDisease: true }).kind).toBe("withheld");
  });
});

describe("Epley", () => {
  it("100 kg × 10 reps", () => expect(epley1RM(100, 10, { rirRecorded: true })).toBe(133.3));
  it("não estima com > 10 reps ou sem RIR", () => {
    expect(epley1RM(50, 15, { rirRecorded: true })).toBeNull();
    expect(epley1RM(50, 8, { rirRecorded: false })).toBeNull();
  });
});

describe("progressão dupla", () => {
  const base = { repMax: 12, targetRir: 2, loadType: "machine_stack" as const };
  it("sugere aumento quando todas as séries chegam ao topo com RIR ok", () => {
    const sets = [1, 2, 3].map(() => ({ loadKg: 40, reps: 12, rir: 2, pain: 0, setType: "working" as const }));
    expect(doubleProgression({ ...base, sets })).toEqual(expect.objectContaining({ action: "increase_load", newLoadKg: 42.5 }));
  });
  it("não progride com dor ≥ 4", () => {
    const sets = [{ loadKg: 40, reps: 12, rir: 2, pain: 5, setType: "working" as const }];
    expect(doubleProgression({ ...base, sets }).action).toBe("review");
  });
  it("mantém se o esforço passou do alvo", () => {
    const sets = [{ loadKg: 40, reps: 12, rir: 0, pain: 0, setType: "working" as const }];
    expect(doubleProgression({ ...base, sets }).action).toBe("hold");
  });
  it("ignora aquecimento", () => {
    const sets = [{ loadKg: 20, reps: 12, rir: 5, pain: 0, setType: "warmup" as const }];
    expect(doubleProgression({ ...base, sets }).action).toBe("hold");
  });
});

describe("outros cálculos", () => {
  it("volume semanal: primário 1, secundário 0,5", () => {
    const v = weeklyVolumeByMuscle(
      [{ exerciseSlug: "supino", setType: "working" }, { exerciseSlug: "supino", setType: "warmup" }],
      { supino: { primary: "peitoral", secondary: ["triceps"] } },
    );
    expect(v).toEqual({ peitoral: 1, triceps: 0.5 });
  });
  it("média de peso exige 3 pesagens em 7 dias", () => {
    const e = [{ date: "2026-12-01", weightKg: 80 }, { date: "2026-12-03", weightKg: 81 }];
    expect(weeklyAverageWeight(e, "2026-12-07")).toBeNull();
    expect(weeklyAverageWeight([...e, { date: "2026-12-07", weightKg: 82 }], "2026-12-07")).toBe(81);
  });
  it("zonas de FC desligadas com betabloqueador", () => {
    expect(heartRateZones(60, { hrAffectingMedication: true }).kind).toBe("rpe_only");
    const z = heartRateZones(60, { hrAffectingMedication: false });
    expect(z.kind === "zones" && z.hrMax).toBe(166);
  });
  it("carga por lado → total com barra de 20 kg", () => {
    expect(totalLoadKg({ loadType: "per_side", loadKg: 20 })).toBe(60);
  });
  it("idade", () => expect(ageFromBirthDate("1966-12-11", new Date("2026-12-10T12:00:00"))).toBe(59));
});
