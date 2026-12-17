import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Button, Input } from '@/components/shared/FormControls'
import { Icon } from '@/components/shared/Icon'
import { agruparFiados, hojeLocal, semAcento, SELECT_FIADOS, type PessoaFiado, type SituacaoFiado, type VendaFiada } from '@/lib/fiados'
import { cn, formatBRL } from '@/lib/utils'
import { NovaVendaModal } from './vendas/NovaVendaModal'
import { DetalheFiadoModal } from './fiados/DetalheFiadoModal'
import { ReceberModal } from './fiados/ReceberModal'
import { dataCurta, descreverItens, textoPrazo } from './fiados/formato'

const COR: Record<SituacaoFiado, { selo: string; barra: string; borda: string }> = {
  atrasado: { selo: 'bg-down/15 text-down', barra: 'bg-down', borda: 'border-down/50' },
  vence: { selo: 'bg-warn/15 text-warn', barra: 'bg-warn', borda: 'border-warn/50' },
  em_dia: { selo: 'bg-up/15 text-up', barra: 'bg-up', borda: 'border-line' },
  quitado: { selo: 'bg-up/15 text-up', barra: 'bg-up', borda: 'border-line' },
}

export function EstFiados() {
  const [vendas, setVendas] = useState<VendaFiada[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [aba, setAba] = useState<'abertos' | 'quitados'>('abertos')
  const [busca, setBusca] = useState('')
  const [novo, setNovo] = useState(false)
  const [recebendo, setRecebendo] = useState<PessoaFiado | null>(null)
  const [detalhe, setDetalhe] = useState<string | null>(null) // chave da pessoa: o modal acompanha a recarga

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.from('vendas').select(SELECT_FIADOS)
      .eq('fiado', true).eq('status', 'concluida').order('data_venda')
    setErro(error ? `Não foi possível carregar os fiados: ${error.message}` : null)
    setVendas((data as unknown as VendaFiada[]) ?? [])
  }, [])
  useEffect(() => { carregar() }, [carregar])

  const pessoas = useMemo(() => agruparFiados(vendas ?? [], hojeLocal()), [vendas])
  const abertas = pessoas.filter((p) => p.situacao !== 'quitado')
  const atrasadas = abertas.filter((p) => p.situacao === 'atrasado').length
  const naRua = abertas.reduce((s, p) => s + p.deve, 0)
  const visiveis = (aba === 'abertos' ? abertas : pessoas.filter((p) => p.situacao === 'quitado'))
    .filter((p) => semAcento(p.nome).includes(semAcento(busca.trim())))

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[0.66rem] uppercase tracking-[.28em] text-gold">Estoque / Fiados</p>
          <h1 className="text-3xl font-medium tracking-tight mt-1">Fiados</h1>
          <p className="text-muted text-sm mt-1">Quem levou e ainda vai pagar</p>
        </div>
        <Button onClick={() => setNovo(true)}><Icon name="plus" size={16} />Novo fiado</Button>
      </div>

      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 rounded-xl border border-line bg-surface px-5 py-4">
        <span className="text-sm text-muted">Na rua</span>
        <span className="font-mono text-3xl text-gold">{vendas && !erro ? formatBRL(naRua) : '—'}</span>
        {vendas && !erro && <span className="text-sm text-text-2">{abertas.length} {abertas.length === 1 ? 'pessoa' : 'pessoas'}</span>}
        {atrasadas > 0 && <span className="text-sm text-down">{atrasadas} {atrasadas === 1 ? 'atrasada' : 'atrasadas'}</span>}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center gap-1 p-0.5 border border-line-2 rounded-xl bg-surface-2">
          {([['abertos', 'Em aberto'], ['quitados', 'Quitados']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={aba === id} onClick={() => setAba(id)}
              className={cn('px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer',
                aba === id ? 'bg-gold text-[#1A1407]' : 'text-muted hover:text-text')}>
              {label}
            </button>
          ))}
        </div>
        <div className="w-full sm:w-64">
          <Input aria-label="Buscar nome" placeholder="Buscar nome" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
      </div>

      {erro && <div role="alert" className="px-3 py-2.5 rounded-lg bg-down/10 border border-down/30 text-down text-sm">{erro}</div>}

      {vendas === null ? (
        <p className="py-10 text-center text-muted">Carregando...</p>
      ) : visiveis.length === 0 ? (
        !erro && (
          <p className="py-10 text-center text-muted">
            {busca ? 'Ninguém com esse nome.' : aba === 'abertos' ? 'Ninguém devendo. Use "Novo fiado" quando alguém levar sem pagar.' : 'Ninguém quitou um fiado ainda.'}
          </p>
        )
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {visiveis.map((p) => {
            const cor = COR[p.situacao]
            const pct = p.total > 0 ? Math.min((p.pago / p.total) * 100, 100) : 0
            return (
              <li key={p.chave} className={cn('rounded-xl border bg-surface p-4 flex flex-col gap-3', cor.borda)}>
                <button type="button" onClick={() => setDetalhe(p.chave)} aria-label={`Ver detalhes de ${p.nome}`}
                  className="flex flex-col gap-3 text-left cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-gold-line">
                  <span className="flex items-start justify-between gap-3">
                    <span className="text-lg font-medium leading-tight break-words min-w-0">{p.nome}</span>
                    <span className={cn('shrink-0 px-2 py-0.5 rounded text-xs font-medium', cor.selo)}>{textoPrazo(p)}</span>
                  </span>
                  <span className="flex items-baseline gap-2">
                    <span className="text-sm text-muted">{p.deve > 0 ? 'Deve' : 'Pagou'}</span>
                    <span className="font-mono text-2xl">{formatBRL(p.deve > 0 ? p.deve : p.pago)}</span>
                  </span>
                  <span className="flex flex-col gap-1.5">
                    <span className="h-2 rounded-full bg-line-2 overflow-hidden" role="img" aria-label={`Pago ${Math.round(pct)}%`}>
                      <span className={cn('block h-full rounded-full transition-[width] duration-500', cor.barra)} style={{ width: `${pct}%` }} />
                    </span>
                    <span className="text-xs text-muted font-mono">Pagou {formatBRL(p.pago)} de {formatBRL(p.total)}</span>
                  </span>
                  <span className="text-sm text-text-2 line-clamp-2">{descreverItens(p.abertas.length > 0 ? p.abertas : p.vendas)}</span>
                  {p.combinado && <span className="text-xs text-muted">Combinou {dataCurta(p.combinado)}</span>}
                </button>
                {p.deve > 0 && (
                  <Button className="mt-auto" aria-label={`Recebi de ${p.nome}`} onClick={() => setRecebendo(p)}>
                    <Icon name="check" size={16} />Recebi
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <NovaVendaModal open={novo} fiado onClose={() => setNovo(false)} onSaved={carregar} />
      <ReceberModal pessoa={recebendo} onClose={() => setRecebendo(null)} onRecebido={() => { setRecebendo(null); carregar() }} />
      <DetalheFiadoModal pessoa={pessoas.find((p) => p.chave === detalhe) ?? null} onClose={() => setDetalhe(null)} onMudou={carregar} />
    </div>
  )
}
