import { z } from "zod";

export const evidenceSchema = z.object({
  title: z.string().min(3),
  year: z.number().int().min(1950).max(2100).nullable(),
  doi: z.string().nullable(),
  pmid: z.string().nullable(),
  confidence: z.enum(["alta", "moderada", "baixa", "insuficiente"]),
});

export const plannedExerciseSchema = z.object({
  exerciseSlug: z.string().describe("slug do exercício, exatamente como na lista de exercícios permitidos"),
  warmupSets: z.number().int().min(0).max(5),
  workingSets: z.number().int().min(1).max(8),
  repMin: z.number().int().min(1).max(30),
  repMax: z.number().int().min(1).max(30),
  targetRir: z.number().int().min(0).max(5),
  restSeconds: z.number().int().min(30).max(300),
  cadence: z.string().nullable(),
  plannedLoadKg: z
    .number()
    .min(0)
    .max(500)
    .nullable()
    .describe("null quando não houver histórico de carga do usuário para este exercício: o app pede sessão de calibração"),
  notes: z.string().max(500).nullable().describe("cuidados específicos, amplitude, respiração"),
});

export const trainingProposalSchema = z
  .object({
    title: z.string().min(3).max(120),
    phase: z.enum(["adaptacao_calibracao", "desenvolvimento_tecnico", "hipertrofia", "forca", "recuperacao"]),
    split: z.string().describe("ex.: Full Body, Upper/Lower, A/B"),
    days: z
      .array(
        z.object({
          name: z.string().min(1).max(60),
          weekday: z.number().int().min(0).max(6).nullable(),
          exercises: z.array(plannedExerciseSchema).min(2).max(10),
        }),
      )
      .min(1)
      .max(6),
    rationale: z.string().min(20),
    expectedImpact: z.string().min(10),
    cautions: z.string().min(10),
    progressionCriteria: z.string().min(10),
    comparisonWithPrevious: z.string().nullable(),
    evidence: z.array(evidenceSchema).max(8),
  })
  .superRefine((p, ctx) => {
    p.days.forEach((d, i) =>
      d.exercises.forEach((e, j) => {
        if (e.repMax < e.repMin) ctx.addIssue({ code: "custom", message: "repMax < repMin", path: ["days", i, "exercises", j] });
      }),
    );
  });
export type TrainingProposal = z.infer<typeof trainingProposalSchema>;

export const menuItemSchema = z.object({
  foodId: z.string().describe("id do alimento, exatamente como na lista de alimentos permitidos"),
  grams: z.number().min(1).max(1000).describe("peso em gramas no estado indicado na base (cru/cozido)"),
  householdMeasure: z.string().max(60).optional(),
});

export const nutritionProposalSchema = z.object({
  days: z
    .array(
      z.object({
        label: z.string().min(2).max(60),
        dayType: z.enum(["training", "rest", "weekend", "short_on_time", "restaurant", "travel"]),
        meals: z
          .array(
            z.object({
              name: z.string().min(2).max(40),
              time: z.string().max(10).optional(),
              items: z.array(menuItemSchema).min(1).max(10),
              substitutions: z.array(z.string().max(160)).max(6).optional(),
              preparation: z.string().max(400).optional(),
            }),
          )
          .min(3)
          .max(7),
      }),
    )
    .min(2)
    .max(6),
  rationale: z.string().min(20),
  restaurantTips: z.array(z.string().max(200)).max(6),
  travelTips: z.array(z.string().max(200)).max(6),
});
export type NutritionProposal = z.infer<typeof nutritionProposalSchema>;

export const weeklyDecisionSchema = z.object({
  decision: z.enum(["maintain", "progress", "adjust", "reduce", "suspend_exercise", "refer"]),
  rationale: z.string().min(20),
  exercisesToSuspend: z.array(z.string()).max(5),
  nextWeekFocus: z.string().min(5),
});
export type WeeklyDecision = z.infer<typeof weeklyDecisionSchema>;
