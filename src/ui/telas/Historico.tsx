import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { db } from '../../db/db'
import type { Sessao } from '../../db/tipos'
import { formatarDataBR } from '../../domain/datas'
import { formatarNumero } from '../../domain/numeros'
import { estatisticasEsteira, historicoDoExercicio, recordePessoal } from '../../domain/progressao'
import { volumeKg } from '../../domain/sessao'
import { Cartao, Chip, Titulo } from '../componentes/base'
import { GraficoLinha } from '../componentes/Graficos'
import type { DadosBase } from '../dados'

type Aba = 'exercicios' | 'treinos' | 'esteira'
const ABAS: [Aba, string][] = [['exercicios', 'Exercícios'], ['treinos', 'Treinos'], ['esteira', 'Esteira']]

function useConcluidas() {
  return useLiveQuery(async () => {
    const sessoes = await db.sessoes.where('status').equals('concluida').toArray()
    return new Map(sessoes.map((s) => [s.id!, s]))
  })
}

function Voltar() {
  const navegar = useNavigate()
  return (
    <button type="button" onClick={() => navegar(-1)} className="h-12 rounded-full bg-zinc-900 px-4 text-sm font-semibold">
      ‹ Voltar
    </button>
  )
}

function AbaExercicios({ dados }: { dados: DadosBase }) {
  const sessoes = useConcluidas()
  const series = useLiveQuery(() => db.series.toArray())
  if (!sessoes || !series) return null
  const ids = [...new Set(series.map((s) => s.exercicioId))]
  const recordes = ids
    .map((id) => recordePessoal(id, historicoDoExercicio(series.filter((s) => s.exercicioId === id), sessoes)))
    .filter((r) => r !== undefined)
    .sort((a, b) => (a.ultimaData < b.ultimaData ? 1 : -1))

  if (recordes.length === 0) return <Cartao><p className="text-zinc-400">Seus recordes aparecem aqui depois do primeiro treino concluído.</p></Cartao>

  return (
    <div className="space-y-2">
      {recordes.map((r) => {
        const ex = dados.exercicios.get(r.exercicioId)
        const porTempo = ex?.medida === 'segundos'
        const evolucao = r.cargaMax.valor - r.cargaInicial
        return (
          <Link key={r.exercicioId} to={`/historico/exercicio/${r.exercicioId}`} className="flex items-center gap-3 rounded-2xl bg-zinc-900 p-4 ring-1 ring-white/5">
            <div className="flex-1">
              <p className="font-bold">{ex?.nome ?? r.exercicioId}</p>
              <p className="text-sm text-zinc-400">
                {r.vezes} {r.vezes === 1 ? 'vez' : 'vezes'} · última em {formatarDataBR(r.ultimaData).slice(0, 5)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-lg font-black">
                🏆 {porTempo ? `${r.repsMax.valor} s` : r.cargaMax.valor > 0 ? `${formatarNumero(r.cargaMax.valor)} kg` : `${r.repsMax.valor} reps`}
              </p>
              {!porTempo && evolucao > 0 && <p className="text-sm font-bold text-energia">+{formatarNumero(evolucao)} kg</p>}
            </div>
          </Link>
        )
      })}
    </div>
  )
}

function AbaTreinos({ dados }: { dados: DadosBase }) {
  const sessoes = useConcluidas()
  const series = useLiveQuery(() => db.series.toArray())
  if (!sessoes || !series) return null
  const lista = [...sessoes.values()].sort((a, b) => b.em - a.em)
  if (lista.length === 0) return <Cartao><p className="text-zinc-400">Nenhum treino concluído ainda.</p></Cartao>
  const duracao = (s: Sessao) => (s.tipo === 'esteira' ? (s.esteira?.acumuladoSeg ?? 0) / 60 : s.fimEm ? (s.fimEm - s.em) / 60000 : 0)
  return (
    <div className="space-y-2">
      {lista.map((s) => {
        const minhas = series.filter((x) => x.sessaoId === s.id)
        return (
          <Link key={s.id} to={`/dia/${s.data}`} className="flex items-center gap-3 rounded-2xl bg-zinc-900 p-4 ring-1 ring-white/5">
            <span className="text-2xl">{s.tipo === 'esteira' ? '🏃' : '🏋️'}</span>
            <div className="flex-1">
              <p className="font-bold">{dados.modelos.find((m) => m.id === s.modeloId)?.nome ?? 'Treino'}</p>
              <p className="text-sm text-zinc-400">
                {formatarDataBR(s.data)} · {Math.round(duracao(s))} min
              </p>
            </div>
            <p className="text-right text-sm text-zinc-300">
              {s.tipo === 'esteira'
                ? s.distanciaKm !== undefined
                  ? `${formatarNumero(s.distanciaKm)} km`
                  : ''
                : `${minhas.length} séries · ${formatarNumero(volumeKg(minhas))} kg`}
            </p>
          </Link>
        )
      })}
    </div>
  )
}

function AbaEsteira({ dados }: { dados: DadosBase }) {
  const sessoes = useLiveQuery(() => db.sessoes.where('status').equals('concluida').toArray())
  const etapas = useLiveQuery(() => db.etapasFeitas.toArray())
  if (!sessoes || !etapas) return null
  const modeloDe = new Map(sessoes.map((s) => [s.id!, dados.modelos.find((m) => m.id === s.modeloId)]))
  const e = estatisticasEsteira(sessoes, etapas, (id, ordem) => modeloDe.get(id)?.etapas[ordem]?.intensidade === 'trote')
  if (e.treinos === 0) return <Cartao><p className="text-zinc-400">Nenhum treino de esteira concluído ainda.</p></Cartao>
  return (
    <div className="space-y-4">
      <Cartao>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-3xl font-black text-energia">{e.treinos}</p>
            <p className="text-sm text-zinc-400">treinos</p>
          </div>
          <div>
            <p className="text-3xl font-black">{e.minutos} min</p>
            <p className="text-sm text-zinc-400">na esteira</p>
          </div>
          <div>
            <p className="text-3xl font-black">{e.minutosTrote} min</p>
            <p className="text-sm text-zinc-400">trotando</p>
          </div>
          <div>
            <p className="text-3xl font-black">{e.km > 0 ? `${formatarNumero(e.km)} km` : '–'}</p>
            <p className="text-sm text-zinc-400">{e.velocidadeMaxKmh ? `máx. ${formatarNumero(e.velocidadeMaxKmh)} km/h` : 'distância'}</p>
          </div>
        </div>
      </Cartao>
      <Cartao>
        <Titulo>Velocidade média por treino</Titulo>
        <GraficoLinha
          dados={e.porTreino.filter((p) => p.velocidadeMedia !== undefined)}
          unidade="km/h"
          series={[{ chave: 'velocidadeMedia', nome: 'Velocidade média', cor: '#a3e635' }]}
        />
      </Cartao>
    </div>
  )
}

export function Historico({ dados }: { dados: DadosBase }) {
  const [params, setParams] = useSearchParams()
  const aba = (ABAS.find(([a]) => a === params.get('aba'))?.[0] ?? 'exercicios') as Aba
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Voltar />
        <h1 className="text-3xl font-black">Histórico</h1>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {ABAS.map(([a, nome]) => (
          <Chip key={a} ativo={aba === a} onClick={() => setParams({ aba: a }, { replace: true })}>
            {nome}
          </Chip>
        ))}
      </div>
      {aba === 'exercicios' && <AbaExercicios dados={dados} />}
      {aba === 'treinos' && <AbaTreinos dados={dados} />}
      {aba === 'esteira' && <AbaEsteira dados={dados} />}
    </div>
  )
}

export function HistoricoExercicio({ dados }: { dados: DadosBase }) {
  const { id = '' } = useParams()
  const sessoes = useConcluidas()
  const series = useLiveQuery(() => db.series.where('exercicioId').equals(id).toArray(), [id])
  const ex = dados.exercicios.get(id)
  if (!sessoes || !series) return null
  const historico = historicoDoExercicio(series, sessoes)
  const r = recordePessoal(id, historico)
  const porTempo = ex?.medida === 'segundos'
  const grafico = [...historico].reverse().map((h) => ({ data: h.data, carga: h.cargaMax, reps: h.repsMax, volume: h.volume }))

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Voltar />
        <h1 className="text-2xl font-black leading-tight">{ex?.nome ?? id}</h1>
      </div>
      {r && (
        <Cartao>
          <Titulo>Recordes</Titulo>
          <div className="grid grid-cols-3 gap-2 text-center">
            {!porTempo && (
              <div>
                <p className="text-2xl font-black">{formatarNumero(r.cargaMax.valor)} kg</p>
                <p className="text-xs text-zinc-400">maior carga ({r.cargaMax.reps} reps)</p>
              </div>
            )}
            <div>
              <p className="text-2xl font-black">
                {r.repsMax.valor}
                {porTempo ? ' s' : ''}
              </p>
              <p className="text-xs text-zinc-400">{porTempo ? 'maior tempo' : `mais reps (${formatarNumero(r.repsMax.cargaKg)} kg)`}</p>
            </div>
            {!porTempo && (
              <div>
                <p className="text-2xl font-black">{formatarNumero(r.volumeMax.valor)}</p>
                <p className="text-xs text-zinc-400">maior volume (kg)</p>
              </div>
            )}
          </div>
        </Cartao>
      )}
      <Cartao>
        <Titulo>{porTempo ? 'Tempo por treino' : 'Maior carga por treino'}</Titulo>
        <GraficoLinha
          dados={grafico}
          unidade={porTempo ? 's' : 'kg'}
          series={[{ chave: porTempo ? 'reps' : 'carga', nome: porTempo ? 'Tempo' : 'Carga', cor: '#a3e635' }]}
        />
      </Cartao>
      <Cartao>
        <Titulo>Todas as vezes</Titulo>
        {historico.length === 0 && <p className="text-zinc-400">Ainda não feito em nenhum treino concluído.</p>}
        <ul className="divide-y divide-zinc-800">
          {historico.map((h) => (
            <li key={h.sessaoId} className="py-2">
              <p className="font-semibold">{formatarDataBR(h.data)}</p>
              <p className="text-sm text-zinc-400">
                {h.series
                  .map((s) => (porTempo ? `${s.reps} s` : `${formatarNumero(s.cargaKg)} kg × ${s.reps}`) + (s.rir !== undefined ? ` (RIR ${s.rir})` : ''))
                  .join(' · ')}
              </p>
            </li>
          ))}
        </ul>
      </Cartao>
    </div>
  )
}
