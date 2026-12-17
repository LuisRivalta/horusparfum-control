import { useState, useEffect, useCallback, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { Icon } from '@/components/shared/Icon'
import { Button } from '@/components/shared/FormControls'
import { Modal } from '@/components/shared/Modal'
import { cn, formatBRL } from '@/lib/utils'
import { saldoVenda } from '@/lib/fiados'
import { NovaVendaModal } from './vendas/NovaVendaModal'
import { EditarVendaModal } from './vendas/EditarVendaModal'
import { VendaDetalheModal } from './vendas/VendaDetalheModal'
import { VendasDashboard } from './vendas/VendasDashboard'
import { AConfirmar, FILTRO_A_CONFIRMAR } from './vendas/AConfirmar'

export interface VendaRow {
  id: string
  numero: number
  titulo: string | null
  status: 'concluida' | 'cancelada'
  data_venda: string
  total_bruto: number
  total_custo: number
  lucro_bruto: number
  canal_id: string
  canais: { nome: string } | null
  venda_itens: { id: string }[]
  cliente?: string | null
  fiado?: boolean
  transacoes?: { valor: number; origem: string }[]
}

const STATUS_BADGE: Record<VendaRow['status'], { label: string; cls: string }> = {
  concluida: { label: 'Concluída', cls: 'bg-up/15 text-up' },
  cancelada: { label: 'Cancelada', cls: 'bg-line text-muted' },
}

type AbaVendas = 'lista' | 'dashboard' | 'aconfirmar'

function pct(roi: number | null): string {
  if (roi === null) return '—'
  return `${(roi * 100).toFixed(0)}%`
}

function TabButton({
  active,
  children,
  onClick,
}: {
  active: boolean
  children: ReactNode
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer',
        active ? 'bg-gold text-[#1A1407]' : 'text-muted hover:text-text'
      )}
    >
      {children}
    </button>
  )
}

export function EstVendas() {
  const navigate = useNavigate()
  const [vendas, setVendas] = useState<VendaRow[]>([])
  const [loading, setLoading] = useState(true)
  const [novoOpen, setNovoOpen] = useState(false)
  const [editando, setEditando] = useState<VendaRow | null>(null)
  const [detalhe, setDetalhe] = useState<VendaRow | null>(null)
  const [cancelando, setCancelando] = useState<VendaRow | null>(null)
  const [cancelSubmitting, setCancelSubmitting] = useState(false)
  const [excluindo, setExcluindo] = useState<VendaRow | null>(null)
  const [excluirSubmitting, setExcluirSubmitting] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aba, setAba] = useState<AbaVendas>('lista')

  const fetchData = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('vendas')
      .select('id, numero, titulo, status, data_venda, total_bruto, total_custo, lucro_bruto, canal_id, cliente, fiado, canais(nome), venda_itens(id), transacoes(valor, origem)')
      .order('created_at', { ascending: false })
    if (error) console.error('Erro ao carregar vendas:', error)
    setVendas((data as unknown as VendaRow[]) || [])
    setLoading(false)
  }, [])

  const [aConfirmar, setAConfirmar] = useState<number | null>(null)
  const contarAConfirmar = useCallback(async () => {
    const { count } = await supabase.from('pedidos_canal').select('id', { count: 'exact', head: true }).or(FILTRO_A_CONFIRMAR)
    setAConfirmar(count ?? null)
  }, [])

  useEffect(() => { fetchData(); contarAConfirmar() }, [fetchData, contarAConfirmar])
  const aposPedido = useCallback(() => { contarAConfirmar(); fetchData() }, [contarAConfirmar, fetchData])

  function formatDate(iso: string) {
    return new Date(iso + 'T00:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
  }

  async function confirmarCancelamento() {
    if (!cancelando || cancelSubmitting) return
    setCancelSubmitting(true)
    setErro(null)
    const { error } = await supabase.rpc('cancelar_venda', { p_venda_id: cancelando.id })
    setCancelSubmitting(false)
    if (error) { setErro(error.message); return }
    setCancelando(null)
    fetchData()
  }

  async function confirmarExclusao() {
    if (!excluindo || excluirSubmitting) return
    setExcluirSubmitting(true)
    setErro(null)
    const { error: rpcError } = await supabase.rpc('excluir_venda', { p_venda_id: excluindo.id })
    if (rpcError) {
      try {
        if (excluindo.status === 'concluida') {
          const { error: cancelErr } = await supabase.rpc('cancelar_venda', { p_venda_id: excluindo.id })
          if (cancelErr) throw cancelErr
        }
        await supabase.from('transacoes').delete().eq('venda_id', excluindo.id)
        const { data: itens } = await supabase.from('venda_itens').select('decant_id').eq('venda_id', excluindo.id)
        if (itens && itens.length > 0) {
          const decantIds = itens.map((i) => i.decant_id).filter(Boolean) as string[]
          if (decantIds.length > 0) {
            await supabase.from('venda_itens').update({ decant_id: null }).eq('venda_id', excluindo.id)
            await supabase.from('decants').delete().in('id', decantIds)
          }
        }
        await supabase.from('venda_itens').delete().eq('venda_id', excluindo.id)
        const { error: delErr } = await supabase.from('vendas').delete().eq('id', excluindo.id)
        if (delErr) throw delErr
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : (e as { message?: string })?.message || 'Erro ao excluir venda'
        setErro(msg)
        setExcluirSubmitting(false)
        return
      }
    }
    setExcluirSubmitting(false)
    setExcluindo(null)
    fetchData()
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[0.66rem] uppercase tracking-[.28em] text-gold">Estoque / Vendas</p>
          <h1 className="text-3xl font-medium tracking-tight mt-1">Vendas</h1>
          <p className="text-muted text-sm mt-1">Registro de vendas com baixa de estoque e lançamento no caixa</p>
        </div>
        {aba === 'lista' && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Button variant="secondary" onClick={() => navigate('/estoque/vendas/config')}>
              <Icon name="filter" size={16} />
              Canais e embalagens
            </Button>
            <Button onClick={() => setNovoOpen(true)}>
              <Icon name="plus" size={16} />
              Nova venda
            </Button>
          </div>
        )}
      </div>

      <div className="inline-flex self-start items-center gap-1 p-0.5 border border-line-2 rounded-xl bg-surface-2">
        <TabButton active={aba === 'lista'} onClick={() => setAba('lista')}>
          Lista
        </TabButton>
        <TabButton active={aba === 'dashboard'} onClick={() => setAba('dashboard')}>
          Dashboard
        </TabButton>
        <TabButton active={aba === 'aconfirmar'} onClick={() => setAba('aconfirmar')}>
          A confirmar{aConfirmar ? ` (${aConfirmar})` : ''}
        </TabButton>
      </div>

      {aba === 'dashboard' ? (
        <VendasDashboard />
      ) : aba === 'aconfirmar' ? (
        <AConfirmar onMudou={aposPedido} />
      ) : (
        <>
          {erro && (
            <div className="px-3 py-2.5 rounded-lg bg-down/10 border border-down/30 text-down text-sm">{erro}</div>
          )}

          <div className="border border-line rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-line bg-surface">
                  <th className="text-left px-4 py-3 text-text-2 font-medium">Nº</th>
                  <th className="text-left px-4 py-3 text-text-2 font-medium">Data</th>
                  <th className="text-left px-4 py-3 text-text-2 font-medium">Canal</th>
                  <th className="text-right px-4 py-3 text-text-2 font-medium">Itens</th>
                  <th className="text-right px-4 py-3 text-text-2 font-medium">Bruto</th>
                  <th className="text-right px-4 py-3 text-text-2 font-medium">Lucro</th>
                  <th className="text-right px-4 py-3 text-text-2 font-medium">ROI</th>
                  <th className="text-left px-4 py-3 text-text-2 font-medium">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={9} className="px-4 py-8 text-center text-muted">Carregando...</td></tr>
                ) : vendas.length === 0 ? (
                  <tr><td colSpan={9} className="px-4 py-8 text-center text-muted">Nenhuma venda registrada</td></tr>
                ) : (
                  vendas.map((v) => {
                    const badge = STATUS_BADGE[v.status]
                    const { falta } = saldoVenda({ total_bruto: v.total_bruto, transacoes: v.transacoes ?? [] })
                    const roiV =v.total_custo > 0 ? v.lucro_bruto / v.total_custo : null
                    return (
                      <tr
                        key={v.id}
                        className="border-b border-line last:border-0 hover:bg-surface-2/50 cursor-pointer"
                        onClick={() => setDetalhe(v)}
                      >
                        <td className="px-4 py-3 font-mono text-muted">
                          {v.titulo || `#${v.numero}`}
                        </td>
                        <td className="px-4 py-3 text-text-2 text-xs">{formatDate(v.data_venda)}</td>
                        <td className="px-4 py-3 font-medium">{v.canais?.nome || '—'}</td>
                        <td className="px-4 py-3 text-right font-mono">{v.venda_itens.length}</td>
                        <td className="px-4 py-3 text-right font-mono">{formatBRL(v.total_bruto)}</td>
                        <td className={`px-4 py-3 text-right font-mono ${v.lucro_bruto < 0 ? 'text-down' : 'text-up'}`}>
                          {formatBRL(v.lucro_bruto)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-text-2">{pct(roiV)}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex px-2 py-0.5 rounded text-xs font-medium ${badge.cls}`}>
                            {badge.label}
                          </span>
                          {v.fiado && v.status === 'concluida' && (
                            <span className="ml-1.5 inline-flex px-2 py-0.5 rounded text-xs font-medium whitespace-nowrap bg-gold-dim text-gold">
                              Fiado · {falta > 0 ? `falta ${formatBRL(falta)}` : 'pago'}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1">
                            {v.status === 'concluida' && (
                              <>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  aria-label={`Editar venda ${v.titulo || `#${v.numero}`}`}
                                  title="Editar venda"
                                  onClick={() => setEditando(v)}
                                >
                                  <Icon name="edit" size={14} />
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => setCancelando(v)}>
                                  Cancelar
                                </Button>
                              </>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-down hover:bg-down/10"
                              aria-label={`Excluir venda ${v.titulo || `#${v.numero}`}`}
                              title="Excluir venda"
                              onClick={() => setExcluindo(v)}
                            >
                              <Icon name="trash" size={14} />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
            </div>
          </div>

          <NovaVendaModal open={novoOpen} onClose={() => setNovoOpen(false)} onSaved={fetchData} />
          <EditarVendaModal
            open={!!editando}
            vendaId={editando?.id ?? ''}
            onClose={() => setEditando(null)}
            onSaved={() => { setEditando(null); fetchData() }}
          />
          <VendaDetalheModal
            venda={detalhe}
            onClose={() => setDetalhe(null)}
            onFiado={() => { setDetalhe(null); fetchData() }}
            onEdit={(v) => {
              setDetalhe(null)
              setEditando(v as VendaRow)
            }}
            onDelete={(v) => {
              setDetalhe(null)
              setExcluindo(v as VendaRow)
            }}
          />

          <Modal open={!!cancelando} onClose={() => setCancelando(null)} title="Cancelar venda" size="sm">
            <div className="flex flex-col gap-4">
              <p className="text-sm text-text-2">
                Cancelar a venda <span className="font-mono">#{cancelando?.numero}</span>? O estoque é devolvido,
                os decants são estornados e os lançamentos no caixa são removidos. A venda não pode ser reaberta.
              </p>
              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <Button variant="secondary" onClick={() => setCancelando(null)}>Voltar</Button>
                <Button variant="danger" disabled={cancelSubmitting} onClick={confirmarCancelamento}>
                  {cancelSubmitting ? 'Cancelando...' : 'Cancelar venda'}
                </Button>
              </div>
            </div>
          </Modal>

          <Modal open={!!excluindo} onClose={() => setExcluindo(null)} title="Excluir venda" size="sm">
            <div className="flex flex-col gap-4">
              <p className="text-sm text-text-2">
                Tem certeza que deseja excluir a venda{' '}
                <span className="font-mono">{excluindo?.titulo || `#${excluindo?.numero}`}</span>?
                {excluindo?.status === 'concluida'
                  ? ' Como a venda está concluída, o estoque dos produtos e os decants serão estornados antes da exclusão. Esta ação é permanente e não poderá ser desfeita.'
                  : ' Esta ação removerá permanentemente o registro da venda e não poderá ser desfeita.'}
              </p>
              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <Button variant="secondary" onClick={() => setExcluindo(null)}>Voltar</Button>
                <Button variant="danger" disabled={excluirSubmitting} onClick={confirmarExclusao}>
                  {excluirSubmitting ? 'Excluindo...' : 'Excluir venda'}
                </Button>
              </div>
            </div>
          </Modal>
        </>
      )}
    </div>
  )
}
