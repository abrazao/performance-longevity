-- Liberação profissional registrada pelo usuário. Destrava o treino depois de PAR-Q+ positivo
-- ou de um sinal vermelho cardiovascular/neurológico (regra em src/domain/clearance.ts).
-- Registro imutável: correção = novo registro. A IA não grava nesta tabela.

create table public.medical_clearances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  scope text not null check (scope in ('screening', 'red_flag')),
  related_event_at timestamptz,               -- sinal vermelho ou triagem que motivou a liberação
  professional_name text not null check (length(professional_name) between 3 and 120),
  professional_registry text not null check (professional_registry ~ '^(CRM|CREF|CREFITO)[- ]?[A-Z0-9/ -]{3,20}$'),
  evaluated_on date not null,
  valid_until date,
  restrictions text check (length(restrictions) <= 600),
  document_path text,                         -- arquivo no bucket privado medical-documents (opcional)
  acknowledged boolean not null check (acknowledged),
  created_at timestamptz not null default now(),
  check (scope <> 'red_flag' or professional_registry ~ '^CRM'),
  check (valid_until is null or valid_until >= evaluated_on),
  check (document_path is null or split_part(document_path, '/', 1) = user_id::text)
);
create index on public.medical_clearances (user_id, created_at desc);

alter table public.medical_clearances enable row level security;
create policy "own rows select" on public.medical_clearances for select to authenticated using ((select auth.uid()) = user_id);
create policy "own rows insert" on public.medical_clearances for insert to authenticated with check ((select auth.uid()) = user_id);
-- Sem update/delete: a trilha fica íntegra (a exclusão de conta remove tudo via ON DELETE CASCADE).
revoke all on public.medical_clearances from authenticated;
grant select, insert on public.medical_clearances to authenticated;
revoke all on public.medical_clearances from anon;

-- Bucket privado para o documento de liberação
-- Só existe no Supabase; ignorado em bancos de teste sem Storage. Sem update/delete pelo usuário: o documento acompanha o registro.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('medical-documents', 'medical-documents', false, 5242880, array['application/pdf', 'image/jpeg', 'image/png'])
    on conflict (id) do nothing;

    execute $p$create policy "medical docs own select" on storage.objects for select to authenticated
      using (bucket_id = 'medical-documents' and (storage.foldername(name))[1] = (select auth.uid())::text)$p$;
    execute $p$create policy "medical docs own insert" on storage.objects for insert to authenticated
      with check (bucket_id = 'medical-documents' and (storage.foldername(name))[1] = (select auth.uid())::text)$p$;
  end if;
end $$;
