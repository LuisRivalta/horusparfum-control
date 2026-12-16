import { describe, expect, it } from 'vitest'
import { precificar, tarifaFixa, VARIANTES, type Variante } from '../precificacao'

const v = (chave: Variante['chave']) => VARIANTES.find((x) => x.chave === chave)!
const overdose = { custoMedio: 319, volumeMl: 105 }

describe('tarifaFixa', () => {
  it.each([
    [10, 5], [12.49, 6.25], [12.5, 6.25], [28.9, 6.25], [29, 6.5], [49.9, 6.5], [50, 6.75], [78.9, 6.75], [79, 0], [459, 0],
  ])('preço %s → tarifa %s', (preco, tarifa) => expect(tarifaFixa(preco)).toBe(tarifa))
})

describe('precificar', () => {
  it('frasco no Clássico: menor preço ,90 que deixa R$ 90 de lucro', () => {
    expect(precificar(overdose, v('frasco'), 'gold_special')).toEqual({
      custoPerfume: 319, insumos: 6.85, comissao: 67.75, tarifa: 0, lucro: 90.3, preco: 483.9,
    })
  })

  it('Premium cobra 19%', () => {
    expect(precificar(overdose, v('frasco'), 'gold_pro')).toMatchObject({ comissao: 97.64, preco: 513.9 })
  })

  it('decants usam o custo por ml e a tarifa da faixa do preço', () => {
    expect(precificar(overdose, v('2'), 'gold_special')).toMatchObject({ custoPerfume: 6.08, tarifa: 6.5, preco: 32.9 })
    expect(precificar(overdose, v('5'), 'gold_special')).toMatchObject({ custoPerfume: 15.19, tarifa: 6.5, preco: 48.9 })
    expect(precificar(overdose, v('10'), 'gold_special')).toMatchObject({ custoPerfume: 30.38, tarifa: 6.75, preco: 78.9 })
  })

  it('nunca fica abaixo do lucro desejado, e R$ 1 a menos não fecharia', () => {
    for (const tipo of ['gold_special', 'gold_pro'] as const) {
      for (const x of VARIANTES) {
        for (let custo = 20; custo <= 600; custo += 7) {
          const r = precificar({ custoMedio: custo, volumeMl: 100 }, x, tipo)!
          expect(r.lucro).toBeGreaterThanOrEqual(x.lucro)
          const menor = r.preco - 1
          const taxa = tipo === 'gold_special' ? 0.14 : 0.19
          expect(menor - menor * taxa - tarifaFixa(menor) - r.custoPerfume - r.insumos).toBeLessThan(x.lucro + 0.01)
        }
      }
    }
  })

  it('sem custo não precifica; sem volume só precifica o frasco', () => {
    expect(precificar({ custoMedio: null, volumeMl: 100 }, v('frasco'), 'gold_special')).toBeNull()
    expect(precificar({ custoMedio: 0, volumeMl: 100 }, v('frasco'), 'gold_special')).toBeNull()
    expect(precificar({ custoMedio: 99, volumeMl: null }, v('5'), 'gold_special')).toBeNull()
    expect(precificar({ custoMedio: 99, volumeMl: null }, v('frasco'), 'gold_special')).not.toBeNull()
  })
})
