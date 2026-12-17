import { describe, expect, it } from 'vitest'
import { agruparFiados, chaveNome, saldoVenda, type VendaFiada } from '../fiados'

const pag = (valor: number, origem = 'fiado') => ({ id: `t${valor}${origem}`, valor, origem, created_at: '2026-12-01T12:00:00Z', forma_pagamento: 'Pix' })
let n = 0
const venda = (p: Partial<VendaFiada>): VendaFiada => ({
  id: `v${++n}`, numero: n, titulo: null, cliente: 'João', data_venda: '2026-12-01', total_bruto: 100,
  fiado_combinado: null, venda_itens: [{ tipo: 'produto', ml: null, quantidade: 1, produtos: { nome: 'Asad' } }], transacoes: [], ...p,
})
const HOJE = '2026-12-17'

describe('fiados', () => {
  it('chaveNome ignora caixa, acento e espaço', () => {
    expect(chaveNome('  JOÃO   Silva ')).toBe(chaveNome('joao silva'))
    expect(chaveNome('João')).not.toBe(chaveNome('Joana'))
  })

  it('saldoVenda soma só os pagamentos do fiado, sem erro de centavos', () => {
    expect(saldoVenda(venda({ total_bruto: 0.3, transacoes: [pag(0.1), pag(0.2), pag(9, 'venda')] }))).toEqual({ pago: 0.3, falta: 0 })
  })

  it('junta as vendas da pessoa e conta só as que estão em aberto', () => {
    const [p] = agruparFiados([
      venda({ cliente: 'João', total_bruto: 300, transacoes: [pag(200)], data_venda: '2026-12-02' }),
      venda({ cliente: 'joao ', total_bruto: 200, data_venda: '2026-12-01' }),
      venda({ cliente: 'JOAO', total_bruto: 80, transacoes: [pag(80)], data_venda: '2026-11-01' }),
    ], HOJE)
    expect(p).toMatchObject({ nome: 'João', total: 500, pago: 200, deve: 300, situacao: 'em_dia' })
    expect(p.abertas.map((v) => v.data_venda)).toEqual(['2026-12-01', '2026-12-02'])
    expect(p.vendas).toHaveLength(3)
  })

  it.each([
    ['2026-12-16', 'atrasado', -1],
    ['2026-12-17', 'vence', 0],
    ['2026-12-20', 'vence', 3],
    ['2026-12-21', 'em_dia', 4],
    [null, 'em_dia', null],
  ])('combinado %s fica %s', (fiado_combinado, situacao, dias) => {
    expect(agruparFiados([venda({ fiado_combinado })], HOJE)[0]).toMatchObject({ situacao, dias })
  })

  it('vale a data mais próxima entre as vendas em aberto', () => {
    const [p] = agruparFiados([
      venda({ fiado_combinado: '2026-12-30' }),
      venda({ fiado_combinado: '2026-12-18' }),
      venda({ fiado_combinado: '2026-01-01', transacoes: [pag(100)] }),
    ], HOJE)
    expect(p).toMatchObject({ combinado: '2026-12-18', situacao: 'vence' })
  })

  it('atrasados primeiro, depois a maior dívida; quem pagou tudo fica quitado no fim', () => {
    const ps = agruparFiados([
      venda({ cliente: 'Quitada', total_bruto: 900, transacoes: [pag(900)] }),
      venda({ cliente: 'Menor', total_bruto: 50 }),
      venda({ cliente: 'Maior', total_bruto: 500 }),
      venda({ cliente: 'Atrasada', total_bruto: 10, fiado_combinado: '2026-12-01' }),
    ], HOJE)
    expect(ps.map((p) => p.nome)).toEqual(['Atrasada', 'Maior', 'Menor', 'Quitada'])
    expect(ps[3]).toMatchObject({ situacao: 'quitado', deve: 0, total: 900, pago: 900 })
  })
})
