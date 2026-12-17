import type { PessoaFiado, VendaFiada } from '@/lib/fiados'

export const dataCurta = (iso: string) => iso.slice(0, 10).split('-').reverse().slice(0, 2).join('/')

/** "2x Asad, Yara 5 ml" */
export function descreverItens(vendas: VendaFiada[]): string {
  return vendas.flatMap((v) => v.venda_itens ?? []).map((i) => {
    const nome = (i.produtos?.nome ?? 'Item').trim()
    const ml = i.tipo === 'decant' && i.ml ? ` ${String(Number(i.ml)).replace('.', ',')} ml` : ''
    return `${i.quantidade > 1 ? `${i.quantidade}x ` : ''}${nome}${ml}`
  }).join(', ') || 'Sem itens'
}

export function textoPrazo(p: PessoaFiado): string {
  if (p.situacao === 'quitado') return 'quitado'
  if (p.dias == null) return 'sem data'
  if (p.dias < 0) return `atrasado ${-p.dias} ${p.dias === -1 ? 'dia' : 'dias'}`
  if (p.dias === 0) return 'vence hoje'
  return `vence em ${p.dias} ${p.dias === 1 ? 'dia' : 'dias'}`
}
