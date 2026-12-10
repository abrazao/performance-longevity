/** Catálogo de condições do Bloco D, com efeitos em código (contraindicações e salvaguardas nutricionais). */

export type ConditionCode =
  | "hypertension"
  | "diabetes_insulin"
  | "diabetes_sulfonylurea"
  | "diabetes_other"
  | "insulin_resistance"
  | "dyslipidemia"
  | "cardiovascular_disease"
  | "kidney_disease"
  | "liver_disease"
  | "autoimmune_disease"
  | "ankylosing_spondylitis"
  | "arthritis"
  | "osteoarthritis"
  | "fibromyalgia"
  | "osteopenia"
  | "osteoporosis"
  | "disc_herniation"
  | "respiratory_limitation"
  | "falls_history"
  | "family_cv_history"
  | "eating_disorder_history"
  | "unexplained_weight_loss"
  | "anticoagulant_use";

export const CONDITIONS: Record<ConditionCode, { label: string; contraindicationTags: string[]; nutritionRisk: boolean }> = {
  hypertension: { label: "Hipertensão arterial", contraindicationTags: [], nutritionRisk: false },
  diabetes_insulin: { label: "Diabetes com uso de insulina", contraindicationTags: [], nutritionRisk: true },
  diabetes_sulfonylurea: { label: "Diabetes com uso de sulfonilureia (ex.: glibenclamida, gliclazida)", contraindicationTags: [], nutritionRisk: true },
  diabetes_other: { label: "Diabetes (outros tratamentos)", contraindicationTags: [], nutritionRisk: false },
  insulin_resistance: { label: "Resistência à insulina", contraindicationTags: [], nutritionRisk: false },
  dyslipidemia: { label: "Dislipidemia", contraindicationTags: [], nutritionRisk: false },
  cardiovascular_disease: { label: "Doença cardiovascular", contraindicationTags: ["max_effort_isometric"], nutritionRisk: false },
  kidney_disease: { label: "Doença renal", contraindicationTags: [], nutritionRisk: true },
  liver_disease: { label: "Doença hepática", contraindicationTags: [], nutritionRisk: true },
  autoimmune_disease: { label: "Doença autoimune", contraindicationTags: [], nutritionRisk: false },
  ankylosing_spondylitis: { label: "Espondilite anquilosante", contraindicationTags: ["forced_spinal_flexion", "high_impact", "spinal_manipulation"], nutritionRisk: false },
  arthritis: { label: "Artrite", contraindicationTags: ["high_impact"], nutritionRisk: false },
  osteoarthritis: { label: "Artrose", contraindicationTags: ["high_impact"], nutritionRisk: false },
  fibromyalgia: { label: "Fibromialgia", contraindicationTags: [], nutritionRisk: false },
  osteopenia: { label: "Osteopenia", contraindicationTags: ["loaded_spinal_flexion"], nutritionRisk: false },
  osteoporosis: { label: "Osteoporose", contraindicationTags: ["loaded_spinal_flexion", "forced_spinal_flexion", "high_impact"], nutritionRisk: false },
  disc_herniation: { label: "Hérnia de disco", contraindicationTags: ["loaded_spinal_flexion", "heavy_axial_load"], nutritionRisk: false },
  respiratory_limitation: { label: "Limitação respiratória", contraindicationTags: [], nutritionRisk: false },
  falls_history: { label: "Histórico de quedas", contraindicationTags: ["unstable_surface_unsupported"], nutritionRisk: false },
  family_cv_history: { label: "Histórico familiar cardiovascular relevante", contraindicationTags: [], nutritionRisk: false },
  eating_disorder_history: { label: "Histórico de transtorno alimentar", contraindicationTags: [], nutritionRisk: true },
  unexplained_weight_loss: { label: "Perda de peso recente sem explicação", contraindicationTags: [], nutritionRisk: true },
  anticoagulant_use: { label: "Uso de anticoagulante", contraindicationTags: [], nutritionRisk: true },
};

export function contraindicationTagsFor(codes: string[]): Set<string> {
  const tags = new Set<string>();
  for (const c of codes) for (const t of CONDITIONS[c as ConditionCode]?.contraindicationTags ?? []) tags.add(t);
  return tags;
}
