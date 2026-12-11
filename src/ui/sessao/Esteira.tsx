import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { db } from '../../db/db'
import type { IntensidadeEsteira, Sessao, TreinoModelo } from '../../db/tipos'
import { ajustarEtapa, alternarEsteira, proximaEtapa } from '../../domain/acoesSessao'
import { formatarNumero, lerNumeroBR } from '../../domain/numeros'
import { formatarRelogio, posicaoEsteira, tempoEsteiraSeg } from '../../domain/sessao'
import { CampoTexto } from '../componentes/base'
import type { DadosBase } from '../dados'
import { alertar, prepararSom, useAgora } from '../hooks'

const COR: Record<IntensidadeEsteira, string> = {
  leve: 'from-sky-600 to-sky-900',
  rapida: 'from-lime-500 to-lime-800',
  trote: 'from-orange-500 to-rose-700',
}

function useUltimosAjustes(modeloId: string, sessaoId: number) {
  return useLiveQuery(async () => {
    const anteriores = await db.sessoes.where('modeloId').equals(modeloId).toArray()
    const ultima = anteriores
      .filter((s) => s.status === 'concluida' && s.id !== sessaoId)
      .sort((a, b) => b.em - a.em)[0]
    if (!ultima) return []
    return db.etapasFeitas.where('sessaoId').equals(ultima.id!).sortBy('ordem')
  }, [modeloId, sessaoId])
}

export function SessaoEsteira({
  sessao, modelo, dados, onFim,
}: {
  sessao: Sessao
  modelo: TreinoModelo
  dados: DadosBase
  onFim: (extras: { distanciaKm?: number; caloriasKcal?: number }) => void
}) {
  const agora = useAgora(250)
  const decorrido = tempoEsteiraSeg(sessao.esteira, agora)
  const pos = posicaoEsteira(modelo.etapas, decorrido)
  const rodando = sessao.esteira?.rodandoDesde !== undefined
  const etapa = modelo.etapas[pos.indice]
  const proxima = modelo.etapas[pos.indice + 1]
  const total = modelo.etapas.reduce((s, e) => s + e.segundos, 0)
  const ultimos = useUltimosAjustes(modelo.id, sessao.id!)
  const indiceAnterior = useRef(pos.indice)
  const [distancia, setDistancia] = useState('')
  const [calorias, setCalorias] = useState('')

  // Aviso sonoro na troca de etapa; pausa sozinho no fim.
  useEffect(() => {
    if (pos.indice !== indiceAnterior.current) {
      indiceAnterior.current = pos.indice
      if (rodando) alertar(pos.terminou ? 3 : 2)
      if (pos.terminou && rodando) void alternarEsteira(db, sessao)
    }
  }, [pos.indice, pos.terminou, rodando, sessao])

  const ajuste = sessao.ajustesEtapas?.[pos.indice]
  const sugerido = ultimos?.find((e) => e.ordem === pos.indice)
  const velocidade = ajuste?.velocidadeKmh ?? sugerido?.velocidadeKmh
  const inclinacao = ajuste?.inclinacao ?? sugerido?.inclinacao
  const trocarTrote = dados.perfil.nivel === 'caminha30' && sessao.semanaCiclo <= 2

  function mudarAjuste(campo: 'velocidadeKmh' | 'inclinacao', delta: number) {
    const atual = (campo === 'velocidadeKmh' ? velocidade : inclinacao) ?? (campo === 'velocidadeKmh' ? 5 : 0)
    const novo = Math.max(0, Math.round((atual + delta) * 10) / 10)
    void ajustarEtapa(db, sessao, pos.indice, { velocidadeKmh: velocidade, inclinacao, [campo]: novo })
  }

  if (pos.terminou) {
    return (
      <div className="space-y-4">
        <div className="rounded-3xl bg-gradient-to-br from-lime-500 to-emerald-700 p-6 text-center text-zinc-950">
          <p className="text-5xl">🏁</p>
          <p className="text-3xl font-black">Esteira concluída</p>
          <p className="font-semibold">{formatarRelogio(total)} de treino</p>
        </div>
        <p className="text-zinc-400">Se a esteira mostrou, anote (opcional):</p>
        <div className="grid grid-cols-2 gap-3">
          <CampoTexto rotulo="Distância" sufixo="km" valor={distancia} onChange={setDistancia} placeholder="2,5" />
          <CampoTexto rotulo="Calorias" sufixo="kcal" tipo="numeric" valor={calorias} onChange={setCalorias} />
        </div>
        <button
          type="button"
          onClick={() => onFim({ distanciaKm: lerNumeroBR(distancia), caloriasKcal: lerNumeroBR(calorias) })}
          className="h-16 w-full rounded-2xl bg-energia text-xl font-black text-zinc-950"
        >
          Concluir treino
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className={`rounded-3xl bg-gradient-to-br ${COR[etapa.intensidade]} p-6 text-center`}>
        <p className="text-sm font-bold uppercase tracking-widest opacity-80">
          Etapa {pos.indice + 1} de {modelo.etapas.length}
        </p>
        <p className="mt-1 text-4xl font-black">{etapa.nome}</p>
        <p className="mt-2 text-8xl font-black tabular-nums leading-none">{formatarRelogio(pos.restanteSeg)}</p>
        {proxima && (
          <p className="mt-3 font-semibold opacity-90">
            Depois: {proxima.nome} {formatarRelogio(proxima.segundos)}
          </p>
        )}
      </div>

      {etapa.intensidade === 'trote' && trocarTrote && (
        <p className="rounded-2xl bg-zinc-900 p-3 text-sm text-zinc-300">
          Nas semanas 1 e 2 você pode trocar o trote por caminhada rápida.
        </p>
      )}

      <div className="h-3 overflow-hidden rounded-full bg-zinc-800">
        <div className="h-full bg-energia transition-all" style={{ width: `${(decorrido / total) * 100}%` }} />
      </div>
      <p className="text-center text-sm text-zinc-400">
        {formatarRelogio(decorrido)} de {formatarRelogio(total)}
      </p>

      <div className="grid grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => {
            prepararSom()
            void alternarEsteira(db, sessao)
          }}
          className={`col-span-2 h-20 rounded-2xl text-2xl font-black ${
            rodando ? 'bg-zinc-700 text-zinc-100' : 'bg-energia text-zinc-950'
          }`}
        >
          {rodando ? '⏸ Pausar' : decorrido > 0 ? '▶ Continuar' : '▶ Começar'}
        </button>
        <button
          type="button"
          onClick={() => void proximaEtapa(db, sessao, modelo)}
          className="h-20 rounded-2xl bg-zinc-800 text-lg font-bold"
        >
          Próxima ⏭
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {(
          [
            ['velocidadeKmh', 'Velocidade', 'km/h', velocidade, 0.5],
            ['inclinacao', 'Inclinação', '%', inclinacao, 0.5],
          ] as const
        ).map(([campo, rotulo, unidade, valor, passo]) => (
          <div key={campo} className="rounded-2xl bg-zinc-900 p-3 text-center">
            <p className="text-sm text-zinc-400">{rotulo}</p>
            <p className="text-3xl font-black tabular-nums">
              {valor !== undefined ? formatarNumero(valor) : '–'}
              <span className="ml-1 text-base text-zinc-400">{unidade}</span>
            </p>
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={() => mudarAjuste(campo, -passo)} className="h-12 flex-1 rounded-xl bg-zinc-700 text-2xl font-bold">
                −
              </button>
              <button type="button" onClick={() => mudarAjuste(campo, passo)} className="h-12 flex-1 rounded-xl bg-zinc-700 text-2xl font-bold">
                +
              </button>
            </div>
          </div>
        ))}
      </div>
      {sugerido && !ajuste && <p className="text-center text-xs text-zinc-500">Valores da última vez nesta etapa.</p>}

      <ol className="space-y-1">
        {modelo.etapas.map((e, i) => (
          <li
            key={i}
            className={`flex justify-between rounded-xl px-3 py-2 text-sm ${
              i === pos.indice ? 'bg-zinc-800 font-bold' : i < pos.indice ? 'text-zinc-600 line-through' : 'text-zinc-400'
            }`}
          >
            <span>{e.nome}</span>
            <span className="tabular-nums">{formatarRelogio(e.segundos)}</span>
          </li>
        ))}
      </ol>
      {modelo.observacao && <p className="text-center text-sm text-zinc-500">{modelo.observacao}</p>}
    </div>
  )
}
