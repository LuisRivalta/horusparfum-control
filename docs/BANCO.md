# Banco de Dados — Horus Parfum Control

## Visão geral

PostgreSQL hospedado no **Supabase**. Todas as tabelas ficam no schema `public` (padrão do Supabase).

> **Status:** Schema criado e funcional no Supabase (project ref: wyobbztexoofhqdttxzq).

## Tabelas

### `categorias`

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| id | uuid (PK) | — |
| nome | text | Ex: Masculino, Feminino, Unissex |
| icone | text | Nome do ícone (ex: "box") |
| created_at | timestamptz | — |

### `fornecedores`

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| id | uuid (PK) | — |
| nome | text | Razão social / nome fantasia |
| contato | text | Email ou telefone |
| status | text | "ativo" ou "inativo" |
| ultima_compra | date | Data da última compra |
| created_at | timestamptz | — |

### `marcas`

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| id | uuid (PK) | — |
| nome | text unique | Marca/fabricante do produto, ex: Lattafa, Armaf |
| created_at | timestamptz | — |

### `produtos`

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| id | uuid (PK) | — |
| nome | text | Nome do perfume |
| volume_ml | int | Volume em ml |
| categoria_id | uuid (FK → categorias) | — |
| fornecedor_id | uuid (FK → fornecedores) | Nullable |
| marca_id | uuid (FK → marcas) | Nullable; marca/fabricante do produto |
| estoque_atual | int | Unidades em estoque |
| estoque_minimo | int | Alerta quando atual < mínimo |
| foto_url | text | URL da imagem (Supabase Storage) |
| custo_medio | numeric(12,2) | Custo médio ponderado (atualizado na confirmação de pedidos) |
| ultimo_custo | numeric(12,2) | Preço da última compra recebida |
| preco_referencia | numeric(12,2) | Preço de venda sugerido (exibido no modal de nova venda) |
| gtin | text | Código de barras (EAN/GTIN), nullable; usado nos anúncios do ML |
| ficha | jsonb | Atributos do ML: chave = id do atributo (`GENDER`, `PERFUME_TYPE`...), valor = `{"value_id": string\|null, "value_name": string}`. Default `{}` |
| created_at | timestamptz | — |

### `movimentacoes`

> **Ledger interno** — desde o fluxo de pedidos, esta tabela não tem mais CRUD manual: entradas são gravadas pela RPC confirmar_recebimento e saídas pela RPC registrar_saida.

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| id | uuid (PK) | — |
| produto_id | uuid (FK → produtos) | — |
| tipo | text | "entrada" ou "saida" |
| quantidade | int | Unidades movimentadas |
| motivo | text | Ex: "Venda balcão", "Reposição" |
| responsavel | text | Nome do usuário |
| saldo_resultante | int | Estoque após a movimentação |
| created_at | timestamptz | — |

### `pedidos`

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| id | uuid (PK) | — |
| numero | serial unique | Número sequencial do pedido |
| fornecedor_id | uuid (FK → fornecedores) | — |
| status | text | "aguardando", "recebido" ou "cancelado" |
| previsao_chegada | date | Data prevista de chegada |
| valor_total | numeric(12,2) | Total do pedido (itens + frete, calculado no frontend) |
| frete | numeric(12,2) | Frete do pedido de compra (default 0) |
| responsavel | text | Nome do usuário que criou o pedido |
| recebido_em | timestamptz | Data/hora do recebimento |
| recebido_por | text | Nome do usuário que fez a conferência |
| created_at | timestamptz | — |

### `pedido_itens`

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| id | uuid (PK) | — |
| pedido_id | uuid (FK → pedidos) | Cascade delete |
| produto_id | uuid (FK → produtos) | — |
| qtd_pedida | int | Quantidade pedida (≥ 1) |
| qtd_recebida | int | Quantidade efetivamente recebida (nullable até conferência) |
| preco_unitario | numeric(12,2) | Preço de custo no momento do pedido (≥ 0) |

### `divergencias`

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| id | uuid (PK) | — |
| pedido_id | uuid (FK → pedidos) | — |
| pedido_item_id | uuid (FK → pedido_itens) | — |
| fornecedor_id | uuid (FK → fornecedores) | Desnormalizado para facilitar relatórios |
| tipo | text | "faltou", "veio_a_mais", "avariado" ou "produto_errado" |
| qtd_pedida | int | Quantidade esperada |
| qtd_recebida | int | Quantidade efetivamente recebida |
| observacao | text | Detalhe opcional da divergência |
| created_at | timestamptz | — |

### `frascos_abertos`

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| id | uuid (PK) | — |
| produto_id | uuid (FK → produtos) | Índice único parcial onde status='ativo' |
| ml_total | numeric(6,1) | Volume copiado de produto.volume_ml ao abrir (> 0) |
| ml_restante | numeric(6,1) | ML disponíveis (≥ 0) |
| status | text | 'ativo' ou 'esgotado' |
| aberto_em | timestamptz | — |

### `decants`

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| id | uuid (PK) | — |
| frasco_id | uuid (FK → frascos_abertos, cascade) | — |
| produto_id | uuid (FK → produtos) | Desnormalizado para relatórios |
| ml | numeric(6,1) | Quantidade do decant (> 0). Soma das `decant_origens`; `frasco_id` é a primeira origem |
| classificacao | text (nullable) | Tipo de consumo não-faturável: `perda`, `amostra`, `brinde`, `marketing`, `uso_interno` ou `outro`. Null para decants de venda (gerados via Vendas) |
| custo | numeric(12,2) | Custo total do consumo (perfume + embalagem). Default 0 |
| custo_embalagem | numeric(12,2) | Parcela de embalagem incluída no custo. Zero para `perda` (sem embalagem). Default 0 |
| created_at | timestamptz | — |

### `canais`

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| id | uuid (PK) | — |
| nome | text | Ex: "Shopee", "Loja física", "Instagram/WhatsApp" |
| taxa_padrao | numeric(5,2) | Percentual padrão de taxa do canal (≥ 0) |
| usa_envio | boolean | Se a venda no canal baixa os insumos de envio (false para "Loja física"). Default true |
| ativo | boolean | Se o canal aparece nas opções de nova venda |
| created_at | timestamptz | — |

### `embalagens_decant`

> Sem uso pelas telas desde a feature Insumos (substituída por `insumo_listas`); mantida no banco.

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| id | uuid (PK) | — |
| tamanho_ml | numeric(6,1) | Volume da embalagem em ml (único, > 0) |
| custo | numeric(12,2) | Custo da embalagem em BRL (≥ 0) |
| ativo | boolean | Se a embalagem está disponível para seleção |

### `vendas`

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| id | uuid (PK) | — |
| numero | serial unique | Número sequencial da venda |
| canal_id | uuid (FK → canais) | Canal de venda |
| data_venda | date | Data da venda (default: hoje) |
| forma_pagamento | text | Ex: "Pix", "Cartão" |
| cliente | text | Nome do cliente (opcional) |
| taxa_total | numeric(12,2) | Valor total de taxa do canal (≥ 0) |
| frete | numeric(12,2) | Custo de frete (≥ 0) |
| custo_envio | numeric(12,2) | Custo dos insumos de envio baixados na venda. Default 0 |
| total_bruto | numeric(12,2) | Soma dos preços de venda dos itens |
| total_custo | numeric(12,2) | Soma dos custos (produto + embalagem) dos itens |
| lucro_bruto | numeric(12,2) | total_bruto − taxa_total − frete − total_custo |
| responsavel | text | Nome do usuário |
| observacao | text | Observação livre (opcional) |
| fiado | boolean | Venda fiada: só os pagamentos entram no caixa. Default false |
| fiado_combinado | date | Dia em que a pessoa combinou pagar (opcional) |
| status | text | "concluida" ou "cancelada" |
| created_at | timestamptz | — |

### `venda_itens`

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| id | uuid (PK) | — |
| venda_id | uuid (FK → vendas, cascade) | Venda à qual o item pertence |
| tipo | text | "produto" (frasco cheio) ou "decant" |
| produto_id | uuid (FK → produtos) | Produto vendido |
| frasco_id | uuid (FK → frascos_abertos) | Frasco origem (apenas decants) |
| decant_id | uuid (FK → decants) | Registro do decant gerado (apenas decants) |
| ml | int | Volume do decant em ml (apenas decants, > 0) |
| quantidade | int | Quantidade de unidades vendidas (≥ 1) |
| preco_unitario | numeric(12,2) | Preço de venda por unidade (≥ 0) |
| custo_unitario | numeric(12,2) | Custo do produto por unidade (snapshot no momento da venda) |
| custo_embalagem | numeric(12,2) | Custo da embalagem por unidade (apenas decants) |
| taxa_rateada | numeric(12,2) | Parcela da taxa do canal rateada proporcionalmente neste item |
| frete_rateado | numeric(12,2) | Parcela do frete rateada proporcionalmente neste item |
| lucro | numeric(12,2) | Lucro líquido deste item (bruto − taxa − frete − custo) |

### `transacoes`

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| id | uuid (PK) | — |
| descricao | text | Ex: "Venda balcão — Kit Trio Karnak" |
| tipo | text | "entrada" ou "saida" |
| valor | numeric(12,2) | Em BRL |
| categoria | text | Ex: "Vendas", "Fornecedores", "Marketing" |
| forma_pagamento | text | "Pix", "Cartão", "Boleto", "Transferência" |
| responsavel | text | Nome do usuário |
| venda_id | uuid (FK → vendas) | Venda de origem (nullable; preenchido por RPCs de venda) |
| origem | text | `"manual"` (padrão), `"venda"` (gerado pela RPC `registrar_venda`), `"decant"` (gerado pela RPC `registrar_consumo_decant` para consumo não-faturável), `"conta"` (gerado pela RPC `baixar_parcela`) ou `"fiado"` (pagamento de venda fiada; conta no dia do `created_at`, não no da venda) |
| conta_parcela_id | uuid (FK → conta_parcelas) | Parcela de origem (nullable; preenchido por `baixar_parcela`) |
| created_at | timestamptz | — |

### `contas`

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| id | uuid (PK) | — |
| tipo | text | "pagar" ou "receber" |
| entidade | text | Fornecedor ou cliente |
| descricao | text | Detalhe da conta |
| valor | numeric(12,2) | **Total do acordo** (entrada + parcelas) |
| vencimento | date | Primeiro vencimento (referência) |
| status | text | "a_vencer", "vencida", "paga", "recebida" — **derivado**, mantido pelo trigger `trg_sync_conta_status` a partir de `conta_parcelas` |
| valor_entrada | numeric(12,2) | Entrada paga/recebida no ato (0 se não houver) |
| num_parcelas | int | Quantidade de parcelas do saldo (0 se a entrada quitou tudo) |
| categoria | text | Categoria usada nas transações geradas |
| forma_pagamento | text | Forma padrão das transações geradas |
| responsavel | text | Responsável padrão das transações geradas |
| created_at | timestamptz | — |

### `conta_parcelas`

Cada conta tem N parcelas. Conta à vista = 1 parcela. `numero = 0` é a **entrada**.

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| id | uuid (PK) | — |
| conta_id | uuid (FK → contas) | `on delete cascade` |
| numero | int | `0` = entrada; `1..N` = parcela N |
| valor | numeric(12,2) | Sempre > 0. O resto do arredondamento vai na última parcela |
| vencimento | date | — |
| status | text | "a_vencer", "paga", "recebida". **"vencida" não é armazenada** — a UI deriva de `vencimento < hoje` |
| quitada_em | date | Data da baixa |
| transacao_id | uuid (FK → transacoes) | Transação gerada na baixa (`on delete set null`) |
| created_at | timestamptz | — |

Restrição: `unique (conta_id, numero)`.

### `metas`

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| id | uuid (PK) | — |
| label | text | Ex: "Receita mensal" |
| valor_atual | numeric(12,2) | — |
| valor_alvo | numeric(12,2) | — |
| sufixo | text | "", "%" — para exibição |
| periodo | text | Ex: "2026-Q2" |
| created_at | timestamptz | — |

### `insumos`

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| id | uuid (PK) | — |
| nome | text (unique) | Ex: "Etiqueta 5 ml" |
| unidade | text | Default 'un' |
| estoque_atual | numeric(12,2) | Pode ficar negativo na baixa |
| estoque_minimo | numeric(12,2) | Limite do alerta |
| custo_medio | numeric(12,4) | Custo médio ponderado |
| ativo | boolean | — |
| created_at | timestamptz | — |

### `insumo_movimentacoes`

Ledger dos insumos. `quantidade`: + entra, − sai.

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| id | uuid (PK) | — |
| insumo_id | uuid (FK → insumos, restrict) | — |
| tipo | text | `compra`, `consumo`, `perda`, `acerto` ou `estorno` |
| quantidade | numeric(12,2) | Com sinal |
| custo_unitario | numeric(12,4) | Custo no momento |
| venda_id | uuid (FK → vendas, set null) | Venda que consumiu |
| decant_id | uuid (FK → decants, set null) | Decant que consumiu |
| responsavel | text | — |
| created_at | timestamptz | — |

### `insumo_listas` e `insumo_lista_itens`

`insumo_listas`: `tipo` (`decant`, `frasco`, `envio_decant`, `envio_frasco`), `tamanho_ml` (só para `decant`), `peso_g`, `altura_cm`, `largura_cm`, `comprimento_cm`. Único por (`tipo`, `tamanho_ml`).
`insumo_lista_itens`: PK (`lista_id`, `insumo_id`), `quantidade` > 0; cascade ao apagar a lista, restrict ao apagar o insumo.

### `decant_origens`

De onde saíram os ml de um decant (frasco aberto e/ou lacrado aberto na hora).

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| id | uuid (PK) | — |
| decant_id | uuid (FK → decants, cascade) | — |
| frasco_id | uuid (FK → frascos_abertos, nullable) | Frasco de onde saiu |
| produto_id | uuid (FK → produtos) | — |
| ml | numeric(6,1) | > 0 |
| custo | numeric(12,2) | Custo do perfume nessa origem |
| abriu_frasco | boolean | Se esta origem abriu um lacrado (esse ml nunca volta ao estoque lacrado) |

`transacoes.origem` passa a aceitar também `'insumo'` (compra de insumo). Ver [[features/INSUMOS]].

### Anúncios (Mercado Livre)

Migration `20261117100000_anuncios_schema.sql`; conferência em `supabase/checks/20261117_anuncios_check.sql`.

`produto_fotos`: `id`, `produto_id` (FK → produtos, cascade), `url`, `uso` (`frasco` ou `decant`), `ordem`, `created_at`. Seed: uma linha `frasco`/ordem 0 por produto com `foto_url`.

`anuncios_config` (linha única, `id = 1`): `margem_padrao` numeric(6,4) default 0.6, `tipo_padrao` (`gold_special`/`gold_pro`), `modelo_descricao`, `ia_ativa`, `tamanhos_decant` numeric[] default `{2,5,10}`, `canal_id` (FK → canais; seed = canal "Mercado Livre", se existir).

`anuncios`: `id`, `produto_id` (FK → produtos), `canal_id` (FK → canais, nullable), `tipo` (`frasco`/`decant`), `ml` numeric(6,1) (preenchido se, e só se, `tipo = 'decant'`), `listing_type`, `margem`, `custo_base`, `preco`, `titulo`, `descricao`, `fotos` text[], `status` (`rascunho`, `publicado`, `pausado`, `erro`), `ml_item_id` (único), `permalink`, `erro`, `qualidade_score`, `qualidade_nivel`, `qualidade_em`, `created_at`, `updated_at` (sem trigger; o backend atualiza).

`anuncio_marcas` (controle manual de anúncios; migration `20261125100000_anuncio_marcas.sql`, conferência em `supabase/checks/20261125100000_anuncio_marcas_check.sql`): `id`, `produto_id` (FK → produtos, cascade), `canal` (`ml`/`shopify`), `tipo` (`frasco`/`decant`), `ml` numeric(6,1) (preenchido se, e só se, decant), `created_at`. Único em (`produto_id`, `canal`, `tipo`, `coalesce(ml,0)`). Marcar = insert, desmarcar = delete. RLS para `authenticated`.

`ml_conexao` (linha única, `id = 1`): `ml_user_id`, `nickname`, `access_token`, `refresh_token`, `expires_at`, `user_product`, `updated_at`. RLS ligado **sem policy**: guarda tokens, só o backend (service role) acessa.

### Shopify e canais

Migrations `20261118100000_tipos_produto.sql` e `20261118110000_canais_nucleo.sql`; conferência em `supabase/checks/20261118100000_tipos_produto_check.sql` e `20261118110000_canais_nucleo_check.sql`. Detalhes em [[features/SHOPIFY]].

`tipos_produto`: `id`, `nome` (único), `vende_decant` boolean, `created_at`. Sementes: Perfume (decant sim), Creme e Body splash (não). RLS para `authenticated`. `produtos.tipo_id` (FK → tipos_produto, NOT NULL; produtos antigos viram Perfume).

`canais`: a migration cria o canal **"Shopify"** (taxa 0, `usa_envio` true) se não existir pelo nome.

`canal_vinculos`: `id`, `canal` (`shopify`/`ml`), `produto_id` (FK → produtos), `tipo` (`frasco`/`decant`), `ml` (preenchido se, e só se, decant), `externo_produto_id`, `externo_variante_id`, `externo_estoque_id`, `titulo`, `ultima_qtd`, `sincronizado_em`, `erro`, `created_at`. Único em (`canal`, `externo_variante_id`).

`pedidos_canal`: `id`, `canal`, `externo_id`, `numero`, `status` (`aguardando_pagamento`, `a_confirmar`, `confirmado`, `cancelado`, `cancelado_pos_confirmacao`), `cliente`, `criado_em`, `total`, `frete`, `itens` jsonb (`variante_id`, `titulo`, `quantidade`, `preco_unitario`, `produto_id`, `tipo`, `ml`), `venda_id` (FK → vendas, **on delete set null**: excluir a venda solta o pedido), `alerta`, `alerta_dispensado` (`'cancelado'` = Manter; outro texto = alerta de reembolso que recebeu Ok; a releitura não levanta de novo o mesmo alerta), `created_at`, `updated_at`. Único em (`canal`, `externo_id`).

`shopify_conexao` (linha única, `id = 1`): `access_token`, `expires_at`, `location_id`, `conectado_em`, `updated_at`. `canal_sync_fila` (`produto_id` PK, `criado_em`: reenfileirar avança), `canais_sync_config` (linha única: `url`, `segredo`) e `canal_sync_lease` (linha única: `ate`, até quando vale o dreno atual; `dono`, token do dreno): as quatro têm RLS ligado **sem policy** (token e segredo; só o service role acessa). `canal_vinculos` e `pedidos_canal` têm a policy padrão para `authenticated`.

Gatilhos `produtos_canal_sync` (muda `estoque_atual`) e `frascos_abertos_canal_sync` chamam `_canal_sync_marcar()`, que chama `_canal_sync_enfileirar(uuid[])`: põe os produtos vinculados na fila (uma linha por produto, mesmo com vários vínculos; `on conflict` avança `criado_em` com `clock_timestamp()`; o dreno apaga só a linha com o `criado_em` que leu) e, com URL configurada, avisa o backend por `pg_net`. `_canal_sync_enfileirar` é security definer, executável por `authenticated` (o `confirmar_pedido_canal` chama). A extensão `pg_net` é criada no schema `extensions` (as funções ficam em `net`).

| Função | Resumo | Migração |
|---|---|---|
| `confirmar_pedido_canal(p_pedido_id, p_canal_id, p_data_venda, ..., p_itens, p_titulo, p_insumos_envio)` | Só se o pedido está `a_confirmar`: chama `registrar_venda`, marca `confirmado` com `venda_id`, limpa o alerta (vira `alerta_dispensado`) e enfileira os produtos dos itens originais do pedido | 20261118110000_canais_nucleo |
| `desfazer_pedido_canal(p_pedido_id)` | Só se `cancelado_pos_confirmacao`: cancela a venda (se ainda não estiver cancelada) e fecha o pedido como `cancelado` | 20261118110000_canais_nucleo |
| `pegar_lease_sync(p_segundos int default 60, p_dono uuid default null)` | Sem `p_dono`: pega o lease do dreno se livre ou vencido e devolve o token (uuid) do dono, ou null. Com `p_dono`: renova se o lease ainda é desse dono (devolve o token) ou null. Security definer, só service role | 20261118110000_canais_nucleo |
| `soltar_lease_sync(p_dono uuid)` | Solta o lease só se ainda é desse dono. Security definer, só service role | 20261118110000_canais_nucleo |

### Gestão

`tarefas` (kanban do módulo Gestão; migration `20261125110000_tarefas.sql`, conferência em `supabase/checks/20261125110000_tarefas_check.sql`): `id`, `titulo` (não vazio), `descricao`, `prazo` date, `status` (`a_fazer`, `fazendo`, `feito`; default `a_fazer`), `ordem` double precision (fracionária: soltar entre dois cartões grava a média), `prioridade` (`alta`, `media`, `baixa`; default `media`; migration `20261125120000_tarefas_prioridade.sql`), `created_at`. Índice em (`status`, `ordem`). RLS para `authenticated`.

## Relações

```
categorias ←── produtos
fornecedores ←── produtos
marcas ←── produtos
produtos ←── movimentacoes
fornecedores ←── pedidos ←── pedido_itens ──→ produtos
pedidos ←── divergencias ──→ fornecedores
produtos ←── frascos_abertos ←── decants ──→ produtos
canais ←── vendas ←── venda_itens ──→ produtos
vendas ←── transacoes (origem='venda')
decants ──→ transacoes (origem='decant', consumo não-faturável)
contas ←── conta_parcelas ──→ transacoes (origem='conta', baixa de parcela)
```

`contas` + `conta_parcelas` formam o módulo de parcelamento: `contas` guarda o acordo
(total, entrada, nº de parcelas) e `conta_parcelas` guarda cada vencimento. Baixar uma
parcela (`baixar_parcela`) gera a transação correspondente — `entrada` para contas a
receber, `saida` para contas a pagar — e `estornar_parcela` desfaz. `metas` armazena o cadastro da meta, mas metas em R$ têm progresso calculado pelo backend a partir de `transacoes.tipo='entrada'` no período informado. `transacoes` pode ser: inserida **manualmente** (`origem='manual'`), gerada pela RPC de **venda** (`origem='venda'`) ou pela RPC de **consumo de decant** (`origem='decant'`, despesa de perda/brinde/amostra/marketing/uso interno).

## Row Level Security (RLS)

Como são apenas 3-4 usuários internos, o RLS é simples:
- Todos os usuários autenticados têm acesso total (leitura e escrita)
- Policy: `TO authenticated USING (true) WITH CHECK (true)` em todas as tabelas

## Supabase Storage

Bucket `produtos` para fotos dos perfumes.
- Leitura pública (SELECT sem restrição)
- Upload e delete apenas para `authenticated`

## Funções (RPCs)

Lógica de negócio atômica em PL/pgSQL, chamada via `supabase.rpc(...)`. Cada uma roda numa transação única (rollback em falha). Ver `docs/ARQUITETURA.md` para o porquê.

| Função | Resumo | Migração |
|--------|--------|----------|
| `confirmar_recebimento(p_pedido_id, p_itens, p_recebido_por)` | Confere o recebimento: entrada de estoque, custo médio ponderado, ledger e divergências | 20260610_pedidos |
| `registrar_saida(p_produto_id, p_qtd, p_motivo, p_responsavel)` | Saída rápida de estoque + ledger | 20260610_pedidos |
| `registrar_entrada(p_produto_id, p_qtd, p_motivo, p_responsavel)` | Entrada manual de estoque + ledger | 20260616_registrar_entrada |
| `registrar_venda(p_canal_id, p_data_venda, p_forma_pagamento, p_cliente, p_taxa_total, p_frete, p_responsavel, p_observacao, p_itens)` | Baixa estoque (produto/decant), grava `vendas`/`venda_itens` com snapshot de custo e rateio de taxa/frete, lança receita/taxa/frete em `transacoes`. Retorna `{id, numero}` | 20260616_vendas |
| `cancelar_venda(p_venda_id)` | Estorno completo: devolve estoque/ml, apaga decant, remove `transacoes` da venda, marca `status='cancelada'` | 20260616_vendas |
| `registrar_venda_fiada(…, p_combinado, p_entrada)` / `editar_venda_fiada(p_venda_id, …, p_combinado)` | Iguais às de venda comum, mas sem lançar a entrada cheia; a edição mantém os pagamentos e recusa total menor que o já pago | 20261217100000_fiados |
| `marcar_fiado(p_venda_id, p_combinado, p_pago, p_responsavel)` | Passa uma venda comum para fiado: tira a entrada cheia e lança só o que já foi pago | 20261217100000_fiados |
| `receber_fiado(p_venda_ids, p_valor, p_forma, p_data, p_responsavel)` | Lança o pagamento abatendo da venda mais antiga para a mais nova; recusa valor maior que a dívida e data futura | 20261217100000_fiados |
| `registrar_consumo_decant(p_frasco_id, p_ml, p_classificacao, p_custo_embalagem, p_responsavel)` | Consumo não-faturável: baixa ml do frasco, grava decant com custo (perfume + embalagem, exceto perda), lança despesa em `transacoes` (`origem='decant'`). Retorna `{id, custo, esgotado}` | 20260617_consumo_decant |
| `acertar_estoque_insumo(p_insumo_id, p_saldo_contado, p_responsavel)` | Ajusta o saldo do insumo à contagem e grava `perda`/`acerto` | 20261116100000_insumos_schema |
| `registrar_compra_insumo(p_insumo_id, p_qtd, p_valor_total, p_saldo_contado, p_forma_pagamento, p_responsavel)` | Acerto opcional, entrada, custo médio e despesa em `transacoes` (`origem='insumo'`) | 20261116100000_insumos_schema |
| `registrar_venda(..., p_titulo, p_insumos_envio)` | Reescrita: baixa insumos das listas (decant/frasco/envio), decant com várias origens, grava `custo_envio` | 20261116110000_insumos_rpcs |
| `editar_venda(..., p_titulo, p_insumos_envio)`, `cancelar_venda`, `excluir_venda` | Reescritas: estornam e rebaixam insumos; decant inalterado não é refeito | 20261116110000_insumos_rpcs |
| `registrar_consumo_decant(..., p_origens, p_insumos)`, `corrigir_consumo_decant(..., p_origens, p_insumos)`, `cancelar_consumo_decant(p_decant_id)` | Consumo não faturável com várias origens e insumos; correção e reversão completas | 20261116110000_insumos_rpcs |
| `_baixar_insumos`, `_estornar_insumos`, `_novo_decant`, `_consumir_origens`, `_devolver_origens`, `_decant_inalterado` | Helpers internos das RPCs acima | 20261116110000_insumos_rpcs |


## SQL de criação

Schema já aplicado no Supabase. Para recriar, use os scripts em duas partes:

**Parte 1 — Tabelas:**
```sql
create extension if not exists "uuid-ossp";
-- (ver LOGS sessão 2 para SQL completo)
```

**Parte 2 — RLS + Storage:**
```sql
alter table <tabela> enable row level security;
create policy "Acesso total autenticados" on <tabela> for all to authenticated using (true) with check (true);
-- (ver LOGS sessão 2 para SQL completo)
```

Migração de pedidos: `supabase/migrations/20260610_pedidos.sql` (tabelas + RLS + RPCs `confirmar_recebimento` e `registrar_saida`).

Migração de vendas: `supabase/migrations/20260616_vendas.sql` (tabelas `canais`, `embalagens_decant`, `vendas`, `venda_itens`; colunas `preco_referencia` em `produtos` e `venda_id`/`origem` em `transacoes`; RLS; RPCs `registrar_venda` e `cancelar_venda`; seeds de canais e embalagens). Aplicar manualmente no Supabase SQL Editor.

Correção de cancelamento de decant: `supabase/migrations/20260622142718_fix_cancelar_venda_decant_fk.sql` atualiza `cancelar_venda` para limpar `venda_itens.decant_id` antes de apagar o registro em `decants`, evitando violação de FK no estorno de vendas de decant. Aplicar manualmente no Supabase SQL Editor.

Migração de consumo de decant não-faturável: `supabase/migrations/20260617_consumo_decant.sql` (colunas `classificacao`, `custo`, `custo_embalagem` em `decants`; estende constraint `transacoes_origem_check` para incluir `'decant'`; RPC atômica `registrar_consumo_decant(p_frasco_id, p_ml, p_classificacao, p_custo_embalagem, p_responsavel)`). Pré-requisito: migração de vendas aplicada. Aplicar manualmente no Supabase SQL Editor.

Migração de marcas: `supabase/migrations/20260630_marcas_produtos.sql` (tabela `marcas`, coluna nullable `produtos.marca_id`, índice e RLS para `authenticated`). Aplicar manualmente no Supabase SQL Editor.

Migração de frete em pedidos: supabase/migrations/20260702142406_frete_pedidos.sql (coluna pedidos.frete com default 0 e check não negativo). Aplicar manualmente no Supabase SQL Editor.

Migração de fiados: `supabase/migrations/20261217100000_fiados.sql` (colunas `vendas.fiado` e `vendas.fiado_combinado`, `transacoes.origem='fiado'`, RPCs de fiado e `cancelar_venda`). Check: `supabase/checks/20261217100000_fiados_check.sql`. Aplicar manualmente no Supabase SQL Editor **antes** de publicar o frontend, que lê as colunas novas em Vendas.
