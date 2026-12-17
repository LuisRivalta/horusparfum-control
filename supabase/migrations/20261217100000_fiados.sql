-- supabase/migrations/20261217100000_fiados.sql
-- Fiados: venda em que o cliente leva e paga depois. O estoque baixa na venda; o dinheiro só
-- entra em transacoes (origem 'fiado') quando a pessoa paga. O que falta é sempre
-- total_bruto - soma dos pagamentos, sem saldo guardado.
-- Pré-requisito: 20261116110000_insumos_rpcs.sql. Pode rodar mais de uma vez.

alter table public.vendas add column if not exists fiado boolean not null default false;
alter table public.vendas add column if not exists fiado_combinado date;

alter table public.transacoes drop constraint if exists transacoes_origem_check;
alter table public.transacoes add constraint transacoes_origem_check
  check (origem in ('manual','venda','decant','conta','insumo','fiado'));

create index if not exists transacoes_fiado_idx
  on public.transacoes (venda_id) where origem = 'fiado';

-- Quanto já foi pago de uma venda fiada
create or replace function public._fiado_pago(p_venda_id uuid)
returns numeric
language sql
stable
set search_path = public
as $$
  select coalesce(sum(valor), 0)::numeric(12,2)
    from transacoes where venda_id = p_venda_id and origem = 'fiado';
$$;

-- Passa uma venda concluída para fiado: tira a entrada cheia do caixa e lança só o que já foi pago.
create or replace function public.marcar_fiado(
  p_venda_id uuid,
  p_combinado date default null,
  p_pago numeric default 0,
  p_responsavel text default null
) returns void
language plpgsql
set search_path = public
as $$
declare
  v_venda vendas%rowtype;
  v_pago numeric(12,2) := round(coalesce(p_pago, 0), 2);
  v_quando timestamptz;
begin
  select * into v_venda from vendas where id = p_venda_id for update;
  if not found then raise exception 'Venda não encontrada'; end if;
  if v_venda.status <> 'concluida' then raise exception 'Venda cancelada não pode virar fiado'; end if;
  if v_venda.fiado then raise exception 'A venda já é fiada'; end if;
  if coalesce(trim(v_venda.cliente), '') = '' then raise exception 'Informe o nome do cliente para vender fiado'; end if;
  if v_pago < 0 then raise exception 'O valor já pago não pode ser negativo'; end if;
  if v_pago >= v_venda.total_bruto then
    raise exception 'O valor já pago cobre a venda inteira: não é fiado';
  end if;

  -- mantém a data do lançamento original (venda antiga passada para fiado)
  select min(created_at) into v_quando from transacoes
    where venda_id = p_venda_id and origem = 'venda' and tipo = 'entrada';

  delete from transacoes where venda_id = p_venda_id and origem = 'venda' and tipo = 'entrada';
  update vendas set fiado = true, fiado_combinado = p_combinado where id = p_venda_id;

  if v_pago > 0 then
    insert into transacoes (descricao, tipo, valor, categoria, forma_pagamento, responsavel, origem, venda_id, created_at)
    values ('Fiado: ' || trim(v_venda.cliente) || ' (venda #' || v_venda.numero || ')', 'entrada', v_pago, 'Vendas',
            v_venda.forma_pagamento, p_responsavel, 'fiado', p_venda_id, coalesce(v_quando, now()));
  end if;
end;
$$;

create or replace function public.registrar_venda_fiada(
  p_canal_id uuid,
  p_data_venda date,
  p_forma_pagamento text,
  p_cliente text,
  p_taxa_total numeric,
  p_frete numeric,
  p_responsavel text,
  p_observacao text,
  p_itens jsonb,
  p_titulo text default null,
  p_insumos_envio jsonb default '[]',
  p_combinado date default null,
  p_entrada numeric default 0
) returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_res jsonb;
begin
  v_res := registrar_venda(
    p_canal_id => p_canal_id, p_data_venda => p_data_venda, p_forma_pagamento => p_forma_pagamento,
    p_cliente => p_cliente, p_taxa_total => p_taxa_total, p_frete => p_frete,
    p_responsavel => p_responsavel, p_observacao => p_observacao, p_itens => p_itens,
    p_titulo => p_titulo, p_insumos_envio => p_insumos_envio);
  perform marcar_fiado((v_res->>'id')::uuid, p_combinado, p_entrada, p_responsavel);
  return v_res;
end;
$$;

-- Edita a venda fiada mantendo os pagamentos. editar_venda chama cancelar_venda, que apaga os
-- pagamentos da venda: eles ficam soltos durante a edição e voltam no fim (mesma transação).
create or replace function public.editar_venda_fiada(
  p_venda_id uuid,
  p_canal_id uuid,
  p_data_venda date,
  p_forma_pagamento text,
  p_cliente text,
  p_taxa_total numeric,
  p_frete numeric,
  p_responsavel text,
  p_observacao text,
  p_itens jsonb,
  p_titulo text default null,
  p_insumos_envio jsonb default '[]',
  p_combinado date default null
) returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_fiado boolean;
  v_pagamentos uuid[];
  v_pago numeric(12,2);
  v_total numeric(12,2);
  v_res jsonb;
begin
  select fiado into v_fiado from vendas where id = p_venda_id for update;
  if not found then raise exception 'Venda não encontrada'; end if;
  if not v_fiado then raise exception 'A venda não é fiada'; end if;
  if coalesce(trim(p_cliente), '') = '' then raise exception 'Informe o nome do cliente para vender fiado'; end if;

  v_pago := _fiado_pago(p_venda_id);
  select coalesce(array_agg(id), '{}') into v_pagamentos
    from transacoes where venda_id = p_venda_id and origem = 'fiado';
  update transacoes set venda_id = null where id = any(v_pagamentos);

  v_res := editar_venda(
    p_venda_id => p_venda_id, p_canal_id => p_canal_id, p_data_venda => p_data_venda,
    p_forma_pagamento => p_forma_pagamento, p_cliente => p_cliente, p_taxa_total => p_taxa_total,
    p_frete => p_frete, p_responsavel => p_responsavel, p_observacao => p_observacao,
    p_itens => p_itens, p_titulo => p_titulo, p_insumos_envio => p_insumos_envio);

  update transacoes set venda_id = p_venda_id where id = any(v_pagamentos);
  delete from transacoes where venda_id = p_venda_id and origem = 'venda' and tipo = 'entrada';
  update vendas set fiado_combinado = p_combinado where id = p_venda_id returning total_bruto into v_total;
  if v_total < v_pago then
    raise exception 'O total da venda (R$ %) ficou menor que o já pago (R$ %)', v_total, v_pago;
  end if;
  return v_res;
end;
$$;

-- Pagamento de uma pessoa: abate da venda mais antiga para a mais nova, um lançamento por venda.
create or replace function public.receber_fiado(
  p_venda_ids uuid[],
  p_valor numeric,
  p_forma text default null,
  p_data date default null,
  p_responsavel text default null
) returns void
language plpgsql
set search_path = public
as $$
declare
  v_resto numeric(12,2) := round(p_valor, 2);
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_quando timestamptz;
  v_venda vendas%rowtype;
  v_parte numeric(12,2);
begin
  if v_resto is null or v_resto <= 0 then raise exception 'Informe um valor maior que zero'; end if;
  if p_data > v_hoje then raise exception 'A data do pagamento não pode ser futura'; end if;
  v_quando := case when p_data is null or p_data = v_hoje then now()
                   else (p_data + time '12:00') at time zone 'America/Sao_Paulo' end;

  for v_venda in
    select * from vendas
     where id = any(p_venda_ids) and fiado and status = 'concluida'
     order by data_venda, numero
     for update
  loop
    exit when v_resto = 0;
    v_parte := least(v_resto, v_venda.total_bruto - _fiado_pago(v_venda.id));
    continue when v_parte <= 0;
    insert into transacoes (descricao, tipo, valor, categoria, forma_pagamento, responsavel, origem, venda_id, created_at)
    values ('Fiado: ' || trim(v_venda.cliente) || ' (venda #' || v_venda.numero || ')', 'entrada', v_parte, 'Vendas',
            p_forma, p_responsavel, 'fiado', v_venda.id, v_quando);
    v_resto := v_resto - v_parte;
  end loop;

  if v_resto > 0 then raise exception 'O valor é maior que a dívida (sobram R$ %)', v_resto; end if;
end;
$$;

-- Igual à de 20261116110000_insumos_rpcs.sql; única mudança: apaga também os pagamentos do fiado.
create or replace function public.cancelar_venda(p_venda_id uuid)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_venda vendas%rowtype;
  v_item venda_itens%rowtype;
  v_novo_estoque int;
begin
  select * into v_venda from vendas where id = p_venda_id for update;
  if not found then raise exception 'Venda nao encontrada'; end if;
  if v_venda.status = 'cancelada' then raise exception 'Venda ja esta cancelada'; end if;

  -- insumos de envio e dos itens (antes de apagar os decants, que zeram decant_id)
  perform _estornar_insumos(p_venda_id, null);

  for v_item in select * from venda_itens where venda_id = p_venda_id for update loop
    if v_item.tipo = 'produto' then
      update produtos set estoque_atual = coalesce(estoque_atual, 0) + v_item.quantidade
        where id = v_item.produto_id
        returning estoque_atual into v_novo_estoque;
      insert into movimentacoes (produto_id, tipo, quantidade, motivo, responsavel, saldo_resultante)
      values (v_item.produto_id, 'entrada', v_item.quantidade,
              'Estorno venda #' || v_venda.numero, v_venda.responsavel, v_novo_estoque);
    elsif v_item.tipo = 'decant' then
      if v_item.decant_id is not null then
        perform _devolver_origens(v_item.decant_id);
        perform _estornar_insumos(null, v_item.decant_id);

        update venda_itens
          set decant_id = null
          where id = v_item.id;

        delete from decants
          where id = v_item.decant_id;
      else
        -- item antigo sem decant vinculado
        update frascos_abertos set
          ml_restante = ml_restante + coalesce(v_item.ml, 0) * v_item.quantidade,
          status = 'ativo'
        where id = v_item.frasco_id;
      end if;
    end if;
  end loop;

  delete from transacoes where venda_id = p_venda_id and origem in ('venda', 'fiado');
  update vendas set status = 'cancelada' where id = p_venda_id;
end;
$$;

-- Avisa a API do Supabase sobre as colunas e funções novas
notify pgrst, 'reload schema';

-- Conferência: deve voltar 5 funções
select count(*) as funcoes from pg_proc
 where pronamespace = 'public'::regnamespace
   and proname in ('_fiado_pago','marcar_fiado','registrar_venda_fiada','editar_venda_fiada','receber_fiado');
