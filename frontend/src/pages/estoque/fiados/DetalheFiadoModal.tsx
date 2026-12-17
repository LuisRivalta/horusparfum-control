import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Modal } from '@/components/shared/Modal'
import { Button, Input } from '@/components/shared/FormControls'
import { pagamentosDe, saldoVenda, type PessoaFiado } from '@/lib/fiados'
import { formatBRL } from '@/lib/utils'
import { dataCurta, descreverItens } from './formato'

export function DetalheFiadoModal({ pessoa, onClose, onMudou }: {
  pessoa: PessoaFiado | null; onClose: () => void; onMudou: () => void
}) {
  const [desfazendo, setDesfazendo] = useState<string | null>(null) // pagamento esperando a confirmação
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => { setDesfazendo(null); setErro(null) }, [pessoa?.chave])

  async function gravar(fn: () => PromiseLike<{ error: { message: string } | null }>) {
    setOcupado(true); setErro(null)
    const { error } = await fn()
    setOcupado(false)
    if (error) { setErro(error.message); return }
    setDesfazendo(null)
    onMudou()
  }

  return (
    <Modal open={!!pessoa} onClose={onClose} title={pessoa?.nome ?? ''} size="lg">
      {pessoa && (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-text-2">
            {pessoa.deve > 0 ? <>Deve <strong className="font-mono text-text">{formatBRL(pessoa.deve)}</strong></> : 'Pagou tudo.'}
          </p>
          {erro && <p role="alert" className="text-sm text-down">{erro}</p>}
          {[...pessoa.vendas].reverse().map((v) => {
            const { falta } = saldoVenda(v)
            return (
              <section key={v.id} aria-label={`Venda #${v.numero}`} className="rounded-xl border border-line p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h3 className="font-medium">{descreverItens([v])}</h3>
                  <span className={`font-mono text-sm ${falta > 0 ? 'text-gold' : 'text-up'}`}>
                    {falta > 0 ? `falta ${formatBRL(falta)}` : 'pago'}
                  </span>
                </div>
                <p className="text-xs text-muted">Venda #{v.numero} em {dataCurta(v.data_venda)}, total {formatBRL(Number(v.total_bruto))}</p>
                {falta > 0 && (
                  <div className="max-w-[220px]">
                    <Input label="Combinou pagar em" type="date" defaultValue={v.fiado_combinado ?? ''} disabled={ocupado}
                      onBlur={(e) => {
                        const nova = e.target.value || null
                        if (nova !== v.fiado_combinado) gravar(() => supabase.from('vendas').update({ fiado_combinado: nova }).eq('id', v.id))
                      }} />
                  </div>
                )}
                {pagamentosDe(v).length > 0 && (
                  <ul className="flex flex-col divide-y divide-line border-t border-line text-sm">
                    {pagamentosDe(v).sort((a, b) => a.created_at.localeCompare(b.created_at)).map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                        <span className="text-text-2">{new Date(p.created_at).toLocaleDateString('pt-BR')}{p.forma_pagamento ? ` · ${p.forma_pagamento}` : ''}</span>
                        <span className="flex items-center gap-2">
                          <span className="font-mono text-up">{formatBRL(Number(p.valor))}</span>
                          {desfazendo === p.id ? (
                            <>
                              <Button type="button" size="sm" variant="danger" disabled={ocupado}
                                onClick={() => gravar(() => supabase.from('transacoes').delete().eq('id', p.id).eq('origem', 'fiado'))}>
                                Desfazer mesmo
                              </Button>
                              <Button type="button" size="sm" variant="ghost" onClick={() => setDesfazendo(null)}>Não</Button>
                            </>
                          ) : (
                            <Button type="button" size="sm" variant="ghost" aria-label={`Desfazer pagamento de ${formatBRL(Number(p.valor))}`}
                              onClick={() => setDesfazendo(p.id)}>
                              Desfazer
                            </Button>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )
          })}
        </div>
      )}
    </Modal>
  )
}
