import type { EtapaFeita, Exercicio, ItemTreino, Serie, Sessao } from '../db/tipos'
import { volumeKg } from './sessao'

// ---------- Sugestão de progressão ----------

export type Sugestao =
  | { tipo: 'carga'; de: number; para: number; motivo: string }
  | { tipo: 'reps'; de: number; para: number; motivo: string }
  | { tipo: 'tempo'; de: number; para: number; motivo: string }

/** RIR mínimo para considerar que sobrou folga. */
export const RIR_FOLGA = 3

/** Quanto subir: 2,5 kg em pernas e máquinas grandes; 1 kg com halteres e em músculos pequenos. */
export function incrementoKg(ex: Pick<Exercicio, 'nome' | 'grupo'>): number {
  const pequeno = ['Ombros', 'Bíceps', 'Tríceps', 'Core'].includes(ex.grupo)
  const halteres = /halter/i.test(ex.nome)
  return pequeno || halteres ? 1 : 2.5
}

/**
 * Sugere progredir quando nas 2 últimas vezes todas as séries planejadas foram feitas
 * no topo da faixa de reps (ou do tempo), com a mesma carga e RIR 3 ou mais (sobrou folga).
 * `ultimas` vem da mais recente para a mais antiga.
 */
export function sugestaoProgressao(
  item: Pick<ItemTreino, 'series' | 'alvoMax'>,
  ex: Pick<Exercicio, 'nome' | 'grupo' | 'medida'>,
  ultimas: Pick<Serie, 'cargaKg' | 'reps' | 'rir' | 'ordem'>[][],
): Sugestao | undefined {
  if (ultimas.length < 2) return undefined
  const duas = ultimas.slice(0, 2)
  const carga = Math.max(...duas[0].map((s) => s.cargaKg))
  const cumpriu = duas.every(
    (sessao) =>
      sessao.length >= item.series &&
      sessao.every((s) => s.reps >= item.alvoMax && s.rir !== undefined && s.rir >= RIR_FOLGA && s.cargaKg === carga),
  )
  if (!cumpriu) return undefined
  const motivo = `Nas 2 últimas vezes você fez todas as séries no topo da faixa e ainda sobraram ${RIR_FOLGA} ou mais reps.`
  if (ex.medida === 'segundos') return { tipo: 'tempo', de: item.alvoMax, para: item.alvoMax + 5, motivo }
  if (carga === 0) return { tipo: 'reps', de: item.alvoMax, para: item.alvoMax + 2, motivo }
  return { tipo: 'carga', de: carga, para: carga + incrementoKg(ex), motivo }
}

// ---------- Histórico e recordes ----------

export interface SessaoDoExercicio {
  sessaoId: number
  data: string
  em: number
  series: Serie[]
  cargaMax: number
  repsMax: number
  volume: number
}

/** Séries de um exercício agrupadas por treino concluído, do mais recente para o mais antigo. */
export function historicoDoExercicio(
  series: Serie[],
  sessoes: Map<number, Pick<Sessao, 'id' | 'data' | 'em' | 'status'>>,
): SessaoDoExercicio[] {
  const grupos = new Map<number, Serie[]>()
  for (const s of series) {
    if (sessoes.get(s.sessaoId)?.status !== 'concluida') continue
    const g = grupos.get(s.sessaoId)
    if (g) g.push(s)
    else grupos.set(s.sessaoId, [s])
  }
  return [...grupos.entries()]
    .map(([sessaoId, lista]) => {
      const sessao = sessoes.get(sessaoId)!
      const ordenadas = lista.sort((a, b) => a.ordem - b.ordem)
      return {
        sessaoId,
        data: sessao.data,
        em: sessao.em,
        series: ordenadas,
        cargaMax: Math.max(...ordenadas.map((s) => s.cargaKg)),
        repsMax: Math.max(...ordenadas.map((s) => s.reps)),
        volume: volumeKg(ordenadas),
      }
    })
    .sort((a, b) => b.em - a.em)
}

export interface RecordePessoal {
  exercicioId: string
  vezes: number
  ultimaData: string
  /** Maior carga e as reps feitas com ela (para exercícios por tempo, o maior tempo). */
  cargaMax: { valor: number; reps: number; data: string }
  repsMax: { valor: number; cargaKg: number; data: string }
  volumeMax: { valor: number; data: string }
  /** Carga máxima da primeira vez, para mostrar o quanto evoluiu. */
  cargaInicial: number
}

/** Melhores marcas de um exercício, a partir do histórico. */
export function recordePessoal(exercicioId: string, historico: SessaoDoExercicio[]): RecordePessoal | undefined {
  if (historico.length === 0) return undefined
  const cronologico = [...historico].sort((a, b) => a.em - b.em)
  let cargaMax = { valor: -1, reps: 0, data: '' }
  let repsMax = { valor: -1, cargaKg: 0, data: '' }
  let volumeMax = { valor: -1, data: '' }
  for (const h of cronologico) {
    for (const s of h.series) {
      if (s.cargaKg > cargaMax.valor || (s.cargaKg === cargaMax.valor && s.reps > cargaMax.reps))
        cargaMax = { valor: s.cargaKg, reps: s.reps, data: h.data }
      if (s.reps > repsMax.valor) repsMax = { valor: s.reps, cargaKg: s.cargaKg, data: h.data }
    }
    if (h.volume > volumeMax.valor) volumeMax = { valor: h.volume, data: h.data }
  }
  return {
    exercicioId,
    vezes: historico.length,
    ultimaData: cronologico[cronologico.length - 1].data,
    cargaMax,
    repsMax,
    volumeMax,
    cargaInicial: cronologico[0].cargaMax,
  }
}

// ---------- Esteira ----------

export interface EstatisticasEsteira {
  treinos: number
  minutos: number
  km: number
  /** Minutos em trote (etapas de intensidade trote) somando todos os treinos. */
  minutosTrote: number
  velocidadeMaxKmh?: number
  /** Por treino, do mais antigo ao mais recente, para o gráfico. */
  porTreino: { data: string; minutos: number; km?: number; velocidadeMedia?: number }[]
}

/**
 * Estatísticas dos treinos de esteira concluídos. `trote(ordem)` diz se a etapa daquele
 * treino era de trote no plano.
 */
export function estatisticasEsteira(
  sessoes: Pick<Sessao, 'id' | 'data' | 'em' | 'status' | 'tipo' | 'distanciaKm'>[],
  etapas: EtapaFeita[],
  eTrote: (sessaoId: number, ordem: number) => boolean,
): EstatisticasEsteira {
  const feitas = sessoes.filter((s) => s.tipo === 'esteira' && s.status === 'concluida').sort((a, b) => a.em - b.em)
  let minutos = 0
  let km = 0
  let segTrote = 0
  let velMax: number | undefined
  const porTreino = feitas.map((s) => {
    const minhas = etapas.filter((e) => e.sessaoId === s.id)
    const seg = minhas.reduce((t, e) => t + e.segundos, 0)
    segTrote += minhas.filter((e) => eTrote(s.id!, e.ordem)).reduce((t, e) => t + e.segundos, 0)
    const comVel = minhas.filter((e) => e.velocidadeKmh !== undefined)
    for (const e of comVel) velMax = Math.max(velMax ?? 0, e.velocidadeKmh!)
    const segComVel = comVel.reduce((t, e) => t + e.segundos, 0)
    const velocidadeMedia = segComVel
      ? Math.round((comVel.reduce((t, e) => t + e.velocidadeKmh! * e.segundos, 0) / segComVel) * 10) / 10
      : undefined
    minutos += seg / 60
    km += s.distanciaKm ?? 0
    return { data: s.data, minutos: Math.round(seg / 60), km: s.distanciaKm, velocidadeMedia }
  })
  return {
    treinos: feitas.length,
    minutos: Math.round(minutos),
    km: Math.round(km * 10) / 10,
    minutosTrote: Math.round(segTrote / 60),
    velocidadeMaxKmh: velMax,
    porTreino,
  }
}
