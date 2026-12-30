-- Golden CS · entrada da Hotmart (webhook).
-- A Hotmart avisa cada evento de compra e de assinatura. Só os produtos do ecossistema Golden entram.
-- O e-mail do comprador liga o evento ao membro da carteira; a situação de pagamento muda sozinha
-- e o gatilho de pagamento já existente avisa Yasmin, Brunno e Helena.
-- Quem chama é a função gcs-hotmart, com a chave de serviço, depois de conferir o token da Hotmart.

create table public.gcs_hotmart_eventos (
  id bigint generated always as identity primary key,
  chave text not null unique,
  evento text not null,
  transacao text,
  produto text,
  email text,
  nome text,
  mid text references public.gcs_membros(mid) on update cascade on delete set null,
  situacao text not null check (situacao in ('aplicado','sem_mudanca','sem_membro','ignorado')),
  pagamento_antes text,
  pagamento_depois text,
  ocorrido_em timestamptz,
  recebido_em timestamptz not null default now()
);
create index gcs_hotmart_eventos_mid on public.gcs_hotmart_eventos (mid);
create index gcs_hotmart_eventos_recebido on public.gcs_hotmart_eventos (recebido_em desc);

alter table public.gcs_hotmart_eventos enable row level security;
create policy gcs_hotmart_eventos_ler on public.gcs_hotmart_eventos for select to authenticated using ((select public.has_permission('cs.view')));
revoke all on public.gcs_hotmart_eventos from anon, authenticated;
grant select on public.gcs_hotmart_eventos to authenticated;

insert into public.gcs_config (chave, valor) values
('hotmart', '{"ligado": false, "produtos": "(ecossistema.*golden|^\\s*a mesa\\s*$)"}')
on conflict (chave) do nothing;

create or replace function public.gcs_hotmart_receber(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_evento text := upper(coalesce(p->>'event', ''));
  v_chave text := coalesce(nullif(p->>'id', ''), md5(p::text));
  v_dados jsonb := coalesce(p->'data', '{}'::jsonb);
  v_produto text := coalesce(v_dados->'product'->>'name', '');
  v_email text := lower(trim(coalesce(v_dados->'buyer'->>'email', v_dados->'user'->>'email', v_dados->'subscriber'->>'email', '')));
  v_nome text := coalesce(v_dados->'buyer'->>'name', v_dados->'user'->>'name', v_dados->'subscriber'->>'name');
  v_trans text := v_dados->'purchase'->>'transaction';
  v_ocorrido timestamptz;
  v_cfg jsonb;
  v_padrao text;
  m record;
  v_novo text;
  v_situacao text;
  v_alerta text;
  r record;
  d text;
  canais jsonb;
begin
  if v_evento = '' then raise exception 'Evento sem tipo.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.gcs_hotmart_eventos where chave = v_chave) then
    return jsonb_build_object('situacao', 'duplicado');
  end if;
  begin
    v_ocorrido := to_timestamp((p->>'creation_date')::bigint / 1000.0);
  exception when others then v_ocorrido := now();
  end;
  select valor into v_cfg from public.gcs_config where chave = 'hotmart';
  v_padrao := coalesce(v_cfg->>'produtos', '(ecossistema.*golden|^\s*a mesa\s*$)');

  -- produto fora do ecossistema Golden: registra só o tipo, sem dado de comprador
  if v_produto !~* v_padrao then
    insert into public.gcs_hotmart_eventos (chave, evento, transacao, produto, situacao, ocorrido_em)
    values (v_chave, v_evento, v_trans, nullif(v_produto, ''), 'ignorado', v_ocorrido);
    update public.gcs_config set valor = coalesce(valor, '{}'::jsonb) || jsonb_build_object('ligado', true, 'ultimo_contato_em', now())
    where chave = 'hotmart';
    return jsonb_build_object('situacao', 'ignorado');
  end if;

  select * into m from public.gcs_membros where v_email <> '' and lower(trim(email)) = v_email order by mid limit 1;

  v_novo := case
    when v_evento in ('PURCHASE_APPROVED', 'PURCHASE_COMPLETE') then
      case when m.mid is null then null
           when coalesce(m.pagamento, '') = '' or public.gcs_pagamento_problema(m.pagamento) or m.pagamento in ('Informar parcelas', 'Sem cobrança no período') then 'Em dia'
           else m.pagamento end
    when v_evento in ('PURCHASE_DELAYED', 'PURCHASE_EXPIRED') then 'Em atraso'
    when v_evento = 'PURCHASE_CANCELED' then 'Cobrança recusada'
    when v_evento = 'PURCHASE_BILLET_PRINTED' then 'Aguardando pagamento'
    when v_evento = 'PURCHASE_REFUNDED' then 'Reembolsado'
    when v_evento = 'PURCHASE_CHARGEBACK' then 'Chargeback'
    when v_evento = 'PURCHASE_PROTEST' then 'Reembolso pedido'
    when v_evento = 'SUBSCRIPTION_CANCELLATION' then 'Assinatura cancelada'
    else null end;

  v_alerta := case v_evento
    when 'PURCHASE_REFUNDED' then 'Reembolso'
    when 'PURCHASE_CHARGEBACK' then 'Chargeback'
    when 'PURCHASE_PROTEST' then 'Pedido de reembolso'
    when 'SUBSCRIPTION_CANCELLATION' then 'Assinatura cancelada'
    else null end;

  if m.mid is null then
    v_situacao := 'sem_membro';
  elsif v_evento = 'CLUB_FIRST_ACCESS' then
    insert into public.gcs_hotmart (mid, conta, ultimo_acesso, acessos, engajamento)
    values (m.mid, 'sim', to_char(v_ocorrido at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'), '1', null)
    on conflict (mid) do update set conta = 'sim', ultimo_acesso = excluded.ultimo_acesso, lido_em = now();
    v_situacao := 'aplicado';
  elsif v_novo is not null and v_novo is distinct from m.pagamento then
    update public.gcs_membros set pagamento = v_novo where mid = m.mid;
    v_situacao := 'aplicado';
  else
    v_situacao := 'sem_mudanca';
  end if;

  insert into public.gcs_hotmart_eventos (chave, evento, transacao, produto, email, nome, mid, situacao, pagamento_antes, pagamento_depois, ocorrido_em)
  values (v_chave, v_evento, v_trans, v_produto, nullif(v_email, ''), v_nome, m.mid, v_situacao, m.pagamento,
    case when v_situacao = 'aplicado' and v_novo is not null then v_novo else m.pagamento end, v_ocorrido);

  select valor into canais from public.gcs_config where chave = 'canais';

  -- reembolso, chargeback, pedido de reembolso e cancelamento: aviso na hora para quem a regra manda
  if v_alerta is not null then
    select * into r from public.gcs_regras where id = 'cancelamento' and ativo;
    if found then
      for d in select jsonb_array_elements_text(r.destinatarios) loop
        insert into public.gcs_fila (regra_id, canal, para_tipo, para_nome, mid, assunto, corpo, situacao, detalhe)
        values (r.id, r.canal, 'equipe', d, m.mid, 'Hotmart · ' || v_alerta,
          'Hotmart · ' || v_alerta || ' · ' || coalesce(m.membro, v_nome, 'comprador sem cadastro') || coalesce(' · ' || m.nivel, '') || ' · ' || v_produto,
          case when coalesce((canais ->> r.canal)::boolean, false) then 'aguardando' else 'falta_configuracao' end,
          case when coalesce((canais ->> r.canal)::boolean, false) then null else 'O canal de avisos da equipe ainda não foi conectado.' end);
      end loop;
    end if;
  end if;

  -- compra aprovada de alguém que não está na carteira: avisa quem cuida do CS para cadastrar
  if m.mid is null and v_evento in ('PURCHASE_APPROVED', 'PURCHASE_COMPLETE') then
    insert into public.gcs_fila (canal, para_tipo, para_nome, assunto, corpo, situacao, detalhe)
    values ('email', 'equipe', 'Yasmin', 'Hotmart · compra sem cadastro',
      'Compra do ' || v_produto || ' sem cadastro no painel: ' || coalesce(v_nome, 'sem nome') || coalesce(' · ' || nullif(v_email, ''), '')
        || '. Se for membro novo, cadastre em Carteira; se já estiver na carteira, corrija o e-mail no cadastro.',
      case when coalesce((canais ->> 'email')::boolean, false) then 'aguardando' else 'falta_configuracao' end,
      case when coalesce((canais ->> 'email')::boolean, false) then null else 'O canal de avisos da equipe ainda não foi conectado.' end);
  end if;

  update public.gcs_config
  set valor = coalesce(valor, '{}'::jsonb) || jsonb_build_object('ligado', true, 'ultimo_contato_em', now(), 'ultimo_evento', v_evento, 'ultimo_evento_em', now())
  where chave = 'hotmart';

  return jsonb_build_object('situacao', v_situacao, 'mid', m.mid, 'pagamento', case when v_situacao = 'aplicado' then v_novo else m.pagamento end);
end $$;

revoke execute on function public.gcs_hotmart_receber(jsonb) from public, anon, authenticated;
grant execute on function public.gcs_hotmart_receber(jsonb) to service_role;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.gcs_hotmart_eventos;
  end if;
end $$;
