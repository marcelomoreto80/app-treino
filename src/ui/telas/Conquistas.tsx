import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { db } from '../../db/db'
import { marcarConquistasVistas } from '../../domain/acoesMotivacao'
import { chaveData, formatarDataBR } from '../../domain/datas'
import { formatarNumero } from '../../domain/numeros'
import { Cartao, Titulo } from '../componentes/base'
import { Barra, Confete } from '../componentes/visuais'
import type { DadosBase } from '../dados'
import { useMotivacao, type Motivacao } from '../motivacao'

/** Faixa no painel quando sai uma conquista nova. */
export function ConquistaNova({ motivacao }: { motivacao: Motivacao }) {
  const novas = [...motivacao.obtidas.values()].filter((o) => !o.vista)
  if (novas.length === 0) return null
  const defs = novas.map((o) => motivacao.progresso.find((p) => p.def.id === o.id)?.def).filter((d) => d !== undefined)
  return (
    <div className="rounded-3xl bg-gradient-to-br from-amber-300 to-orange-500 p-5 text-zinc-950" role="status">
      <Confete />
      <p className="text-sm font-bold">{novas.length === 1 ? 'Conquista nova!' : `${novas.length} conquistas novas!`}</p>
      <ul className="my-2 space-y-1">
        {defs.map((d) => (
          <li key={d.id} className="text-xl font-black">
            {d.emoji} {d.nome}
          </li>
        ))}
      </ul>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Link to="/conquistas" className="grid min-h-12 place-items-center rounded-2xl bg-zinc-950/15 font-bold">
          Ver todas
        </Link>
        <button
          type="button"
          onClick={() => void marcarConquistasVistas(db, novas.map((n) => n.id))}
          className="min-h-12 rounded-2xl bg-zinc-950 font-bold text-amber-300"
        >
          Valeu!
        </button>
      </div>
    </div>
  )
}

export function Conquistas({ dados }: { dados: DadosBase }) {
  const [hoje] = useState(() => chaveData(new Date()))
  const navegar = useNavigate()
  const m = useMotivacao(dados, hoje)
  if (!m) return <p className="text-zinc-500">Carregando…</p>
  const feitas = m.progresso.filter((p) => p.feita || m.obtidas.has(p.def.id))
  const abertas = m.progresso.filter((p) => !p.feita && !m.obtidas.has(p.def.id))

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => navegar(-1)} className="h-12 rounded-full bg-zinc-900 px-4 text-sm font-semibold">
          ‹ Voltar
        </button>
        <h1 className="text-3xl font-black">Conquistas</h1>
      </div>
      <p className="text-zinc-400">
        {feitas.length} de {m.progresso.length} conquistadas.
      </p>

      <div className="grid grid-cols-2 gap-3">
        <Cartao>
          <Titulo>Semanas completas</Titulo>
          <p className="text-4xl font-black tabular-nums">{m.semanas.atual}</p>
          <p className="text-sm text-zinc-400">seguidas · melhor: {m.semanas.melhor}</p>
        </Cartao>
        <Cartao>
          <Titulo>Medalhas</Titulo>
          <p className="text-4xl font-black tabular-nums text-amber-300">{feitas.length}</p>
          <p className="text-sm text-zinc-400">de {m.progresso.length}</p>
        </Cartao>
      </div>

      {feitas.length > 0 && (
        <ul className="grid grid-cols-2 gap-3" aria-label="Conquistadas">
          {feitas.map((p) => {
            const em = m.obtidas.get(p.def.id)?.em
            return (
              <li key={p.def.id} className="rounded-3xl bg-amber-400/10 p-4 ring-1 ring-amber-400/30">
                <p className="text-4xl">{p.def.emoji}</p>
                <p className="mt-1 font-black leading-tight">{p.def.nome}</p>
                <p className="text-xs text-zinc-400">{em ? `em ${formatarDataBR(chaveData(new Date(em)))}` : 'agora'}</p>
              </li>
            )
          })}
        </ul>
      )}

      {abertas.length > 0 && (
        <Cartao>
          <Titulo>Próximas</Titulo>
          <ul className="space-y-4" aria-label="Próximas conquistas">
            {abertas.map((p) => (
              <li key={p.def.id} className="flex items-center gap-3">
                <span className="text-3xl grayscale opacity-60">{p.def.emoji}</span>
                <div className="flex-1">
                  <p className="font-bold">{p.def.nome}</p>
                  <p className="text-sm text-zinc-400">{p.def.descricao}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="flex-1">
                      <Barra fracao={p.atual / p.def.alvo} cor="bg-amber-400" />
                    </div>
                    <span className="text-xs tabular-nums text-zinc-400">
                      {formatarNumero(p.atual)}/{formatarNumero(p.def.alvo)} {p.def.unidade}
                    </span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Cartao>
      )}
    </div>
  )
}
