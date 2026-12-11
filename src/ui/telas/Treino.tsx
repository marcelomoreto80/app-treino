import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { TreinoModelo } from '../../db/tipos'
import { nomeDiaSemana } from '../../domain/datas'
import { avisoDeLimitacao } from '../../domain/limitacoes'
import { duracaoEtapasMin } from '../../domain/seed'
import { Cartao, Titulo } from '../componentes/base'
import type { DadosBase } from '../dados'
import { Botao } from '../componentes/base'
import { useIniciarTreino } from '../useIniciar'

function AvisoSeguranca() {
  return (
    <p className="rounded-2xl bg-amber-500/10 p-3 text-sm text-amber-200 ring-1 ring-amber-500/20">
      ⚠️ Se sentir dor no peito, tontura ou falta de ar fora do normal, pare o treino e procure avaliação médica.
    </p>
  )
}

function alvo(min: number, max: number, segundos: boolean, porLado?: boolean) {
  const faixa = min === max ? `${min}` : `${min}–${max}`
  return `${faixa}${segundos ? ' s' : ''}${porLado ? ' cada perna' : ''}`
}

function DetalheModelo({ modelo, dados }: { modelo: TreinoModelo; dados: DadosBase }) {
  const { exercicios, perfil } = dados
  if (modelo.tipo === 'esteira') {
    return (
      <ol className="mt-3 space-y-1">
        {modelo.etapas.map((e, i) => (
          <li key={i} className="flex justify-between rounded-xl bg-zinc-800/60 px-3 py-2">
            <span className={e.intensidade === 'trote' ? 'font-bold text-energia' : ''}>{e.nome}</span>
            <span className="tabular-nums text-zinc-300">{e.segundos / 60} min</span>
          </li>
        ))}
      </ol>
    )
  }
  return (
    <div className="mt-3 space-y-2">
      <p className="text-sm text-zinc-400">
        {modelo.aquecimentoMin} min de aquecimento, exercícios, {modelo.desaceleracaoMin} min de desaceleração. Descanso
        de 30 a 45 s entre séries.
      </p>
      <ol className="space-y-2">
        {modelo.itens.map((it, i) => {
          const ex = exercicios.get(it.exercicioId)
          if (!ex) return null
          const aviso = avisoDeLimitacao(ex, perfil.limitacoes, exercicios)
          return (
            <li key={it.exercicioId} className="rounded-2xl bg-zinc-800/60 p-3">
              <div className="flex items-center gap-2">
                <span className="w-5 text-sm text-zinc-500">{i + 1}</span>
                <span className="flex-1 font-semibold">{ex.nome}</span>
                <span className="tabular-nums text-zinc-300">
                  {it.series} × {alvo(it.alvoMin, it.alvoMax, ex.medida === 'segundos', it.porLado)}
                </span>
              </div>
              {it.prioritario && <p className="ml-7 text-xs font-bold text-energia">PRIORIDADE se faltar tempo</p>}
              {aviso && (
                <p className="ml-7 mt-1 text-sm text-amber-300">
                  Pode incomodar: {aviso.limitacoes.join(', ')}.{' '}
                  {aviso.alternativa
                    ? `Alternativa: ${aviso.alternativa.nome}.`
                    : 'Use carga leve e amplitude confortável, ou troque por outro exercício.'}
                </p>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export function Treino({ dados }: { dados: DadosBase }) {
  const [aberto, setAberto] = useState<string | null>(null)
  const iniciar = useIniciarTreino(dados)
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-black">Plano da semana</h1>
      <Link to="/historico" className="flex min-h-14 items-center justify-between rounded-2xl bg-zinc-900 px-5 font-bold ring-1 ring-white/5">
        <span>🏆 Histórico e recordes</span>
        <span className="text-energia">›</span>
      </Link>
      <AvisoSeguranca />
      {dados.modelos.map((m) => (
        <Cartao key={m.id}>
          <button type="button" className="w-full text-left" onClick={() => setAberto(aberto === m.id ? null : m.id)}>
            <Titulo>{nomeDiaSemana(m.diaSemana)}</Titulo>
            <div className="flex items-center justify-between">
              <p className="text-xl font-bold">{m.nome}</p>
              <span className="text-zinc-500">{aberto === m.id ? '▲' : '▼'}</span>
            </div>
            <p className="text-sm text-zinc-400">
              {m.tipo === 'esteira'
                ? `${duracaoEtapasMin(m.etapas)} min guiados`
                : `${m.itens.length} exercícios · ${m.observacao ?? ''}`}
            </p>
          </button>
          {aberto === m.id && (
            <>
              <DetalheModelo modelo={m} dados={dados} />
              <Botao className="mt-4" onClick={() => void iniciar(m)}>
                Começar este treino
              </Botao>
              <Link
                to={`/treino/editar/${m.id}`}
                className="mt-2 grid min-h-14 place-items-center rounded-2xl bg-zinc-800 text-lg font-bold"
              >
                Editar {m.nome}
              </Link>
            </>
          )}
        </Cartao>
      ))}
      <Cartao>
        <Titulo>sábado e domingo</Titulo>
        <p className="text-xl font-bold">Descanso</p>
        <p className="text-sm text-zinc-400">Caminhada leve ou mobilidade, se quiser. Feriados também contam como descanso.</p>
      </Cartao>
    </div>
  )
}
