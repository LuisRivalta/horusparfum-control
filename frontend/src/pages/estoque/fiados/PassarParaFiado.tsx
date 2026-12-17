import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Button, Input } from '@/components/shared/FormControls'

/** Venda comum já registrada que na verdade ainda não foi paga por inteiro (ex.: "PIX 2x"). */
export function PassarParaFiado({ vendaId, onFeito }: { vendaId: string; onFeito: () => void }) {
  const { user } = useAuth()
  const [aberto, setAberto] = useState(false)
  const [pago, setPago] = useState('')
  const [combinado, setCombinado] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    setSalvando(true); setErro(null)
    const { error } = await supabase.rpc('marcar_fiado', {
      p_venda_id: vendaId, p_combinado: combinado || null, p_pago: Number(pago) || 0, p_responsavel: user?.email ?? null,
    })
    setSalvando(false)
    if (error) setErro(error.message)
    else onFeito()
  }

  if (!aberto) return <Button type="button" variant="secondary" size="sm" onClick={() => setAberto(true)}>Passar para fiado</Button>
  return (
    <form onSubmit={salvar} className="w-full flex flex-col gap-3 p-3 rounded-lg border border-gold-line bg-gold-dim">
      <p className="text-sm text-text-2">O valor cheio sai do caixa e fica só o que já foi pago. O resto entra quando a pessoa pagar.</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input label="Já pagou (R$)" type="number" step="0.01" min="0" value={pago} onChange={(e) => setPago(e.target.value)} placeholder="0,00" />
        <Input label="Combinou pagar em (opcional)" type="date" value={combinado} onChange={(e) => setCombinado(e.target.value)} />
      </div>
      {erro && <p role="alert" className="text-sm text-down">{erro}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => setAberto(false)}>Voltar</Button>
        <Button type="submit" size="sm" disabled={salvando}>{salvando ? 'Salvando...' : 'Passar para fiado'}</Button>
      </div>
    </form>
  )
}
