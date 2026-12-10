import "server-only";
import { embed } from "ai";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getEmbeddingModel } from "./provider";
import { env } from "@/lib/env";

/** Remove marcações que poderiam ser lidas como instruções (defesa contra prompt injection em documentos). */
export function sanitizeRetrieved(text: string, max = 1500): string {
  return text
    .replace(/<\/?[a-z][^>]*>/gi, " ")
    .replace(/\b(ignore|desconsidere|esqueça)\b[^.]{0,80}\b(instru|regras|prompt)[^.]*\./gi, "[trecho removido]")
    .replace(/\s+/g, " ")
    .slice(0, max);
}

export type RetrievedReference = {
  title: string;
  organization: string | null;
  year: number | null;
  doi: string | null;
  pmid: string | null;
  url: string | null;
  studyType: string | null;
  excerpt: string;
  similarity: number;
};

export async function searchKnowledgeBase(supabase: SupabaseClient, query: string, k = 5): Promise<RetrievedReference[]> {
  const { embedding } = await embed({ model: getEmbeddingModel(), value: query });
  const { data, error } = await supabase.rpc("match_scientific_chunks", { query_embedding: embedding, match_count: k, min_similarity: 0.5 });
  if (error) throw new Error("Falha na busca da base de conhecimento");
  return (data ?? []).map((r: Record<string, unknown>) => ({
    title: String(r.title),
    organization: (r.organization as string) ?? null,
    year: (r.year as number) ?? null,
    doi: (r.doi as string) ?? null,
    pmid: (r.pmid as string) ?? null,
    url: (r.url as string) ?? null,
    studyType: (r.study_type as string) ?? null,
    excerpt: sanitizeRetrieved(String(r.content)),
    similarity: Math.round(Number(r.similarity) * 100) / 100,
  }));
}

// ---------------------------------------------------------------------------
// PubMed (NCBI E-utilities, gratuito). Sem chave: até 3 requisições/s; com NCBI_API_KEY: 10/s.
// Só a consulta (termos de pesquisa) sai do servidor; nenhum dado do usuário é enviado.
// ---------------------------------------------------------------------------
const EUTILS = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils";

function eutilsParams(extra: Record<string, string>) {
  const p = new URLSearchParams({ db: "pubmed", retmode: "json", tool: "performance-longevity-50", ...extra });
  if (env.NCBI_API_KEY) p.set("api_key", env.NCBI_API_KEY);
  if (env.NCBI_TOOL_EMAIL) p.set("email", env.NCBI_TOOL_EMAIL);
  return p;
}

export type PubMedHit = { pmid: string; title: string; journal: string; year: number | null; doi: string | null; publicationTypes: string[]; url: string };

export async function searchPubMed(query: string, opts: { max?: number; reviewsOnly?: boolean } = {}): Promise<PubMedHit[]> {
  const term = opts.reviewsOnly
    ? `(${query}) AND (systematic review[pt] OR meta-analysis[pt] OR practice guideline[pt] OR guideline[pt])`
    : query;
  const s = await fetch(`${EUTILS}/esearch.fcgi?${eutilsParams({ term, retmax: String(Math.min(opts.max ?? 5, 10)), sort: "relevance" })}`, {
    signal: AbortSignal.timeout(10000),
  });
  if (!s.ok) throw new Error(`PubMed indisponível (${s.status})`);
  const ids: string[] = (await s.json())?.esearchresult?.idlist ?? [];
  if (!ids.length) return [];
  const r = await fetch(`${EUTILS}/esummary.fcgi?${eutilsParams({ id: ids.join(",") })}`, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`PubMed indisponível (${r.status})`);
  const j = (await r.json())?.result ?? {};
  return ids
    .map((id) => j[id])
    .filter(Boolean)
    .map((d: Record<string, unknown>) => {
      const articleIds = (d.articleids as { idtype: string; value: string }[]) ?? [];
      const year = Number(String(d.pubdate ?? "").slice(0, 4));
      return {
        pmid: String(d.uid),
        title: sanitizeRetrieved(String(d.title ?? ""), 300),
        journal: String(d.fulljournalname ?? d.source ?? ""),
        year: Number.isFinite(year) && year > 1900 ? year : null,
        doi: articleIds.find((a) => a.idtype === "doi")?.value ?? null,
        publicationTypes: (d.pubtype as string[]) ?? [],
        url: `https://pubmed.ncbi.nlm.nih.gov/${d.uid}/`,
      };
    });
}

/** Busca o abstract (texto) de um PMID. Usado pelo script de ingestão da base. */
export async function fetchPubMedAbstract(pmid: string): Promise<string> {
  const p = eutilsParams({ id: pmid, rettype: "abstract", retmode: "text" });
  const r = await fetch(`${EUTILS}/efetch.fcgi?${p}`, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`PubMed indisponível (${r.status})`);
  return r.text();
}
