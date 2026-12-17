import Decimal from 'decimal.js'

export interface PagamentoFiado { id: string; valor: number; origem: string; created_at: string; forma_pagamento: string | null }
export interface VendaFiada {
  id: string
  numero: number
  titulo: string | null
  cliente: string | null
  data_venda: string
  total_bruto: number
  fiado_combinado: string | null
  venda_itens: { tipo: 'produto' | 'decant'; ml: number | null; quantidade: number; produtos: { nome: string } | null }[]
  transacoes: PagamentoFiado[]
}
export type SituacaoFiado = 'atrasado' | 'vence' | 'em_dia' | 'quitado'
export interface PessoaFiado {
  chave: string
  nome: string
  vendas: VendaFiada[]   // todas, da mais antiga para a mais nova
  abertas: VendaFiada[]  // só as que ainda têm saldo, na mesma ordem
  total: number          // das abertas; de todas quando quitado
  pago: number
  deve: number
  combinado: string | null
  dias: number | null    // até a data combinada; negativo = atrasado
  situacao: SituacaoFiado
}

export const DIAS_AVISO = 3
export const SELECT_FIADOS =
  'id, numero, titulo, cliente, data_venda, total_bruto, fiado_combinado, venda_itens(tipo, ml, quantidade, produtos(nome)), transacoes(id, valor, origem, created_at, forma_pagamento)'

export const semAcento = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
export const chaveNome = (nome: string | null) => semAcento(nome ?? '').trim().replace(/\s+/g, ' ')

const soma = (ns: number[]) => ns.reduce((s, n) => s.add(n), new Decimal(0)).toNumber()

export const pagamentosDe = (v: Pick<VendaFiada, 'transacoes'>) => (v.transacoes ?? []).filter((t) => t.origem === 'fiado')

export function saldoVenda(v: { total_bruto: number; transacoes: { valor: number; origem: string }[] }): { pago: number; falta: number } {
  const pago = soma((v.transacoes ?? []).filter((t) => t.origem === 'fiado').map((t) => Number(t.valor)))
  return { pago, falta: Math.max(new Decimal(v.total_bruto).sub(pago).toNumber(), 0) }
}

/** Data local YYYY-MM-DD. */
export function hojeLocal(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000)

export function agruparFiados(vendas: VendaFiada[], hoje: string): PessoaFiado[] {
  const grupos = new Map<string, VendaFiada[]>()
  for (const v of [...vendas].sort((a, b) => a.data_venda.localeCompare(b.data_venda) || a.numero - b.numero)) {
    const k = chaveNome(v.cliente)
    grupos.set(k, [...(grupos.get(k) ?? []), v])
  }
  const ordem: Record<SituacaoFiado, number> = { atrasado: 0, vence: 1, em_dia: 1, quitado: 2 }
  return [...grupos].map(([chave, vs]): PessoaFiado => {
    const abertas = vs.filter((v) => saldoVenda(v).falta > 0)
    const base = abertas.length > 0 ? abertas : vs
    const combinado = abertas.map((v) => v.fiado_combinado).filter((d): d is string => !!d).sort()[0] ?? null
    const dias = combinado ? diasEntre(hoje, combinado) : null
    return {
      chave, nome: (vs[vs.length - 1].cliente ?? '').trim(), vendas: vs, abertas,
      total: soma(base.map((v) => Number(v.total_bruto))),
      pago: soma(base.map((v) => saldoVenda(v).pago)),
      deve: soma(base.map((v) => saldoVenda(v).falta)),
      combinado, dias,
      situacao: abertas.length === 0 ? 'quitado'
        : dias == null || dias > DIAS_AVISO ? 'em_dia' : dias < 0 ? 'atrasado' : 'vence',
    }
  }).sort((a, b) => ordem[a.situacao] - ordem[b.situacao] || b.deve - a.deve || a.nome.localeCompare(b.nome, 'pt-BR'))
}
