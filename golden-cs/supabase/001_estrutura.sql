-- Golden CS · estrutura do painel de Customer Success do Golden dentro do banco do Science Play OS.
-- Leitura: quem tem a permissão cs.view. Escrita: cs.edit. Regras, configuração e acessos: administradores (is_admin).
-- Nada aqui altera tabelas, papéis ou funções que já existiam no Science Play OS.

-- ============ tabelas ============
create table public.gcs_membros (
  mid text primary key check (mid ~ '^[a-z0-9-]{1,80}$'),
  membro text not null check (length(trim(membro)) > 0),
  grupo text, nivel text, vinculo text, responsavel text,
  email text, whatsapp text, instagram text,
  aniversario text, entrada text, fim_ciclo text,
  renovacao text, pagamento text, formulario text,
  saude text, saude_motivo text, objetivo text,
  passo_cs text, passo_cs_data text, contato_data text, contato_resumo text, checkin_ultimo text,
  decisao text, obs_cs text, obs_pagto text, passo_pagto text, passo_dono text,
  aceite_whatsapp boolean not null default false,
  origem text not null default 'painel',
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid
);

create table public.gcs_docs (
  colecao text not null check (colecao in ('fichas','encontros','apelidos','grupo')),
  id text not null check (id ~ '^[A-Za-z0-9_.~:@+-]{1,120}$'),
  dados jsonb not null default '{}'::jsonb check (jsonb_typeof(dados) = 'object'),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid,
  primary key (colecao, id)
);

create table public.gcs_hotmart (
  mid text primary key,
  conta text, ultimo_acesso text, acessos text, engajamento text,
  lido_em timestamptz not null default now()
);

create table public.gcs_zoom (
  id bigint generated always as identity primary key,
  reuniao text not null,
  data text, hora text, minutos text, titulo text, anfitriao text, participantes text, nome text,
  lido_em timestamptz not null default now()
);
create index gcs_zoom_reuniao on public.gcs_zoom (reuniao);

create table public.gcs_modelos (
  id text primary key check (id ~ '^[a-z0-9_]{2,60}$'),
  nome text not null check (length(trim(nome)) between 2 and 120),
  grupo text not null default 'avisos' check (grupo in ('avisos','agendamentos','jornada','pagamento','datas','equipe')),
  canal text not null check (canal in ('whatsapp','email')),
  publico text not null check (publico in ('membro','equipe')),
  categoria text not null default 'utilidade' check (categoria = 'utilidade'),
  momento text not null default '',
  assunto text,
  corpo text not null check (length(corpo) between 10 and 4000),
  situacao text not null default 'rascunho' check (situacao in ('rascunho','pronto','em_analise','aprovado','reprovado')),
  padrao boolean not null default false,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid
);

create table public.gcs_regras (
  id text primary key check (id ~ '^[a-z0-9_]{2,60}$'),
  nome text not null,
  publico text not null check (publico in ('membro','equipe')),
  dispara text not null,
  ritmo text not null check (ritmo in ('na_hora','resumo_8h','boletim_sexta','antes_do_evento')),
  destinatarios jsonb not null default '[]'::jsonb check (jsonb_typeof(destinatarios) = 'array'),
  canal text not null default 'email' check (canal in ('email','whatsapp')),
  modelo_id text references public.gcs_modelos(id) on update cascade on delete set null,
  motor text not null default 'pendente' check (motor in ('banco','pendente')),
  ativo boolean not null default false,
  ordem int not null default 0,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid
);
create index gcs_regras_modelo on public.gcs_regras (modelo_id);

create table public.gcs_fila (
  id uuid primary key default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid(),
  regra_id text references public.gcs_regras(id) on delete set null,
  modelo_id text references public.gcs_modelos(id) on delete set null,
  canal text not null check (canal in ('whatsapp','email','helena')),
  para_tipo text not null check (para_tipo in ('membro','equipe','helena')),
  para_nome text not null check (length(trim(para_nome)) > 0),
  mid text references public.gcs_membros(mid) on update cascade on delete set null,
  assunto text,
  corpo text not null check (length(corpo) between 3 and 4000),
  agendado_para timestamptz not null default now(),
  situacao text not null default 'aguardando' check (situacao in ('aguardando','falta_configuracao','enviado','falhou','cancelado')),
  detalhe text,
  enviado_em timestamptz,
  enviado_por uuid
);
create index gcs_fila_agenda on public.gcs_fila (situacao, agendado_para);
create index gcs_fila_mid on public.gcs_fila (mid);
create index gcs_fila_regra on public.gcs_fila (regra_id);
create index gcs_fila_modelo on public.gcs_fila (modelo_id);

create table public.gcs_config (
  chave text primary key check (chave ~ '^[a-z0-9_]{2,60}$'),
  valor jsonb not null,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid
);

-- ============ nenhuma mensagem para membro é de venda: a regra vale no banco ============
create or replace function public.gcs_tem_venda(t text) returns text
language sql immutable set search_path = public as $$
  select (regexp_match(lower(coalesce(t, '')),
    '(desconto|promo[cç][aã]o|promocional|oferta|cupom|compre |comprar|adquira|garanta (j[aá] )?(a )?(sua )?vaga|[uú]ltimas vagas|vagas limitadas|[uú]ltima chance|imperd[ií]vel|pre[cç]o especial|condi[cç][aã]o especial|condi[cç][oõ]es especiais|condi[cç][oõ]es de renova[cç][aã]o|black november|black friday|upgrade|suba de n[ií]vel|renove (agora|j[aá])|proposta de renova[cç][aã]o|b[oô]nus exclusivo|indique e ganhe|aproveite|oportunidade [uú]nica|[uú]ltimo lote|virada de lote|pr[eé]-venda|por apenas|% off)'))[1];
$$;

create or replace function public.gcs_modelos_guarda() returns trigger
language plpgsql set search_path = public as $$
declare v text;
begin
  if new.publico = 'membro' then
    v := public.gcs_tem_venda(coalesce(new.nome, '') || ' ' || coalesce(new.assunto, '') || ' ' || new.corpo);
    if v is not null then
      raise exception 'Mensagem recusada: contém termo de venda (%). Nenhuma mensagem deste painel é de venda.', trim(v) using errcode = 'P0001';
    end if;
  end if;
  if new.canal = 'whatsapp' and length(new.corpo) > 1024 then
    raise exception 'O texto de uma mensagem de WhatsApp vai até 1024 caracteres.' using errcode = 'P0001';
  end if;
  if new.canal = 'email' and coalesce(trim(new.assunto), '') = '' then
    raise exception 'Mensagem de e-mail precisa de assunto.' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' then
    if new.id <> old.id then raise exception 'O identificador do modelo não muda.' using errcode = 'P0001'; end if;
    if new.padrao is distinct from old.padrao and not public.is_admin() then new.padrao := old.padrao; end if;
  end if;
  new.atualizado_em := now();
  new.atualizado_por := auth.uid();
  return new;
end $$;

create or replace function public.gcs_fila_guarda() returns trigger
language plpgsql set search_path = public as $$
declare v text;
begin
  if tg_op = 'INSERT' and auth.uid() is not null then new.criado_por := auth.uid(); end if;
  if new.para_tipo = 'membro' then
    v := public.gcs_tem_venda(coalesce(new.assunto, '') || ' ' || new.corpo);
    if v is not null then
      raise exception 'Mensagem recusada: contém termo de venda (%). Nenhuma mensagem deste painel é de venda.', trim(v) using errcode = 'P0001';
    end if;
    if new.canal = 'helena' then
      raise exception 'O canal da Helena é só para avisos internos.' using errcode = 'P0001';
    end if;
  end if;
  if (new.para_tipo = 'helena') <> (new.canal = 'helena') then
    raise exception 'Aviso para a Helena usa o canal da Helena.' using errcode = 'P0001';
  end if;
  if new.canal = 'whatsapp' and length(new.corpo) > 1024 then
    raise exception 'O texto de uma mensagem de WhatsApp vai até 1024 caracteres.' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and new.situacao = 'enviado' and old.situacao <> 'enviado' then
    new.enviado_em := coalesce(new.enviado_em, now());
    new.enviado_por := auth.uid();
  end if;
  return new;
end $$;

create trigger gcs_modelos_guarda before insert or update on public.gcs_modelos
  for each row execute function public.gcs_modelos_guarda();
create trigger gcs_fila_guarda before insert or update on public.gcs_fila
  for each row execute function public.gcs_fila_guarda();

-- ============ carimbo de quem alterou e trilha de auditoria ============
create or replace function public.gcs_carimbo() returns trigger
language plpgsql set search_path = public as $$
begin
  new.atualizado_em := now();
  new.atualizado_por := auth.uid();
  return new;
end $$;

create trigger gcs_membros_carimbo before insert or update on public.gcs_membros for each row execute function public.gcs_carimbo();
create trigger gcs_docs_carimbo before insert or update on public.gcs_docs for each row execute function public.gcs_carimbo();
create trigger gcs_regras_carimbo before insert or update on public.gcs_regras for each row execute function public.gcs_carimbo();
create trigger gcs_config_carimbo before insert or update on public.gcs_config for each row execute function public.gcs_carimbo();

create or replace function public.gcs_auditoria() returns trigger
language plpgsql security definer set search_path = public as $$
declare j jsonb; a jsonb; v_id text; v_old jsonb; v_new jsonb;
begin
  if tg_op = 'DELETE' then j := to_jsonb(old); else j := to_jsonb(new); end if;
  if auth.uid() is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  v_id := coalesce(j ->> 'mid', j ->> 'chave', j ->> 'id');
  if tg_op = 'UPDATE' then
    a := to_jsonb(old);
    select jsonb_object_agg(key, value) into v_new from jsonb_each(j)
      where a -> key is distinct from value and key not in ('atualizado_em', 'atualizado_por');
    if v_new is null then return new; end if;
    select jsonb_object_agg(key, a -> key) into v_old from jsonb_object_keys(v_new) as key;
  elsif tg_op = 'INSERT' then
    v_new := j;
  else
    v_old := j;
  end if;
  perform public.log_action('gcs.' || lower(tg_op), tg_table_name::text, v_id, v_old, v_new, '{}'::jsonb);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create trigger gcs_membros_auditoria after insert or update or delete on public.gcs_membros for each row execute function public.gcs_auditoria();
create trigger gcs_regras_auditoria after insert or update or delete on public.gcs_regras for each row execute function public.gcs_auditoria();
create trigger gcs_config_auditoria after insert or update or delete on public.gcs_config for each row execute function public.gcs_auditoria();
create trigger gcs_modelos_auditoria after insert or update or delete on public.gcs_modelos for each row execute function public.gcs_auditoria();

-- ============ pagamento com problema: o banco coloca os avisos na fila, com a Helena ============
create or replace function public.gcs_pagamento_problema(t text) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(t, '') ~* '(atraso|recusad|aguardando pagamento)';
$$;

create or replace function public.gcs_membros_pagamento() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r record;
  d text;
  canais jsonb;
  ligado boolean;
  txt text;
begin
  if not public.gcs_pagamento_problema(new.pagamento) then return new; end if;
  if old.pagamento is not distinct from new.pagamento then return new; end if;
  select * into r from public.gcs_regras where id = 'pagamento_problema' and ativo;
  if not found then return new; end if;
  select valor into canais from public.gcs_config where chave = 'canais';
  txt := 'Pagamento com problema · ' || new.membro || coalesce(' · ' || new.nivel, '') || ' · ' || new.pagamento
      || case when coalesce(old.pagamento, '') <> '' then ' (antes: ' || old.pagamento || ')' else '' end
      || coalesce(' · ' || nullif(new.passo_pagto, ''), '');
  for d in select jsonb_array_elements_text(r.destinatarios) loop
    if lower(d) = 'helena' then
      ligado := coalesce((canais ->> 'helena')::boolean, false);
      insert into public.gcs_fila (regra_id, canal, para_tipo, para_nome, mid, assunto, corpo, situacao, detalhe)
      values (r.id, 'helena', 'helena', 'Helena', new.mid, 'Pagamento com problema', txt,
        case when ligado then 'aguardando' else 'falta_configuracao' end,
        case when ligado then null else 'A ponte com a Helena ainda não foi conectada.' end);
    else
      ligado := coalesce((canais ->> r.canal)::boolean, false);
      insert into public.gcs_fila (regra_id, canal, para_tipo, para_nome, mid, assunto, corpo, situacao, detalhe)
      values (r.id, r.canal, 'equipe', d, new.mid, 'Pagamento com problema', txt,
        case when ligado then 'aguardando' else 'falta_configuracao' end,
        case when ligado then null else 'O canal de avisos da equipe ainda não foi conectado.' end);
    end if;
  end loop;
  return new;
end $$;

create trigger gcs_membros_pagamento after update of pagamento on public.gcs_membros
  for each row execute function public.gcs_membros_pagamento();

-- ============ segurança por linha ============
alter table public.gcs_membros enable row level security;
alter table public.gcs_docs enable row level security;
alter table public.gcs_hotmart enable row level security;
alter table public.gcs_zoom enable row level security;
alter table public.gcs_modelos enable row level security;
alter table public.gcs_regras enable row level security;
alter table public.gcs_fila enable row level security;
alter table public.gcs_config enable row level security;

create policy gcs_membros_ler on public.gcs_membros for select to authenticated using ((select public.has_permission('cs.view')));
create policy gcs_membros_incluir on public.gcs_membros for insert to authenticated with check ((select public.has_permission('cs.edit')));
create policy gcs_membros_alterar on public.gcs_membros for update to authenticated using ((select public.has_permission('cs.edit'))) with check ((select public.has_permission('cs.edit')));
create policy gcs_membros_apagar on public.gcs_membros for delete to authenticated using ((select public.is_admin()));

create policy gcs_docs_ler on public.gcs_docs for select to authenticated using ((select public.has_permission('cs.view')));
create policy gcs_docs_incluir on public.gcs_docs for insert to authenticated with check ((select public.has_permission('cs.edit')));
create policy gcs_docs_alterar on public.gcs_docs for update to authenticated using ((select public.has_permission('cs.edit'))) with check ((select public.has_permission('cs.edit')));
create policy gcs_docs_apagar on public.gcs_docs for delete to authenticated using ((select public.has_permission('cs.edit')));

create policy gcs_hotmart_ler on public.gcs_hotmart for select to authenticated using ((select public.has_permission('cs.view')));
create policy gcs_hotmart_incluir on public.gcs_hotmart for insert to authenticated with check ((select public.is_admin()));
create policy gcs_hotmart_alterar on public.gcs_hotmart for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy gcs_hotmart_apagar on public.gcs_hotmart for delete to authenticated using ((select public.is_admin()));

create policy gcs_zoom_ler on public.gcs_zoom for select to authenticated using ((select public.has_permission('cs.view')));
create policy gcs_zoom_incluir on public.gcs_zoom for insert to authenticated with check ((select public.is_admin()));
create policy gcs_zoom_alterar on public.gcs_zoom for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy gcs_zoom_apagar on public.gcs_zoom for delete to authenticated using ((select public.is_admin()));

create policy gcs_modelos_ler on public.gcs_modelos for select to authenticated using ((select public.has_permission('cs.view')));
create policy gcs_modelos_incluir on public.gcs_modelos for insert to authenticated with check ((select public.has_permission('cs.edit')) and not padrao);
create policy gcs_modelos_alterar on public.gcs_modelos for update to authenticated using ((select public.has_permission('cs.edit'))) with check ((select public.has_permission('cs.edit')));
create policy gcs_modelos_apagar on public.gcs_modelos for delete to authenticated using ((select public.has_permission('cs.edit')) and not padrao);

create policy gcs_regras_ler on public.gcs_regras for select to authenticated using ((select public.has_permission('cs.view')));
create policy gcs_regras_incluir on public.gcs_regras for insert to authenticated with check ((select public.is_admin()));
create policy gcs_regras_alterar on public.gcs_regras for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy gcs_regras_apagar on public.gcs_regras for delete to authenticated using ((select public.is_admin()));

create policy gcs_fila_ler on public.gcs_fila for select to authenticated using ((select public.has_permission('cs.view')));
create policy gcs_fila_incluir on public.gcs_fila for insert to authenticated with check ((select public.has_permission('cs.edit')));
create policy gcs_fila_alterar on public.gcs_fila for update to authenticated using ((select public.has_permission('cs.edit'))) with check ((select public.has_permission('cs.edit')));
create policy gcs_fila_apagar on public.gcs_fila for delete to authenticated using ((select public.is_admin()));

create policy gcs_config_ler on public.gcs_config for select to authenticated using ((select public.has_permission('cs.view')));
create policy gcs_config_incluir on public.gcs_config for insert to authenticated with check ((select public.is_admin()));
create policy gcs_config_alterar on public.gcs_config for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy gcs_config_apagar on public.gcs_config for delete to authenticated using ((select public.is_admin()));

revoke all on public.gcs_membros, public.gcs_docs, public.gcs_hotmart, public.gcs_zoom, public.gcs_modelos, public.gcs_regras, public.gcs_fila, public.gcs_config from anon, authenticated;
grant select, insert, update, delete on public.gcs_membros, public.gcs_docs, public.gcs_hotmart, public.gcs_zoom, public.gcs_modelos, public.gcs_regras, public.gcs_fila, public.gcs_config to authenticated;

-- ============ funções que o aplicativo chama ============
create or replace function public.gcs_eu() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', auth.uid(),
    'nome', (select name from public.profiles where id = auth.uid()),
    'email', (select email from public.profiles where id = auth.uid()),
    'ver', public.has_permission('cs.view'),
    'editar', public.has_permission('cs.edit'),
    'master', public.is_admin());
$$;

-- Junta um pedaço ao registro sem apagar o resto: objetos se somam, listas e valores são trocados.
create or replace function public.gcs_jsonb_mescla(a jsonb, b jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select case
    when jsonb_typeof(a) = 'object' and jsonb_typeof(b) = 'object' then (
      select coalesce(jsonb_object_agg(k,
        case
          when not (b ? k) then a -> k
          when (a ? k) and jsonb_typeof(a -> k) = 'object' and jsonb_typeof(b -> k) = 'object' then public.gcs_jsonb_mescla(a -> k, b -> k)
          else b -> k
        end), '{}'::jsonb)
      from (select jsonb_object_keys(a) as k union select jsonb_object_keys(b)) t)
    else b
  end;
$$;

create or replace function public.gcs_doc_mesclar(p_colecao text, p_id text, p_pedaco jsonb) returns jsonb
language plpgsql set search_path = public as $$
declare v jsonb;
begin
  if jsonb_typeof(p_pedaco) <> 'object' then raise exception 'Pedaço inválido.' using errcode = 'P0001'; end if;
  select dados into v from public.gcs_docs where colecao = p_colecao and id = p_id for update;
  if not found then raise exception 'Registro não encontrado.' using errcode = 'P0002'; end if;
  v := public.gcs_jsonb_mescla(v, p_pedaco);
  update public.gcs_docs set dados = v where colecao = p_colecao and id = p_id;
  if not found then raise exception 'Sem permissão para alterar.' using errcode = '42501'; end if;
  return v;
end $$;

-- Pessoas do Science Play OS e o acesso de cada uma ao painel (só o administrador master recebe linhas)
create or replace function public.gcs_usuarios()
returns table (id uuid, nome text, email text, papeis text, acesso text, por text, confirmado boolean, ultimo_login timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.email, p.role,
    case
      when string_to_array(p.role, ',') && array['super_admin','ceo','admin'] then 'master'
      when exists (select 1 from public.role_permissions rp where rp.role_name = any(string_to_array(p.role, ',')) and rp.permission_code in ('cs.edit','*')) then 'cs'
      when exists (select 1 from public.role_permissions rp where rp.role_name = any(string_to_array(p.role, ',')) and rp.permission_code = 'cs.view') then 'leitura'
      else 'sem_acesso'
    end,
    (select string_agg(distinct rp.role_name, ', ' order by rp.role_name) from public.role_permissions rp
      where rp.role_name = any(string_to_array(p.role, ',')) and rp.permission_code in ('cs.view','cs.edit','*')),
    u.email_confirmed_at is not null,
    u.last_sign_in_at
  from public.profiles p
  join auth.users u on u.id = p.id
  where public.is_admin()
  order by p.name;
$$;

-- O administrador master define o acesso de cada pessoa ao painel de CS, sem mexer nos outros papéis dela
create or replace function public.gcs_definir_acesso(p_id uuid, p_acesso text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old text; v_roles text[]; v_new text; v_efetivo text;
begin
  if not public.is_admin() then raise exception 'Só o administrador master muda acessos.' using errcode = '42501'; end if;
  if p_acesso not in ('cs','leitura','sem_acesso') then raise exception 'Acesso inválido.' using errcode = 'P0001'; end if;
  select role into v_old from public.profiles where id = p_id for update;
  if v_old is null then raise exception 'Pessoa não encontrada.' using errcode = 'P0002'; end if;
  if string_to_array(v_old, ',') && array['super_admin','ceo','admin'] then
    raise exception 'O acesso de um administrador master é definido no Science Play OS.' using errcode = 'P0001';
  end if;
  v_roles := array(select trim(x) from unnest(string_to_array(v_old, ',')) x where trim(x) not in ('cs_manager','cs_operator','support_operator') and trim(x) <> '');
  if p_acesso = 'cs' then v_roles := v_roles || 'cs_manager'::text;
  elsif p_acesso = 'leitura' then v_roles := v_roles || 'support_operator'::text;
  end if;
  if coalesce(array_length(v_roles, 1), 0) = 0 then v_roles := array['member']; end if;
  v_new := array_to_string(v_roles, ',');
  if not public.validate_roles(v_new) then raise exception 'Combinação de papéis inválida.' using errcode = 'P0001'; end if;
  update public.profiles set role = v_new where id = p_id;
  perform public.log_action('gcs.acesso', 'profiles', p_id::text, jsonb_build_object('role', v_old), jsonb_build_object('role', v_new), jsonb_build_object('pedido', p_acesso));
  select case
      when exists (select 1 from public.role_permissions rp where rp.role_name = any(v_roles) and rp.permission_code in ('cs.edit','*')) then 'cs'
      when exists (select 1 from public.role_permissions rp where rp.role_name = any(v_roles) and rp.permission_code = 'cs.view') then 'leitura'
      else 'sem_acesso' end into v_efetivo;
  return jsonb_build_object('papeis', v_new, 'acesso', v_efetivo, 'pedido', p_acesso);
end $$;

revoke execute on function public.gcs_eu() from public, anon;
revoke execute on function public.gcs_usuarios() from public, anon;
revoke execute on function public.gcs_definir_acesso(uuid, text) from public, anon;
revoke execute on function public.gcs_doc_mesclar(text, text, jsonb) from public, anon;
revoke execute on function public.gcs_membros_pagamento() from public, anon, authenticated;
revoke execute on function public.gcs_auditoria() from public, anon, authenticated;
grant execute on function public.gcs_eu() to authenticated;
grant execute on function public.gcs_usuarios() to authenticated;
grant execute on function public.gcs_definir_acesso(uuid, text) to authenticated;
grant execute on function public.gcs_doc_mesclar(text, text, jsonb) to authenticated;
-- as funções de apoio não ficam abertas para visitante
revoke execute on function public.gcs_tem_venda(text) from public, anon;
revoke execute on function public.gcs_pagamento_problema(text) from public, anon;
revoke execute on function public.gcs_jsonb_mescla(jsonb, jsonb) from public, anon;
grant execute on function public.gcs_tem_venda(text) to authenticated, service_role;
grant execute on function public.gcs_pagamento_problema(text) to authenticated, service_role;
grant execute on function public.gcs_jsonb_mescla(jsonb, jsonb) to authenticated, service_role;

-- ============ atualização ao vivo entre quem está com o painel aberto ============
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.gcs_membros, public.gcs_docs, public.gcs_fila, public.gcs_modelos, public.gcs_regras;
  end if;
end $$;
