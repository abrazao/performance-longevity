#!/usr/bin/env node
/**
 * Ingestão da base de conhecimento a partir do PubMed (dados reais, com PMID e DOI verificáveis).
 * Requer: Ollama com o modelo de embeddings (ollama pull nomic-embed-text) e SUPABASE_SECRET_KEY no .env.local.
 * Uso: node --env-file=.env.local scripts/ingest-knowledge.mjs
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const EUTILS = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const base = (process.env.LLM_BASE_URL ?? "http://localhost:11434/v1").replace(/\/$/, "");
const embedModel = process.env.LLM_EMBEDDING_MODEL ?? "nomic-embed-text";
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const { sources } = JSON.parse(readFileSync(new URL("./knowledge-sources.json", import.meta.url), "utf8"));

function params(extra) {
  const p = new URLSearchParams({ db: "pubmed", tool: "performance-longevity-50", ...extra });
  if (process.env.NCBI_API_KEY) p.set("api_key", process.env.NCBI_API_KEY);
  return p;
}

async function embed(text) {
  const r = await fetch(`${base}/embeddings`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.LLM_API_KEY || "ollama"}` }, body: JSON.stringify({ model: embedModel, input: text }) });
  if (!r.ok) throw new Error(`Embeddings falharam (${r.status}). O Ollama está rodando? ollama pull ${embedModel}`);
  return (await r.json()).data[0].embedding;
}

function chunks(text, size = 1200) {
  const out = [];
  const paras = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  let cur = "";
  for (const p of paras) {
    if ((cur + "\n\n" + p).length > size && cur) { out.push(cur); cur = p; } else cur = cur ? cur + "\n\n" + p : p;
  }
  if (cur) out.push(cur);
  return out;
}

for (const src of sources) {
  const s = await (await fetch(`${EUTILS}/esearch.fcgi?${params({ term: src.term, retmax: String(src.max ?? 1), retmode: "json", sort: "relevance" })}`)).json();
  const ids = s?.esearchresult?.idlist ?? [];
  await sleep(400);
  if (!ids.length) { console.log(`– Nada encontrado: ${src.term}`); continue; }
  const sum = (await (await fetch(`${EUTILS}/esummary.fcgi?${params({ id: ids.join(","), retmode: "json" })}`)).json()).result;
  await sleep(400);
  for (const id of ids) {
    const d = sum[id];
    const abstract = await (await fetch(`${EUTILS}/efetch.fcgi?${params({ id, rettype: "abstract", retmode: "text" })}`)).text();
    await sleep(400);
    const doi = (d.articleids ?? []).find((a) => a.idtype === "doi")?.value ?? null;
    const year = Number(String(d.pubdate ?? "").slice(0, 4)) || null;
    const { data: doc, error } = await supabase
      .from("scientific_documents")
      .upsert({ title: d.title, authors: (d.authors ?? []).map((a) => a.name).slice(0, 8).join(", "), organization: src.organization, year, doi, pmid: String(id), url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`, study_type: src.study_type, summary: abstract.slice(0, 20000), summary_origin: "pubmed_abstract", last_verified_at: new Date().toISOString().slice(0, 10) }, { onConflict: "pmid" })
      .select("id")
      .single();
    if (error) { console.error(`✗ ${id}: ${error.message}`); continue; }
    await supabase.from("document_chunks").delete().eq("document_id", doc.id);
    const parts = chunks(`${d.title}\n\n${abstract}`);
    for (const [i, c] of parts.entries()) {
      await supabase.from("document_chunks").insert({ document_id: doc.id, chunk_index: i, content: c, embedding: await embed(c) });
    }
    console.log(`✓ PMID ${id} (${year}) ${d.title.slice(0, 80)} · ${parts.length} trechos`);
  }
}
console.log("Concluído. Revise os documentos em scientific_documents antes de usar em produção.");
