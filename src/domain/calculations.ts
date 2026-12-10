/**
 * Cálculos determinísticos. O modelo de IA nunca refaz estas contas: ele recebe os resultados.
 * Todas as funções são puras e testadas em tests/unit/calculations.test.ts.
 */

export type Sex = "male" | "female";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "active" | "very_active";
export type Goal = "hypertrophy" | "recomposition" | "fat_loss" | "maintenance" | "health";

/** Fatores de atividade (tabela fixa versionada). */
export const ACTIVITY_FACTORS_VERSION = "v1";
export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

const round = (n: number, d = 0) => {
  const f = 10 ** d;
  return Math.round(n * f) / f;
};

export function ageFromBirthDate(birthDate: string | Date, today: Date = new Date()): number {
  const b = typeof birthDate === "string" ? new Date(birthDate + "T00:00:00") : birthDate;
  let age = today.getFullYear() - b.getFullYear();
  const m = today.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < b.getDate())) age--;
  return age;
}

/** Mifflin-St Jeor: 10×peso + 6,25×altura − 5×idade + 5 (homens) ou −161 (mulheres). */
export function mifflinStJeor(p: { weightKg: number; heightCm: number; age: number; sex: Sex }): number {
  if (p.weightKg <= 0 || p.heightCm <= 0 || p.age <= 0) throw new Error("Dados antropométricos inválidos");
  const base = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age;
  return round(base + (p.sex === "male" ? 5 : -161));
}

export function totalDailyEnergy(bmr: number, activity: ActivityLevel): number {
  return round(bmr * ACTIVITY_FACTORS[activity]);
}

export type ProteinTarget =
  | { kind: "range"; minG: number; maxG: number; perKgMin: number; perKgMax: number }
  | { kind: "withheld"; reason: string };

/**
 * Proteína 1,4–2,0 g/kg/dia conforme objetivo. Com doença renal registrada, nenhuma meta é gerada
 * e o caso é encaminhado (seção 18 do roteiro).
 */
export function proteinTarget(weightKg: number, goal: Goal, opts: { kidneyDisease: boolean }): ProteinTarget {
  if (opts.kidneyDisease) {
    return { kind: "withheld", reason: "Doença renal registrada: a meta de proteína deve ser definida por médico ou nutricionista." };
  }
  const [lo, hi] =
    goal === "hypertrophy" || goal === "fat_loss" || goal === "recomposition" ? [1.6, 2.0] : [1.4, 1.6];
  return { kind: "range", minG: round(weightKg * lo), maxG: round(weightKg * hi), perKgMin: lo, perKgMax: hi };
}

export type EnergyTarget = {
  bmr: number;
  tdee: number;
  targetKcal: number;
  adjustmentPct: number;
  floorApplied: boolean;
  note: string;
};

/** Meta energética inicial: superávit moderado (hipertrofia), manutenção (recomposição/saúde) ou déficit moderado. Nunca abaixo da TMB. */
export function energyTarget(p: {
  weightKg: number;
  heightCm: number;
  age: number;
  sex: Sex;
  activity: ActivityLevel;
  goal: Goal;
}): EnergyTarget {
  const bmr = mifflinStJeor(p);
  const tdee = totalDailyEnergy(bmr, p.activity);
  const adjustmentPct = p.goal === "hypertrophy" ? 10 : p.goal === "fat_loss" ? -15 : 0;
  let targetKcal = round(tdee * (1 + adjustmentPct / 100), -1);
  let floorApplied = false;
  if (targetKcal < bmr) {
    targetKcal = round(bmr, -1);
    floorApplied = true;
  }
  return {
    bmr,
    tdee,
    targetKcal,
    adjustmentPct,
    floorApplied,
    note: "Estimativa por Mifflin-St Jeor e fator de atividade. Recalibre pela variação do peso médio semanal após 2 a 3 semanas.",
  };
}

/** Epley: carga × (1 + reps/30). Só com reps ≤ 10 e esforço registrado; caso contrário retorna null. */
export function epley1RM(loadKg: number, reps: number, opts: { rirRecorded: boolean }): number | null {
  if (!opts.rirRecorded || reps < 1 || reps > 10 || loadKg <= 0) return null;
  if (reps === 1) return round(loadKg, 1);
  return round(loadKg * (1 + reps / 30), 1);
}

export type LoadType = "barbell_total" | "per_dumbbell" | "per_side" | "machine_stack" | "bodyweight" | "band";

/** Incremento mínimo sugerido por tipo de carga (kg). */
export const LOAD_INCREMENT: Record<LoadType, number> = {
  barbell_total: 2.5,
  per_side: 1.25,
  per_dumbbell: 1,
  machine_stack: 2.5,
  bodyweight: 0,
  band: 0,
};

export type SetRecord = { loadKg: number; reps: number; rir: number | null; pain: number | null; setType: "warmup" | "working" };

export type ProgressionSuggestion =
  | { action: "increase_load"; newLoadKg: number; reason: string }
  | { action: "add_reps"; reason: string }
  | { action: "hold"; reason: string }
  | { action: "review"; reason: string };

/**
 * Progressão dupla (seção 11): todas as séries efetivas no topo da faixa, com RIR ≥ alvo e dor < 4 → sugerir aumento.
 * O código sugere; o usuário confirma.
 */
export function doubleProgression(p: {
  sets: SetRecord[];
  repMax: number;
  targetRir: number;
  loadType: LoadType;
}): ProgressionSuggestion {
  const working = p.sets.filter((s) => s.setType === "working");
  if (working.length === 0) return { action: "hold", reason: "Sem séries efetivas registradas." };
  if (working.some((s) => (s.pain ?? 0) >= 4)) {
    return { action: "review", reason: "Dor ≥ 4/10 registrada: não progredir; revisar o exercício." };
  }
  const load = Math.max(...working.map((s) => s.loadKg));
  const allTop = working.every((s) => s.reps >= p.repMax && s.loadKg === load);
  const rirOk = working.every((s) => s.rir !== null && s.rir >= p.targetRir);
  if (allTop && rirOk) {
    const inc = LOAD_INCREMENT[p.loadType];
    if (inc === 0) return { action: "add_reps", reason: "Topo da faixa atingido; para peso corporal ou elástico, progrida por variação ou amplitude." };
    return { action: "increase_load", newLoadKg: round(load + inc, 2), reason: `Todas as séries em ${p.repMax} repetições com RIR ≥ ${p.targetRir}. Volte ao início da faixa com a nova carga.` };
  }
  if (allTop && !rirOk) return { action: "hold", reason: "Topo da faixa atingido, mas com esforço acima do alvo. Mantenha a carga." };
  return { action: "add_reps", reason: "Busque mais repetições com a mesma carga até o topo da faixa." };
}

/** Séries efetivas por grupo muscular: primário = 1, secundário = 0,5. */
export function weeklyVolumeByMuscle(
  sets: { exerciseSlug: string; setType: "warmup" | "working" }[],
  catalog: Record<string, { primary: string; secondary: string[] }>,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of sets) {
    if (s.setType !== "working") continue;
    const ex = catalog[s.exerciseSlug];
    if (!ex) continue;
    out[ex.primary] = (out[ex.primary] ?? 0) + 1;
    for (const m of ex.secondary) out[m] = (out[m] ?? 0) + 0.5;
  }
  return out;
}

/** Média de peso dos últimos 7 dias com registro (exige ao menos 3 pesagens). */
export function weeklyAverageWeight(entries: { date: string; weightKg: number }[], endDate: string): number | null {
  const end = new Date(endDate + "T00:00:00").getTime();
  const start = end - 6 * 86400000;
  const inWindow = entries.filter((e) => {
    const t = new Date(e.date + "T00:00:00").getTime();
    return t >= start && t <= end;
  });
  if (inWindow.length < 3) return null;
  return round(inWindow.reduce((a, e) => a + e.weightKg, 0) / inWindow.length, 1);
}

export type HeartRateZones =
  | { kind: "zones"; hrMax: number; zones: { name: string; minBpm: number; maxBpm: number }[] }
  | { kind: "rpe_only"; reason: string };

/** FC máx estimada (208 − 0,7 × idade). Desligada com medicamento que altera a FC: usar RPE e teste da fala. */
export function heartRateZones(age: number, opts: { hrAffectingMedication: boolean }): HeartRateZones {
  if (opts.hrAffectingMedication) {
    return { kind: "rpe_only", reason: "Medicamento que altera a frequência cardíaca: use RPE e o teste da fala." };
  }
  const hrMax = round(208 - 0.7 * age);
  const z = (name: string, lo: number, hi: number) => ({ name, minBpm: round(hrMax * lo), maxBpm: round(hrMax * hi) });
  return {
    kind: "zones",
    hrMax,
    zones: [z("Leve", 0.5, 0.63), z("Moderada", 0.64, 0.76), z("Vigorosa", 0.77, 0.93)],
  };
}

/** Converte a carga registrada para carga total levantada. */
export function totalLoadKg(p: { loadType: LoadType; loadKg: number; barKg?: number }): number {
  switch (p.loadType) {
    case "per_side":
      return round((p.barKg ?? 20) + 2 * p.loadKg, 2);
    case "per_dumbbell":
      return round(2 * p.loadKg, 2);
    default:
      return p.loadKg;
  }
}

export function bmi(weightKg: number, heightCm: number): number {
  return round(weightKg / (heightCm / 100) ** 2, 1);
}
