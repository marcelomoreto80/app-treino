import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { db } from '../../db/db'
import { descartarSessao, encerrarSessao, type ResumoSessao } from '../../domain/acoesSessao'
import { formatarRelogio, progressoSessao, restanteSessaoSeg } from '../../domain/sessao'
import type { DadosBase } from '../dados'
import { useAgora, useTelaLigada } from '../hooks'
import { SessaoEsteira } from './Esteira'
import { SessaoMusculacao } from './Musculacao'
import { ResumoTreino } from './Resumo'

function Cronometro({ inicio, duracaoMin }: { inicio: number; duracaoMin: number }) {
  const agora = useAgora(1000)
  const restante = restanteSessaoSeg(inicio, duracaoMin, agora)
  return (
    <div className="text-right">
      <p className="text-xs text-zinc-400">{restante >= 0 ? `faltam dos ${duracaoMin} min` : 'passou do tempo'}</p>
      <p className={`text-3xl font-black tabular-nums ${restante >= 0 ? 'text-energia' : 'text-orange-400'}`}>
        {formatarRelogio(Math.abs(restante))}
      </p>
    </div>
  )
}

export function TelaSessao({ dados }: { dados: DadosBase }) {
  const { id } = useParams()
  const sessaoId = Number(id)
  const navegar = useNavigate()
  const [resumo, setResumo] = useState<ResumoSessao>()
  const [confirmar, setConfirmar] = useState<'encerrar' | 'descartar'>()
  const sessao = useLiveQuery(() => db.sessoes.get(sessaoId), [sessaoId])
  const series = useLiveQuery(() => db.series.where('sessaoId').equals(sessaoId).toArray(), [sessaoId]) ?? []
  const modelo = dados.modelos.find((m) => m.id === sessao?.modeloId)
  useTelaLigada(Boolean(sessao && sessao.status === 'andamento'))

  if (resumo && modelo) return <ResumoTreino resumo={resumo} modelo={modelo} dados={dados} />
  if (sessao === undefined) return <p className="text-zinc-500">Carregando…</p>
  if (!sessao || !modelo || sessao.status !== 'andamento') {
    return (
      <div className="space-y-4 text-center">
        <p className="text-lg">Este treino não está mais em andamento.</p>
        <Link to="/" className="font-semibold text-energia">
          Voltar ao início
        </Link>
      </div>
    )
  }

  async function encerrar(extras = {}) {
    setResumo(await encerrarSessao(db, sessaoId, modelo!, extras))
  }

  const progresso = progressoSessao(modelo, sessao, series)

  return (
    <div className="space-y-4">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-zinc-400">Semana {Math.min(sessao.semanaCiclo, 8)} de 8</p>
          <h1 className="text-2xl font-black leading-tight">{modelo.nome}</h1>
        </div>
        {modelo.tipo === 'musculacao' && <Cronometro inicio={sessao.em} duracaoMin={dados.config.duracaoSessaoMin} />}
      </header>

      <p className="rounded-2xl bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
        ⚠️ Dor no peito, tontura ou falta de ar fora do normal: pare e procure avaliação médica.
      </p>

      {modelo.tipo === 'musculacao' && (
        <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
          <div className="h-full bg-energia transition-all" style={{ width: `${progresso * 100}%` }} />
        </div>
      )}

      {modelo.tipo === 'musculacao' ? (
        <SessaoMusculacao sessao={sessao} modelo={modelo} dados={dados} series={series} />
      ) : (
        <SessaoEsteira sessao={sessao} modelo={modelo} dados={dados} onFim={(extras) => void encerrar(extras)} />
      )}

      {confirmar ? (
        <div className="space-y-2 rounded-3xl bg-zinc-900 p-4">
          <p className="font-semibold">
            {confirmar === 'encerrar'
              ? `Encerrar com ${Math.round(progresso * 100)}% feito?`
              : 'Apagar este treino e tudo o que foi marcado nele?'}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setConfirmar(undefined)} className="h-14 rounded-2xl bg-zinc-800 font-bold">
              Voltar
            </button>
            <button
              type="button"
              onClick={async () => {
                if (confirmar === 'encerrar') await encerrar()
                else {
                  await descartarSessao(db, sessaoId)
                  navegar('/')
                }
              }}
              className={`h-14 rounded-2xl font-bold ${confirmar === 'encerrar' ? 'bg-energia text-zinc-950' : 'bg-red-500 text-white'}`}
            >
              {confirmar === 'encerrar' ? 'Encerrar' : 'Apagar'}
            </button>
          </div>
        </div>
      ) : (
        <div className={`grid grid-cols-3 gap-2 ${modelo.tipo === 'musculacao' ? 'pb-28' : ''}`}>
          <button type="button" onClick={() => setConfirmar('descartar')} className="h-14 rounded-2xl bg-zinc-900 text-sm font-semibold text-zinc-400">
            Descartar
          </button>
          <button
            type="button"
            onClick={() => (progresso >= 0.999 ? void encerrar() : setConfirmar('encerrar'))}
            className="col-span-2 h-14 rounded-2xl bg-zinc-100 text-lg font-black text-zinc-950"
          >
            Encerrar treino
          </button>
        </div>
      )}
    </div>
  )
}
