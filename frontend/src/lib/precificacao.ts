import Decimal from 'decimal.js'
import type { TipoML } from '@/lib/apiAnuncios'

// Parâmetros de precificação do Mercado Livre, definidos pela Horus em 16/12/2026.
// ponytail: fixos no código; virar tabela no banco se começarem a mudar com frequência.
export interface Variante { chave: 'frasco' | '2' | '5' | '10'; ml: number | null; insumos: number; lucro: number }
export const VARIANTES: Variante[] = [
  { chave: 'frasco', ml: null, insumos: 6.85, lucro: 90 },
  { chave: '2', ml: 2, insumos: 4.65, lucro: 11 },
  { chave: '5', ml: 5, insumos: 4.65, lucro: 15 },
  { chave: '10', ml: 10, insumos: 6.29, lucro: 24 },
]
export const COMISSAO: Record<TipoML, number> = { gold_special: 0.14, gold_pro: 0.19 }

export function tarifaFixa(preco: number): number {
  if (preco < 12.5) return new Decimal(preco).mul(0.5).toDecimalPlaces(2).toNumber()
  if (preco < 29) return 6.25
  if (preco < 50) return 6.5
  if (preco < 79) return 6.75
  return 0
}

export interface Precificacao {
  custoPerfume: number; insumos: number; comissao: number; tarifa: number; lucro: number; preco: number
}

/** Menor preço terminado em ,90 que deixa o lucro desejado. Não inclui o frete grátis do ML. */
export function precificar(
  p: { custoMedio: number | null | undefined; volumeMl: number | null }, v: Variante, tipo: TipoML,
): Precificacao | null {
  if (!p.custoMedio || p.custoMedio <= 0) return null
  if (v.ml != null && !p.volumeMl) return null
  const custo = (v.ml == null ? new Decimal(p.custoMedio) : new Decimal(p.custoMedio).div(p.volumeMl!).mul(v.ml))
    .toDecimalPlaces(2)
  const base = custo.add(v.insumos)
  // sem a tarifa o preço nunca é menor que isto; daí sobe de R$ 1 em R$ 1 até fechar
  let preco = base.add(v.lucro).div(new Decimal(1).sub(COMISSAO[tipo])).sub(0.9).ceil().add(0.9)
  for (;;) {
    const comissao = preco.mul(COMISSAO[tipo]).toDecimalPlaces(2)
    const tarifa = tarifaFixa(preco.toNumber())
    const lucro = preco.sub(comissao).sub(tarifa).sub(base)
    if (lucro.gte(v.lucro)) {
      return {
        custoPerfume: custo.toNumber(), insumos: v.insumos, comissao: comissao.toNumber(),
        tarifa, lucro: lucro.toNumber(), preco: preco.toNumber(),
      }
    }
    preco = preco.add(1)
  }
}
