-- Base de conhecimento científico (RAG) com pgvector.
-- Dimensão 768 = modelo de embeddings padrão (nomic-embed-text no Ollama). Se trocar o modelo, ajuste a dimensão.

create extension if not exists vector with schema extensions;

create table public.scientific_documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  authors text,
  organization text,                   -- ACSM, NSCA, ISSN, TACO …
  year int,
  doi text,
  pmid text,
  url text,
  study_type text check (study_type in ('guideline', 'position_stand', 'systematic_review', 'meta_analysis', 'rct', 'observational', 'table', 'other')),
  population text,
  summary text not null,               -- abstract real (PubMed) ou resumo curado e revisado
  summary_origin text not null check (summary_origin in ('pubmed_abstract', 'curated_reviewed', 'curated_draft')),
  last_verified_at date,
  created_at timestamptz not null default now(),
  unique (doi),
  unique (pmid)
);

create table public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.scientific_documents (id) on delete cascade,
  chunk_index int not null,
  content text not null,
  embedding extensions.vector(768) not null,
  unique (document_id, chunk_index)
);
create index on public.document_chunks using hnsw (embedding extensions.vector_cosine_ops);

alter table public.scientific_documents enable row level security;
alter table public.document_chunks enable row level security;
create policy "catalog read" on public.scientific_documents for select to authenticated using (true);
create policy "catalog read" on public.document_chunks for select to authenticated using (true);

-- Busca semântica: só devolve documentos que não são rascunho.
create or replace function public.match_scientific_chunks(query_embedding extensions.vector(768), match_count int default 5, min_similarity float default 0.5)
returns table (document_id uuid, title text, organization text, year int, doi text, pmid text, url text, study_type text, content text, similarity float)
language sql stable security invoker set search_path = public, extensions as $$
  select d.id, d.title, d.organization, d.year, d.doi, d.pmid, d.url, d.study_type, c.content,
         1 - (c.embedding <=> query_embedding) as similarity
  from document_chunks c
  join scientific_documents d on d.id = c.document_id
  where d.summary_origin <> 'curated_draft'
    and 1 - (c.embedding <=> query_embedding) >= min_similarity
  order by c.embedding <=> query_embedding
  limit least(match_count, 10);
$$;
