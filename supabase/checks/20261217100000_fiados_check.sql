-- Roda no SQL Editor depois da migração 20261217100000_fiados.sql.
-- Termina em ROLLBACK (não deixa dados). Esperado: "Success" / NOTICE "fiados ok".
begin;

do $$
declare
  v_prod uuid;
  v_canal uuid;
  v_a uuid;
  v_b uuid;
  v_c uuid;
  v_itens jsonb;
  v_n int;

begin
  insert into produtos (nome, volume_ml, custo_medio, estoque_atual, categoria_id)
  values ('teste-check-fiado', 100, 100, 10, (select id from categorias limit 1)) returning id into v_prod;
  insert into canais (nome, taxa_padrao) values ('teste-check-fiado', 0) returning id into v_canal;
  v_itens := jsonb_build_array(jsonb_build_object('tipo','produto','produto_id',v_prod,'quantidade',1,'preco_unitario',150.10));

  -- registrar com entrada: estoque baixa, caixa só recebe a entrada
  v_a := (registrar_venda_fiada(v_canal, '2026-01-01', 'Pix', 'João', 0, 0, 't', null, v_itens, null, '[]', '2026-02-01', 50)->>'id')::uuid;
  v_b := (registrar_venda_fiada(v_canal, '2026-01-02', 'Pix', 'joao ', 0, 0, 't', null, v_itens)->>'id')::uuid;
  if (select estoque_atual from produtos where id = v_prod) <> 8 then raise exception 'estoque não baixou'; end if;
  if (select coalesce(sum(valor),0) from transacoes where venda_id in (v_a, v_b)) <> 50 then raise exception 'caixa recebeu valor que não entrou'; end if;
  if exists (select 1 from transacoes where venda_id in (v_a, v_b) and origem = 'venda') then raise exception 'sobrou entrada de venda comum'; end if;

  -- receber parcial em duas vendas: a mais antiga primeiro, centavos exatos
  perform receber_fiado(array[v_b, v_a], 120.25, 'Pix', '2026-01-10', 't');
  if _fiado_pago(v_a) <> 150.10 or _fiado_pago(v_b) <> 20.15 then
    raise exception 'distribuição errada: % e %', _fiado_pago(v_a), _fiado_pago(v_b);
  end if;

  -- mais que a dívida: recusa e não grava nada
  begin
    perform receber_fiado(array[v_a, v_b], 500, 'Pix', null, 't');
    raise exception 'ACEITOU';
  exception when others then
    if sqlerrm = 'ACEITOU' then raise exception 'aceitou valor maior que a dívida'; end if;
  end;
  if _fiado_pago(v_b) <> 20.15 then raise exception 'pagamento recusado deixou rastro'; end if;

  -- editar mantém os pagamentos e não relança a entrada cheia
  v_itens := jsonb_set(v_itens, '{0,preco_unitario}', '200');
  perform editar_venda_fiada(v_b, v_canal, '2026-01-02', 'Pix', 'João', 0, 0, 't', null, v_itens, null, '[]', '2026-03-01');
  if _fiado_pago(v_b) <> 20.15 then raise exception 'editar perdeu o pagamento'; end if;
  if exists (select 1 from transacoes where venda_id = v_b and origem = 'venda') then raise exception 'editar relançou a entrada'; end if;
  if not (select fiado and fiado_combinado = '2026-03-01' and total_bruto = 200 and status = 'concluida' from vendas where id = v_b) then
    raise exception 'editar não gravou a venda';
  end if;

  -- total menor que o já pago: recusa
  begin
    perform editar_venda_fiada(v_b, v_canal, '2026-01-02', 'Pix', 'João', 0, 0, 't', null, jsonb_set(v_itens, '{0,preco_unitario}', '10'));
    raise exception 'ACEITOU';
  exception when others then
    if sqlerrm = 'ACEITOU' then raise exception 'aceitou total menor que o pago'; end if;
  end;

  -- desfazer um pagamento não mexe na venda
  delete from transacoes where venda_id = v_a and origem = 'fiado' and valor = 50;
  if _fiado_pago(v_a) <> 100.10 or (select status from vendas where id = v_a) <> 'concluida' then raise exception 'desfazer pagamento falhou'; end if;

  -- cancelar devolve o estoque e tira os pagamentos
  perform cancelar_venda(v_b);
  if exists (select 1 from transacoes where venda_id = v_b) then raise exception 'cancelar deixou pagamento'; end if;
  if (select estoque_atual from produtos where id = v_prod) <> 9 then raise exception 'cancelar não devolveu o estoque'; end if;

  -- venda comum vira fiado mantendo a data do lançamento
  v_c := (registrar_venda(v_canal, '2026-01-03', 'PIX 2x', 'Ana', 0, 0, 't', null, v_itens)->>'id')::uuid;
  update transacoes set created_at = '2026-01-03 15:00+00' where venda_id = v_c;
  perform marcar_fiado(v_c, null, 100, 't');
  select count(*) into v_n from transacoes
   where venda_id = v_c and origem = 'fiado' and valor = 100 and created_at = '2026-01-03 15:00+00';
  if v_n <> 1 then raise exception 'passar para fiado falhou'; end if;

  -- sem nome não vende fiado, e a venda não fica gravada
  begin
    perform registrar_venda_fiada(v_canal, '2026-01-04', 'Pix', ' ', 0, 0, 'sem-nome', null, v_itens);
    raise exception 'ACEITOU';
  exception when others then
    if sqlerrm = 'ACEITOU' then raise exception 'aceitou fiado sem cliente'; end if;
  end;
  if exists (select 1 from vendas where responsavel = 'sem-nome') then raise exception 'venda recusada ficou gravada'; end if;

  -- excluir apaga tudo
  perform excluir_venda(v_a);
  if exists (select 1 from vendas where id = v_a) then raise exception 'excluir falhou'; end if;

  raise notice 'fiados ok';
end $$;

rollback;
