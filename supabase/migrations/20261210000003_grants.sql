-- Privilégios explícitos (não depender dos padrões do projeto): só usuários autenticados acessam, sempre sob RLS.
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke execute on all functions in schema public from anon, public;
grant execute on function public.approve_training_program(uuid) to authenticated;
grant execute on function public.approve_nutrition_plan(uuid) to authenticated;
grant execute on function public.match_scientific_chunks(extensions.vector, int, float) to authenticated;
