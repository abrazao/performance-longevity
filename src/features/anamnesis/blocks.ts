/** Definição dos blocos A–K da anamnese (seção 6 do roteiro). O formulário é renderizado a partir destes dados. */
import { CONDITIONS } from "@/domain/conditions";

export type FieldType = "text" | "textarea" | "number" | "select" | "multiselect" | "boolean" | "date" | "scale";
export type Field = {
  id: string;
  label: string;
  type: FieldType;
  options?: { value: string; label: string }[];
  unit?: string;
  min?: number;
  max?: number;
  required?: boolean;
  help?: string;
};
export type Block = { id: string; title: string; intro: string; fields: Field[] };

const opt = (pairs: [string, string][]) => pairs.map(([value, label]) => ({ value, label }));
const PAIN_REGIONS = opt([
  ["cervical", "Cervical"], ["toracica", "Torácica"], ["lombar", "Lombar"], ["ombros", "Ombros"], ["quadris", "Quadris"],
  ["joelhos", "Joelhos"], ["cotovelos", "Cotovelos"], ["punhos_maos", "Punhos e mãos"], ["tornozelos", "Tornozelos"],
]);

export const FORM_VERSION = "anamnese-v1";

export const BLOCKS: Block[] = [
  {
    id: "A",
    title: "Perfil pessoal",
    intro: "Dados básicos para os cálculos. O nome não é enviado ao modelo de IA.",
    fields: [
      { id: "display_name", label: "Como prefere ser chamado(a)", type: "text" },
      { id: "birth_date", label: "Data de nascimento", type: "date", required: true },
      { id: "sex", label: "Sexo biológico (usado nas equações)", type: "select", options: opt([["male", "Masculino"], ["female", "Feminino"]]), required: true },
      { id: "height_cm", label: "Altura", type: "number", unit: "cm", min: 100, max: 250, required: true },
      { id: "weight_kg", label: "Peso atual", type: "number", unit: "kg", min: 25, max: 350, required: true },
      { id: "usual_weight_kg", label: "Peso habitual", type: "number", unit: "kg", min: 25, max: 350 },
      { id: "occupation", label: "Profissão e rotina de trabalho", type: "textarea" },
      { id: "sitting_hours", label: "Horas sentado por dia", type: "number", unit: "h", min: 0, max: 24 },
      {
        id: "activity_level", label: "Nível habitual de atividade física", type: "select", required: true,
        options: opt([["sedentary", "Sedentário"], ["light", "Leve (1–3x/semana)"], ["moderate", "Moderado (3–5x/semana)"], ["active", "Ativo (6–7x/semana)"], ["very_active", "Muito ativo (trabalho físico + treino)"]]),
      },
      { id: "sports_history", label: "Histórico de prática esportiva", type: "textarea" },
      {
        id: "strength_experience", label: "Experiência com musculação", type: "select", required: true,
        options: opt([["none", "Nunca treinei"], ["beginner", "Menos de 1 ano"], ["intermediate", "1 a 3 anos"], ["advanced", "Mais de 3 anos, contínuo"], ["returning", "Já treinei, parado há mais de 6 meses"]]),
      },
    ],
  },
  {
    id: "B",
    title: "Objetivos",
    intro: "O que você quer alcançar e em quanto tempo.",
    fields: [
      {
        id: "main_goal", label: "Objetivo principal", type: "select", required: true,
        options: opt([["hypertrophy", "Ganhar massa muscular"], ["recomposition", "Recomposição corporal"], ["fat_loss", "Reduzir gordura"], ["health", "Saúde, força e autonomia"], ["maintenance", "Manter o que tenho"]]),
      },
      { id: "secondary_goals", label: "Objetivos secundários", type: "textarea" },
      { id: "target_weight_kg", label: "Peso desejado (se houver)", type: "number", unit: "kg", min: 25, max: 350 },
      { id: "priority_muscles", label: "Grupos musculares prioritários", type: "text" },
      { id: "strength_goals", label: "Objetivos de força", type: "textarea" },
      { id: "mobility_goals", label: "Limitações de mobilidade que deseja melhorar", type: "textarea" },
      { id: "deadline", label: "Prazo esperado", type: "text" },
      { id: "motivation", label: "Motivação", type: "textarea" },
      { id: "past_difficulties", label: "Dificuldades anteriores para manter a rotina", type: "textarea" },
    ],
  },
  {
    id: "C",
    title: "Medidas corporais",
    intro: "Preencha só o que tiver. Fotos são opcionais e ficam fora do modelo de IA.",
    fields: [
      { id: "waist_cm", label: "Cintura", type: "number", unit: "cm" },
      { id: "abdomen_cm", label: "Abdômen", type: "number", unit: "cm" },
      { id: "hip_cm", label: "Quadril", type: "number", unit: "cm" },
      { id: "chest_cm", label: "Tórax", type: "number", unit: "cm" },
      { id: "arm_cm", label: "Braço", type: "number", unit: "cm" },
      { id: "thigh_cm", label: "Coxa", type: "number", unit: "cm" },
      { id: "calf_cm", label: "Panturrilha", type: "number", unit: "cm" },
      { id: "body_fat_pct", label: "Percentual de gordura", type: "number", unit: "%" },
      { id: "lean_mass_kg", label: "Massa magra", type: "number", unit: "kg" },
      { id: "measure_method", label: "Método (bioimpedância, DEXA, fita…)", type: "text" },
    ],
  },
  {
    id: "D",
    title: "Histórico clínico",
    intro: "Marque o que um profissional de saúde já diagnosticou. Isso ajusta o que o app pode propor.",
    fields: [
      { id: "conditions", label: "Condições diagnosticadas", type: "multiselect", options: Object.entries(CONDITIONS).map(([value, c]) => ({ value, label: c.label })) },
      { id: "injuries_surgeries", label: "Lesões e cirurgias anteriores", type: "textarea" },
      { id: "chronic_pain", label: "Dores crônicas", type: "textarea" },
      { id: "medical_restrictions", label: "Restrições médicas para exercício", type: "textarea" },
      { id: "medical_followup", label: "Acompanhamento médico atual", type: "textarea" },
    ],
  },
  {
    id: "E",
    title: "Medicamentos e suplementos",
    intro: "Nunca altere medicamentos por conta própria. Liste um por linha: nome, dose, frequência.",
    fields: [
      { id: "medications", label: "Medicamentos em uso", type: "textarea", help: "Ex.: Losartana 50 mg, 1x ao dia" },
      { id: "beta_blocker", label: "Usa betabloqueador ou outro remédio que altera a frequência cardíaca?", type: "boolean" },
      { id: "hypoglycemia_risk", label: "Usa insulina ou remédio que pode causar hipoglicemia?", type: "boolean" },
      { id: "side_effects", label: "Efeitos colaterais percebidos", type: "textarea" },
      { id: "supplements", label: "Suplementos que usa", type: "textarea" },
      { id: "hormones_history", label: "Uso atual ou passado de hormônios (opcional)", type: "textarea" },
    ],
  },
  {
    id: "F",
    title: "Exames laboratoriais",
    intro: "Opcional. Não é condição para treinar. Alterações relevantes são encaminhadas ao médico.",
    fields: [
      { id: "labs_date", label: "Data dos exames mais recentes", type: "date" },
      { id: "labs_text", label: "Resultados relevantes (glicemia, HbA1c, lipídios, creatinina, TFG, vitamina D…)", type: "textarea" },
    ],
  },
  {
    id: "G",
    title: "Dores e movimento",
    intro: "Escala de dor de 0 (nenhuma) a 10 (pior possível).",
    fields: [
      { id: "pain_regions", label: "Regiões com dor", type: "multiselect", options: PAIN_REGIONS },
      { id: "pain_max", label: "Dor mais forte nas últimas 2 semanas", type: "scale", min: 0, max: 10 },
      { id: "pain_timing", label: "Quando a dor aparece", type: "select", options: opt([["during", "Durante o exercício"], ["right_after", "Logo após"], ["next_24h", "Nas 24 h seguintes"], ["rest", "Em repouso"]]) },
      { id: "morning_stiffness", label: "Rigidez ao acordar (minutos)", type: "number", unit: "min" },
      { id: "difficulty_squat", label: "Dificuldade para agachar", type: "boolean" },
      { id: "difficulty_stairs", label: "Dificuldade para subir escadas", type: "boolean" },
      { id: "difficulty_overhead", label: "Dificuldade para elevar os braços", type: "boolean" },
      { id: "difficulty_balance", label: "Dificuldade de equilíbrio", type: "boolean" },
      { id: "painful_movements", label: "Movimentos que provocam desconforto", type: "textarea" },
    ],
  },
  {
    id: "H",
    title: "Histórico de treino",
    intro: "Cargas que você já usa ajudam a evitar cargas iniciais inventadas.",
    fields: [
      { id: "current_frequency", label: "Treinos de musculação por semana hoje", type: "number", min: 0, max: 14 },
      { id: "current_exercises", label: "Exercícios, cargas, séries e repetições atuais", type: "textarea", help: "Ex.: Leg press 45°: 3x10 com 100 kg (sem contar o carrinho)" },
      { id: "rest_time", label: "Descanso entre séries", type: "text" },
      { id: "free_weights_experience", label: "Experiência com pesos livres", type: "select", options: opt([["none", "Nenhuma"], ["some", "Alguma"], ["good", "Boa"]]) },
      { id: "preferred_exercises", label: "Exercícios preferidos", type: "textarea" },
      { id: "painful_exercises", label: "Exercícios que provocam dor", type: "textarea" },
      { id: "inactivity_time", label: "Tempo sem treinar (se parado)", type: "text" },
      { id: "cardio_current", label: "Condicionamento cardiovascular atual", type: "textarea" },
    ],
  },
  {
    id: "I",
    title: "Alimentação",
    intro: "Base para o cardápio educacional. Alergias removem alimentos da base antes de qualquer sugestão.",
    fields: [
      { id: "meals_per_day", label: "Refeições por dia", type: "number", min: 1, max: 8 },
      { id: "meal_times", label: "Horários das refeições", type: "text" },
      { id: "usual_foods", label: "Alimentos que costuma comer", type: "textarea" },
      { id: "water_liters", label: "Água por dia", type: "number", unit: "L" },
      { id: "alcohol", label: "Consumo de álcool", type: "text" },
      { id: "ultraprocessed", label: "Consumo de ultraprocessados", type: "select", options: opt([["low", "Raro"], ["medium", "Algumas vezes por semana"], ["high", "Diário"]]) },
      {
        id: "allergens", label: "Alergias e intolerâncias", type: "multiselect",
        options: opt([["leite", "Leite (proteína)"], ["lactose", "Lactose"], ["gluten", "Glúten"], ["trigo", "Trigo"], ["ovo", "Ovo"], ["peixe", "Peixe"], ["amendoim", "Amendoim"], ["castanhas", "Castanhas"], ["soja", "Soja"]]),
      },
      { id: "dietary_pattern", label: "Padrão alimentar", type: "select", options: opt([["omnivore", "Onívoro"], ["vegetarian", "Vegetariano"], ["vegan", "Vegano"]]) },
      { id: "dislikes", label: "Alimentos que não come", type: "textarea" },
      { id: "budget", label: "Orçamento para alimentação", type: "select", options: opt([["low", "Apertado"], ["medium", "Médio"], ["high", "Confortável"]]) },
      { id: "cooking", label: "Disponibilidade para cozinhar", type: "select", options: opt([["none", "Quase nenhuma"], ["some", "Alguma"], ["good", "Boa"]]) },
      { id: "eating_out", label: "Refeições fora de casa por semana", type: "number", min: 0, max: 21 },
      { id: "appetite_digestion", label: "Apetite e digestão", type: "textarea" },
      { id: "diet_history", label: "Dietas anteriores", type: "textarea" },
    ],
  },
  {
    id: "J",
    title: "Sono e rotina",
    intro: "Recuperação define quanto treino você tolera.",
    fields: [
      { id: "bedtime", label: "Horário de dormir", type: "text" },
      { id: "wake_time", label: "Horário de acordar", type: "text" },
      { id: "sleep_hours", label: "Horas de sono por noite", type: "number", unit: "h", min: 0, max: 14 },
      { id: "sleep_quality", label: "Qualidade do sono", type: "scale", min: 0, max: 10 },
      { id: "night_awakenings", label: "Despertares noturnos", type: "boolean" },
      { id: "daytime_sleepiness", label: "Sonolência durante o dia", type: "boolean" },
      { id: "stress", label: "Nível de estresse", type: "scale", min: 0, max: 10 },
      { id: "fatigue", label: "Fadiga física e mental", type: "scale", min: 0, max: 10 },
      { id: "adherence_obstacles", label: "Principais obstáculos para manter a rotina", type: "textarea" },
    ],
  },
  {
    id: "K",
    title: "Estrutura e agenda",
    intro: "O programa respeita o equipamento e o tempo que você tem.",
    fields: [
      { id: "location", label: "Onde vai treinar", type: "select", required: true, options: opt([["gym", "Academia"], ["home", "Em casa"], ["both", "Os dois"]]) },
      {
        id: "equipment", label: "Equipamentos disponíveis", type: "multiselect",
        options: opt([["machine", "Máquinas de musculação"], ["cable", "Polias/cabos"], ["leg_press", "Leg press"], ["barbell", "Barra e anilhas"], ["rack", "Rack/gaiola"], ["dumbbell", "Halteres"], ["kettlebell", "Kettlebell"], ["bench", "Banco"], ["band", "Elásticos"], ["box", "Caixa/step"], ["treadmill", "Esteira"], ["bike", "Bicicleta ergométrica"]]),
      },
      { id: "weekdays", label: "Dias disponíveis", type: "multiselect", required: true, options: opt([["1", "Seg"], ["2", "Ter"], ["3", "Qua"], ["4", "Qui"], ["5", "Sex"], ["6", "Sáb"], ["0", "Dom"]]) },
      { id: "minutes_per_session", label: "Tempo máximo por sessão", type: "number", unit: "min", min: 15, max: 180, required: true },
      { id: "preferred_time", label: "Horário preferido", type: "text" },
    ],
  },
];

export type Answers = Record<string, Record<string, unknown>>;

export function blockStatus(block: Block, answers: Record<string, unknown> | undefined): "empty" | "partial" | "done" {
  if (!answers || Object.keys(answers).length === 0) return "empty";
  const missing = block.fields.filter((f) => f.required && (answers[f.id] === undefined || answers[f.id] === "" || (Array.isArray(answers[f.id]) && (answers[f.id] as unknown[]).length === 0)));
  return missing.length ? "partial" : "done";
}
