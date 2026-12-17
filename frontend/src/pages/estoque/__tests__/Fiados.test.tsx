import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EstFiados } from '../Fiados'

const { rpc, apagar, db } = vi.hoisted(() => ({ rpc: vi.fn(), apagar: vi.fn(), db: { vendas: [] as unknown[], erro: null as { message: string } | null } }))

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { email: 'teste@horus.com' } }) }))
vi.mock('@/components/shared/Modal', () => ({
  Modal: ({ open, title, children }: { open: boolean; title: string; children: React.ReactNode }) =>
    (open ? <div role="dialog" aria-label={title}>{children}</div> : null),
}))
vi.mock('../vendas/NovaVendaModal', () => ({
  NovaVendaModal: ({ open, fiado }: { open: boolean; fiado?: boolean }) => (open ? <div>nova venda {fiado ? 'fiada' : 'comum'}</div> : null),
}))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc,
    from: () => {
      const q = {
        select: () => q, eq: (c: string, v: unknown) => { if (c === 'id') apagar(v); return q }, delete: () => q, update: () => q,
        order: () => Promise.resolve({ data: db.erro ? null : db.vendas, error: db.erro }),
        then: (ok: (v: { error: null }) => unknown) => Promise.resolve({ error: null }).then(ok),
      }
      return q
    },
  },
}))

const venda = (p: object) => ({
  numero: 1, titulo: null, data_venda: '2026-01-01', total_bruto: 100, fiado_combinado: null, transacoes: [],
  venda_itens: [{ tipo: 'produto', ml: null, quantidade: 1, produtos: { nome: 'Asad' } }], ...p,
})

beforeEach(() => {
  vi.clearAllMocks()
  rpc.mockResolvedValue({ error: null })
  db.erro = null
  db.vendas = [
    venda({ id: 'a', numero: 1, cliente: 'João', total_bruto: 300, fiado_combinado: '2026-01-05',
      transacoes: [{ id: 't1', valor: 200, origem: 'fiado', created_at: '2026-01-02T12:00:00Z', forma_pagamento: 'Pix' }] }),
    venda({ id: 'b', numero: 2, cliente: 'joao ', total_bruto: 200, data_venda: '2026-01-03' }),
    venda({ id: 'c', numero: 3, cliente: 'Maria', total_bruto: 120, venda_itens: [{ tipo: 'decant', ml: 5, quantidade: 2, produtos: { nome: 'Yara' } }] }),
    venda({ id: 'd', numero: 4, cliente: 'Ana', total_bruto: 80, transacoes: [{ id: 't2', valor: 80, origem: 'fiado', created_at: '2026-01-02T12:00:00Z', forma_pagamento: null }] }),
  ]
})

describe('EstFiados', () => {
  it('um cartão por pessoa, com o total na rua e os atrasados', async () => {
    render(<EstFiados />)
    expect(await screen.findByText('R$ 420,00')).toBeInTheDocument()
    expect(screen.getByText('2 pessoas')).toBeInTheDocument()
    expect(screen.getByText('1 atrasada')).toBeInTheDocument()
    const cartoes = screen.getAllByRole('listitem')
    expect(cartoes).toHaveLength(2)
    expect(cartoes[0]).toHaveTextContent('R$ 200,00 de R$ 500,00')
    expect(cartoes[0]).toHaveTextContent(/atrasado \d+ dias/)
    expect(cartoes[1]).toHaveTextContent('2x Yara 5 ml')
  })

  it('recebe uma parte: valor vem cheio, manda as vendas em aberto da pessoa', async () => {
    render(<EstFiados />)
    fireEvent.click(await screen.findByRole('button', { name: 'Recebi de joao' }))
    const valor = screen.getByLabelText(/valor recebido/i)
    expect(valor).toHaveValue(300)
    fireEvent.change(valor, { target: { value: '400' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }))
    expect(await screen.findByText('joao deve só R$ 300,00')).toBeInTheDocument()
    expect(rpc).not.toHaveBeenCalled()
    fireEvent.change(valor, { target: { value: '120.5' } })
    expect(screen.getByText('Ainda fica devendo R$ 179,50.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }))
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('receber_fiado', expect.objectContaining({ p_venda_ids: ['a', 'b'], p_valor: 120.5, p_forma: 'Pix' })))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('detalhe mostra as vendas e só desfaz o pagamento depois de confirmar', async () => {
    render(<EstFiados />)
    fireEvent.click(await screen.findByRole('button', { name: 'Ver detalhes de joao' }))
    const d = within(screen.getByRole('dialog'))
    expect(d.getAllByRole('region')).toHaveLength(2)
    fireEvent.click(d.getByRole('button', { name: /desfazer pagamento de r\$ 200,00/i }))
    expect(apagar).not.toHaveBeenCalled()
    fireEvent.click(d.getByRole('button', { name: 'Desfazer mesmo' }))
    await waitFor(() => expect(apagar).toHaveBeenCalledWith('t1'))
  })

  it('quitados ficam na outra aba, a busca ignora acento e Novo fiado abre a venda fiada', async () => {
    render(<EstFiados />)
    await screen.findByText('Maria')
    expect(screen.queryByText('Ana')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Buscar nome'), { target: { value: 'JOÃO' } })
    expect(screen.queryByText('Maria')).not.toBeInTheDocument()
    expect(screen.getByText('joao')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Buscar nome'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Quitados' }))
    expect(screen.getByText('Ana')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /recebi/i })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Novo fiado' }))
    expect(screen.getByText('nova venda fiada')).toBeInTheDocument()
  })

  it('erro ao carregar aparece na tela, sem dizer que ninguém deve', async () => {
    db.erro = { message: 'column vendas.fiado does not exist' }
    render(<EstFiados />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar os fiados')
    expect(screen.queryByText(/ninguém devendo/i)).not.toBeInTheDocument()
  })
})
