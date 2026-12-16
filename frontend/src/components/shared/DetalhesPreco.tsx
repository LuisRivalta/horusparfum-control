import { useState } from 'react'
import { COMISSAO, precificar, VARIANTES, type Precificacao } from '@/lib/precificacao'
import type { TipoML } from '@/lib/apiAnuncios'
import { cn, formatBRL } from '@/lib/utils'

const TIPOS: { value: TipoML; label: string }[] = [
  { value: 'gold_special', label: 'Clássico' }, { value: 'gold_pro', label: 'Premium' },
]

export function DetalhesPreco({ custoMedio, volumeMl, vendeDecant }: {
  custoMedio: number; volumeMl: number | null; vendeDecant: boolean
}) {
  const [tipo, setTipo] = useState<TipoML>('gold_special')
  const colunas = VARIANTES.filter((v) => v.ml == null || vendeDecant)
    .map((v) => ({ v, r: precificar({ custoMedio, volumeMl }, v, tipo) }))
  const linhas: { rotulo: string; campo: keyof Precificacao; classe?: string }[] = [
    { rotulo: 'Custo do perfume', campo: 'custoPerfume' },
    { rotulo: 'Insumos', campo: 'insumos' },
    { rotulo: `Comissão (${Math.round(COMISSAO[tipo] * 100)}%)`, campo: 'comissao' },
    { rotulo: 'Tarifa fixa', campo: 'tarifa' },
    { rotulo: 'Lucro líquido', campo: 'lucro', classe: 'text-up' },
    { rotulo: 'Preço sugerido', campo: 'preco', classe: 'text-gold font-medium' },
  ]

  return (
    <section aria-label="Detalhes de preço" className="rounded-xl border border-line bg-raise/40 p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Preço no Mercado Livre</h3>
        <div className="flex gap-1.5">
          {TIPOS.map((t) => (
            <button key={t.value} type="button" aria-pressed={tipo === t.value} onClick={() => setTipo(t.value)}
              className={cn('px-3 py-1 rounded-lg border text-xs cursor-pointer transition-colors',
                tipo === t.value ? 'bg-gold-dim border-gold-line text-gold' : 'border-line text-muted hover:text-text')}>
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-muted">
              <td />
              {colunas.map(({ v }) => (
                <th key={v.chave} scope="col" className="py-1.5 pl-3 text-right font-medium whitespace-nowrap">
                  {v.ml == null ? 'Frasco' : `${v.ml} ml`}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={l.campo} className="border-t border-line">
                <th scope="row" className="py-1.5 text-left font-normal text-text-2 whitespace-nowrap">{l.rotulo}</th>
                {colunas.map(({ v, r }) => (
                  <td key={v.chave} className={cn('py-1.5 pl-3 text-right font-mono tabular-nums whitespace-nowrap', l.classe)}>
                    {r ? formatBRL(r[l.campo]) : '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {vendeDecant && !volumeMl && (
        <p className="text-xs text-warn">Preencha o volume (ml) em Editar para precificar os decants.</p>
      )}
      <p className="text-xs text-muted">A partir de R$ 79 o frete grátis é por conta do vendedor e não está descontado do lucro.</p>
    </section>
  )
}
