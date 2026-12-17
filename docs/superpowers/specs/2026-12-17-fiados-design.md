# Fiados: um cartão por pessoa

Data: 2026-12-17. Status: aprovado pelo Luis e construído.

## Para quê

Ver de relance quem levou perfume e ainda deve, quanto deve e quem está atrasado, e dar baixa rápido.
O fluxo atual (Contas a receber, com parcelas e vencimentos) não agradou ao sócio: pediram algo mais
prático e visual.

## Objetivos

- Aba **Fiados** no Estoque (`/estoque/fiados`, logo abaixo de Vendas), um cartão por pessoa.
- Perfume sai do estoque na hora; o dinheiro entra no Financeiro só quando a pessoa paga.
- Receber valor total ou parcial em dois cliques.

## Fora do escopo

- Parcelas com valor fixo, juros e multa.
- Cobrança por WhatsApp (o sistema não guarda telefone).
- Mudar Contas a receber, que continua como está.

## Abordagens

1. **Cartão por pessoa (escolhida pelo Luis):** mostra quem deve e quanto; a cor mostra o atraso.
2. Kanban por prazo: só funciona se todo fiado tiver data, e repete a pessoa em várias colunas.
3. Lista tipo caderninho: mais rápida de fazer, mas pouco visual, parecida com o que não agradou.

## Tela

```
 Na rua: R$ 1.240,00    5 pessoas    2 atrasadas        [ Novo fiado ]
 [ Buscar nome ]  ( Em aberto | Quitados )

┌ João ───────── atrasado ┐
│ Deve R$ 300,00          │
│ ████████░░░░ 200 de 500 │
│ Asad, Liquid Brun       │
│ Combinou 10/12          │
│ [ Recebi ]              │
└─────────────────────────┘
```

- **Cor:** vermelho = data combinada já passou; amarelo = vence hoje ou em até 3 dias; verde = o resto,
  inclusive sem data. Vale a data mais próxima entre as vendas em aberto da pessoa. A cor vem
  sempre com texto (atrasado / vence em N dias).
- **Ordem:** atrasados primeiro, depois a maior dívida.
- **Recebi:** valor já preenchido com o total da dívida, forma de pagamento (Pix) e data de hoje. Pode baixar o valor;
  não aceita mais do que a pessoa deve.
- **Clicar no cartão:** vendas da pessoa (itens, data, total, quanto falta, data combinada editável)
  e os pagamentos, cada um com "Desfazer".
- **Quitados:** quem pagou tudo sai de "Em aberto" e fica nesta aba.

## Registrar o fiado

- O formulário de venda ganha a chave **Fiado**. Ligada, pede o **nome do cliente** (obrigatório, com
  sugestão dos nomes já usados) e, opcionais, **entrada** e **data combinada**.
- "Novo fiado" abre o mesmo formulário com a chave ligada.
- Venda já registrada pode virar fiado pelo detalhe da venda ("Passar para fiado"), informando quanto
  já foi pago. Serve para as 3 vendas lançadas como "PIX 2x".
- A lista de Vendas mostra o selo "Fiado" com quanto falta.

## Regras

- **Pessoa** = nome do cliente sem diferenciar maiúscula, acento e espaço sobrando.
- Pagamento da pessoa abate **da venda mais antiga para a mais nova**.
- Cada pagamento é um lançamento em `transacoes` com `origem = 'fiado'` e `venda_id`. O quanto já foi
  pago é a soma deles; não há saldo guardado em outro lugar para desencontrar.
- O lucro da venda conta no dia da venda; caixa e metas contam no dia do pagamento. Taxa e frete
  saem do caixa no dia da venda, como hoje.
- **Excluir um pagamento no Financeiro** só desfaz o pagamento (a dívida volta); não cancela a venda.
- **Editar** venda fiada mantém os pagamentos. Não deixa o total ficar menor que o já pago.
- **Cancelar ou excluir** venda fiada devolve o estoque e remove os pagamentos dela, como a venda comum.

## Banco

Uma migration, aplicada pelo Luis no SQL Editor **antes** do push, com check em `supabase/checks/`:

- `vendas.fiado` (boolean, default false) e `vendas.fiado_combinado` (date, opcional).
- `transacoes.origem` passa a aceitar `'fiado'`.
- RPCs, tudo ou nada: registrar e editar venda fiada, passar venda para fiado, receber da pessoa.

Vendas antigas ficam com `fiado = false` e não mudam.

## Minhas decisões (pode trocar)

- Amarelo com 3 dias de antecedência.
- Abater sempre da venda mais antiga.
- Fiado só em venda manual, não em pedido que vem da Shopify.

## Testes

- Agrupar por pessoa, saldo, cor, ordem e distribuição do pagamento: função pura com testes.
- Tela e formulário: testes de componente.
- Migration: check SQL com rollback cobrindo registrar, receber parcial, editar, cancelar e desfazer.
