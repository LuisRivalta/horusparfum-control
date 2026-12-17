import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Modal } from '@/components/shared/Modal'
import { Button, Input } from '@/components/shared/FormControls'
import { hojeLocal, type PessoaFiado } from '@/lib/fiados'
import { formatBRL } from '@/lib/utils'

export function ReceberModal({ pessoa, onClose, onRecebido }: {
  pessoa: PessoaFiado | null; onClose: () => void; onRecebido: () => void
}) {
  const { user } = useAuth()
  const [valor, setValor] = useState('')
  const [forma, setForma] = useState('Pix')
  const [data, setData] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    if (!pessoa) return
    setValor(pessoa.deve.toFixed(2)); setForma('Pix'); setData(hojeLocal()); setErro(null)
  }, [pessoa])

  const n = Number(valor)
  const resta = pessoa ? Math.round((pessoa.deve - n) * 100) / 100 : 0

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!pessoa || salvando) return
    if (!(n > 0)) { setErro('Informe um valor maior que zero'); return }
    if (resta < 0) { setErro(`${pessoa.nome} deve só ${formatBRL(pessoa.deve)}`); return }
    setSalvando(true); setErro(null)
    const { error } = await supabase.rpc('receber_fiado', {
      p_venda_ids: pessoa.abertas.map((v) => v.id), p_valor: n, p_forma: forma || null,
      p_data: data || null, p_responsavel: user?.email ?? null,
    })
    setSalvando(false)
    if (error) { setErro(error.message); return }
    onRecebido()
  }

  return (
    <Modal open={!!pessoa} onClose={onClose} title={pessoa ? `Recebi de ${pessoa.nome}` : ''} size="sm">
      <form noValidate onSubmit={salvar} className="flex flex-col gap-4">
        <Input label="Valor recebido (R$)" type="number" step="0.01" min="0" value={valor} onChange={(e) => setValor(e.target.value)} className="font-mono text-lg" />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Forma" value={forma} onChange={(e) => setForma(e.target.value)} />
          <Input label="Data" type="date" max={hojeLocal()} value={data} onChange={(e) => setData(e.target.value)} />
        </div>
        {n > 0 && resta >= 0 && (
          <p className="text-sm text-text-2">{resta === 0 ? 'Quita tudo.' : `Ainda fica devendo ${formatBRL(resta)}.`}</p>
        )}
        {erro && <p role="alert" className="text-sm text-down">{erro}</p>}
        <div className="flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={salvando}>{salvando ? 'Salvando...' : 'Confirmar'}</Button>
        </div>
      </form>
    </Modal>
  )
}
