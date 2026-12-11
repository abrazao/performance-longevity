-- Executado por tests/integration/run-rls.sh. Falha (ON_ERROR_STOP) se o isolamento entre usuários quebrar.
\set ON_ERROR_STOP 1
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.test'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.test');

insert into public.exercises (slug, name_pt, name_en, primary_muscle, load_type)
values ('leg-press', 'Leg press 45°', 'Leg press', 'quadriceps', 'machine_stack');

-- Usuário A grava dados
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
insert into public.daily_checkins (user_id, color) values ('00000000-0000-0000-0000-00000000000a', 'green');
insert into public.medications (user_id, name) values ('00000000-0000-0000-0000-00000000000a', 'losartana');
insert into public.training_programs (user_id, version, title, content) values ('00000000-0000-0000-0000-00000000000a', 1, 'Programa A', '{}');

-- Usuário B não vê nada de A
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$ begin
  if (select count(*) from public.daily_checkins) <> 0 then raise exception 'FALHA: B leu check-in de A'; end if;
  if (select count(*) from public.medications) <> 0 then raise exception 'FALHA: B leu medicamento de A'; end if;
  if (select count(*) from public.profiles) <> 1 then raise exception 'FALHA: B vê perfis de outros'; end if;
  if (select count(*) from public.exercises) <> 1 then raise exception 'FALHA: catálogo não legível'; end if;
end $$;

-- B não consegue gravar em nome de A
do $$ begin
  begin
    insert into public.medications (user_id, name) values ('00000000-0000-0000-0000-00000000000a', 'x');
    raise exception 'FALHA: B gravou em nome de A';
  exception when insufficient_privilege then null;
  end;
end $$;

-- B não atualiza nem apaga dados de A (afeta 0 linhas)
update public.medications set name = 'hack';
delete from public.daily_checkins;
-- B não aprova programa de A
do $$ begin
  begin
    perform public.approve_training_program((select id from public.training_programs limit 1));
  exception when others then null;
  end;
end $$;

-- Triagem: "sim" no PAR-Q+ não pode virar liberação automática
do $$ begin
  begin
    insert into public.screening_results (user_id, answers, any_yes, clearance)
    values ('00000000-0000-0000-0000-00000000000b', '{}', true, 'cleared');
    raise exception 'FALHA: liberação automática com PAR-Q+ positivo';
  exception when check_violation then null;
  end;
end $$;

-- Liberação: B grava a própria; não grava para A; não altera nem apaga; CRM obrigatório após sinal vermelho
insert into public.medical_clearances (user_id, scope, professional_name, professional_registry, evaluated_on, acknowledged)
values ('00000000-0000-0000-0000-00000000000b', 'screening', 'Dr. Teste', 'CREF 012345-G/SP', '2026-12-10', true);
do $$ begin
  begin
    insert into public.medical_clearances (user_id, scope, professional_name, professional_registry, evaluated_on, acknowledged)
    values ('00000000-0000-0000-0000-00000000000a', 'screening', 'Dr. Teste', 'CRM-SP 123456', '2026-12-10', true);
    raise exception 'FALHA: B gravou liberação para A';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.medical_clearances (user_id, scope, professional_name, professional_registry, evaluated_on, acknowledged)
    values ('00000000-0000-0000-0000-00000000000b', 'red_flag', 'Dr. Teste', 'CREF 012345-G/SP', '2026-12-10', true);
    raise exception 'FALHA: liberação pós-sinal vermelho sem CRM';
  exception when check_violation then null;
  end;
  begin
    insert into public.medical_clearances (user_id, scope, professional_name, professional_registry, evaluated_on, acknowledged, document_path)
    values ('00000000-0000-0000-0000-00000000000b', 'screening', 'Dr. Teste', 'CRM-SP 123456', '2026-12-10', true, '00000000-0000-0000-0000-00000000000a/x.pdf');
    raise exception 'FALHA: documento apontando para a pasta de outro usuário';
  exception when check_violation then null;
  end;
  begin
    update public.medical_clearances set evaluated_on = '2020-01-01';
    delete from public.medical_clearances;
  exception when insufficient_privilege then null;
  end;
  if (select count(*) from public.medical_clearances where evaluated_on = '2026-12-10') <> 1 then raise exception 'FALHA: liberação alterada ou apagada'; end if;
end $$;

-- Catálogo não é gravável pelo usuário
do $$ begin
  begin
    insert into public.exercises (slug, name_pt, name_en, primary_muscle, load_type) values ('x','x','x','x','bodyweight');
    raise exception 'FALHA: usuário gravou no catálogo';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A continua com seus dados intactos e pode aprovar o próprio programa
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
do $$ begin
  if (select name from public.medications) <> 'losartana' then raise exception 'FALHA: B alterou dado de A'; end if;
  if (select count(*) from public.daily_checkins) <> 1 then raise exception 'FALHA: B apagou dado de A'; end if;
  if (select count(*) from public.medical_clearances) <> 0 then raise exception 'FALHA: A vê liberação de B'; end if;
end $$;
select public.approve_training_program((select id from public.training_programs limit 1));
do $$ begin
  if (select status from public.training_programs) <> 'active' then raise exception 'FALHA: aprovação do dono'; end if;
  begin
    delete from public.audit_log;
    if (select count(*) from public.audit_log) = 0 then raise exception 'FALHA: auditoria apagável'; end if;
  end;
end $$;
reset role;
\echo 'RLS OK: isolamento entre usuários, triagem, catálogo e auditoria e liberação'
