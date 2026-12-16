-- supabase/migrations/20261216100000_decant_2ml_anuncios.sql
-- Anúncios: o decant pequeno passa de 2,5 ml para 2 ml (Controle, Novo anúncio e Configuração).
-- Pode rodar mais de uma vez. O kit de 2,5 ml continua existindo para Vendas e Decants.

alter table public.anuncios_config alter column tamanhos_decant set default '{2,5,10}';

update public.anuncios_config
   set tamanhos_decant = array(
     select distinct case when t = 2.5 then 2 else t end
       from unnest(tamanhos_decant) t order by 1)
 where 2.5 = any(tamanhos_decant);

-- Kit de insumos de 2 ml, copiado do de 2,5 ml: sem ele o custo do anúncio de 2 ml sairia sem insumos.
with novo as (
  insert into public.insumo_listas (tipo, tamanho_ml)
  select 'decant', 2
   where not exists (select 1 from public.insumo_listas where tipo = 'decant' and tamanho_ml = 2)
  returning id
)
insert into public.insumo_lista_itens (lista_id, insumo_id, quantidade)
select novo.id, i.insumo_id, i.quantidade
  from novo, public.insumo_listas l
  join public.insumo_lista_itens i on i.lista_id = l.id
 where l.tipo = 'decant' and l.tamanho_ml = 2.5;

-- Conferência: tamanhos_decant deve ser {2,5,10}
select tamanhos_decant from public.anuncios_config;
