import { Link } from 'react-router-dom'
import type { TreinoModelo } from '../../db/tipos'
import type { ResumoSessao } from '../../domain/acoesSessao'
import { formatarNumero } from '../../domain/numeros'
import { formatarRelogio, progressoSessao, segundosDeTrote, volumeKg, type Recorde } from '../../domain/sessao'
import type { DadosBase } from '../dados'
import { Confete } from '../componentes/visuais'

function textoRecorde(r: Recorde, nome: string, porTempo: boolean) {
  if (r.tipo === 'carga') return `${nome}: maior carga, ${formatarNumero(r.valor)} kg (antes ${formatarNumero(r.anterior)})`
  if (r.tipo === 'volume') return `${nome}: maior volume, ${formatarNumero(r.valor)} kg (antes ${formatarNumero(r.anterior)})`
  if (porTempo) return `${nome}: mais tempo, ${r.valor} s (antes ${r.anterior})`
  return `${nome}: ${r.valor} reps com ${formatarNumero(r.cargaKg ?? 0)} kg (antes ${r.anterior})`
}

export function ResumoTreino({ resumo, modelo, dados }: { resumo: ResumoSessao; modelo: TreinoModelo; dados: DadosBase }) {
  const progresso = progressoSessao(modelo, resumo.sessao, resumo.series, resumo.sessao.fimEm)
  const completo = progresso >= 0.999
  const volume = volumeKg(resumo.series.filter((s) => dados.exercicios.get(s.exercicioId)?.medida !== 'segundos'))
  const trote = modelo.tipo === 'esteira' ? segundosDeTrote(modelo.etapas, resumo.sessao.esteira?.acumuladoSeg ?? 0) : 0

  return (
    <div className="space-y-4">
      {completo && <Confete />}
      <div className="rounded-3xl bg-gradient-to-br from-lime-400 to-emerald-700 p-6 text-center text-zinc-950">
        <p className="text-6xl">{completo ? '🎉' : '💪'}</p>
        <p className="text-3xl font-black">{completo ? 'Treino completo!' : 'Treino registrado'}</p>
        <p className="font-semibold">{modelo.nome}</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-3xl bg-zinc-900 p-4">
          <p className="text-sm text-zinc-400">Tempo</p>
          <p className="text-3xl font-black tabular-nums">{formatarRelogio(resumo.duracaoSeg)}</p>
        </div>
        <div className="rounded-3xl bg-zinc-900 p-4">
          <p className="text-sm text-zinc-400">Feito</p>
          <p className="text-3xl font-black">{Math.round(progresso * 100)}%</p>
        </div>
        {modelo.tipo === 'musculacao' ? (
          <>
            <div className="rounded-3xl bg-zinc-900 p-4">
              <p className="text-sm text-zinc-400">Volume total</p>
              <p className="text-3xl font-black">{formatarNumero(volume)} kg</p>
            </div>
            <div className="rounded-3xl bg-zinc-900 p-4">
              <p className="text-sm text-zinc-400">Séries</p>
              <p className="text-3xl font-black">
                {resumo.series.length}/{modelo.itens.reduce((s, i) => s + i.series, 0)}
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="rounded-3xl bg-zinc-900 p-4">
              <p className="text-sm text-zinc-400">Trote</p>
              <p className="text-3xl font-black tabular-nums">{formatarRelogio(trote)}</p>
            </div>
            {resumo.sessao.distanciaKm !== undefined && (
              <div className="rounded-3xl bg-zinc-900 p-4">
                <p className="text-sm text-zinc-400">Distância</p>
                <p className="text-3xl font-black">{formatarNumero(resumo.sessao.distanciaKm)} km</p>
              </div>
            )}
          </>
        )}
      </div>

      {resumo.recordes.length > 0 && (
        <div className="rounded-3xl bg-amber-400/10 p-5 ring-1 ring-amber-400/30">
          <p className="mb-2 text-lg font-black text-amber-300">🏆 {resumo.recordes.length} recorde{resumo.recordes.length > 1 ? 's' : ''}</p>
          <ul className="space-y-1">
            {resumo.recordes.map((r, i) => {
              const ex = dados.exercicios.get(r.exercicioId)
              return <li key={i}>{textoRecorde(r, ex?.nome ?? r.exercicioId, ex?.medida === 'segundos')}</li>
            })}
          </ul>
        </div>
      )}

      <Link to="/" className="grid h-16 place-items-center rounded-2xl bg-energia text-xl font-black text-zinc-950">
        Voltar ao início
      </Link>
    </div>
  )
}
