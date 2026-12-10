import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

/**
 * O roteiro mestre é a fonte única e não é reduzido: os módulos são recortes por número de seção.
 * O núcleo vai em toda chamada; os módulos entram conforme a tarefa (orquestrador com módulos especializados).
 */
const DIR = path.join(process.cwd(), "src", "ai", "prompts");
const master = readFileSync(path.join(DIR, "master-prompt.md"), "utf8");
const appRules = readFileSync(path.join(DIR, "app-rules.md"), "utf8");

function sections(nums: number[]): string {
  const parts = master.split(/\n(?=### \d+\. )/);
  return parts
    .filter((p) => {
      const m = p.match(/^### (\d+)\. /);
      return m && nums.includes(Number(m[1]));
    })
    .join("\n\n");
}

export const MODULES = {
  core: [1, 2, 3, 4, 5, 25, 29],
  anamnesis: [6, 7],
  strength: [8, 9, 10, 11, 12, 13],
  clinical: [14],
  cardio_mobility: [15, 16],
  nutrition: [17, 18, 19],
  supplements: [20],
  followup: [21, 22, 23, 24],
  research: [26],
} as const;
export type ModuleName = Exclude<keyof typeof MODULES, "core">;

export const PROMPT_VERSION = "pl50-" + createHash("sha256").update(master + appRules).digest("hex").slice(0, 10);

export function buildInstructions(modules: ModuleName[]): string {
  const header = `# Título do documento: ${master.split("\n")[0].replace(/^# /, "")}`;
  const body = [sections([...MODULES.core]), ...modules.map((m) => sections([...MODULES[m]]))].join("\n\n");
  return `${header}\n\n${body}\n\n${appRules}`;
}

/** Escolhe os módulos pelo conteúdo da mensagem (roteamento barato, sem chamar modelo). */
export function routeModules(text: string, profile: { hasRheumatologicCondition: boolean }): ModuleName[] {
  const t = text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const mods = new Set<ModuleName>();
  if (/treino|exercicio|serie|carga|repetic|supino|agacha|hipertrofia|forca|progress|rir|rpe|deload/.test(t)) mods.add("strength");
  if (/comida|aliment|dieta|cardapio|refeic|proteina|caloria|macro|compras|nutri/.test(t)) mods.add("nutrition");
  if (/suplement|creatina|whey|vitamina|omega|cafeina|magnesio/.test(t)) mods.add("supplements");
  if (/cardio|caminhad|corrida|bicicleta|aerobic|esteira|mobilidade|alongament|equilibrio|flexibilidade/.test(t)) mods.add("cardio_mobility");
  if (/check-?in|semana|sono|cansad|fadiga|recupera|dor|relatorio|evolucao/.test(t)) mods.add("followup");
  if (/estudo|pesquisa|evidencia|artigo|referencia|ciencia|pubmed/.test(t)) mods.add("research");
  if (/anamnese|avaliacao|perfil/.test(t)) mods.add("anamnesis");
  if (profile.hasRheumatologicCondition) mods.add("clinical");
  if (mods.size === 0) mods.add("followup");
  return [...mods];
}
