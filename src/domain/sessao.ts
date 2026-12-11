import type { EtapaEsteira, Exercicio, ItemTreino, Serie, Sessao, TreinoModelo } from '../db/tipos'

// ---------- Séries pré-preenchidas ----------

export interface ValorSerie {
  cargaKg: number
  reps: number
  rir?: number
}

/**
 * Valores iniciais de cada série: os da última vez que o exercício foi feito,
 * série por série. Sem histórico, começa com carga 0 e o alvo máximo de reps.
 * Se hoje há mais séries do que da última vez, repete a última série feita.
 */
export function valoresIniciais(item: ItemTreino, ultimaVez: Serie[]): ValorSerie[] {
  const anteriores = [...ultimaVez].sort((a, b) => a.ordem - b.ordem)
  return Array.from({ length: item.series }, (_, i) => {
    const ref = anteriores[i] ?? anteriores[anteriores.length - 1]
    return ref ? { cargaKg: ref.cargaKg, reps: ref.reps } : { cargaKg: 0, reps: item.alvoMax }
  })
}

/** Séries da sessão anterior mais recente (já encerrada) que tem o exercício. */
export function seriesDaUltimaVez(
  historico: Serie[],
  sessoesEncerradas: Set<number>,
): Serie[] {
  const validas = historico.filter((s) => sessoesEncerradas.has(s.sessaoId))
  if (validas.length === 0) return []
  const maisRecente = validas.reduce((a, b) => (b.em > a.em ? b : a)).sessaoId
  return validas.filter((s) => s.sessaoId === maisRecente)
}

// ---------- Volume e progresso ----------

export function volumeKg(series: Pick<Serie, 'cargaKg' | 'reps'>[]): number {
  return series.reduce((s, x) => s + x.cargaKg * x.reps, 0)
}

/** Exercício que de fato está sendo feito no lugar do item do plano. */
export function exercicioEfetivo(sessao: Pick<Sessao, 'trocas'>, exercicioId: string): string {
  return sessao.trocas?.[exercicioId] ?? exercicioId
}

/**
 * Quanto do treino planejado foi feito, de 0 a 1.
 * Musculação: séries feitas / séries planejadas (pular conta como não feito).
 * Esteira: tempo feito / tempo planejado.
 */
export function progressoSessao(
  modelo: TreinoModelo,
  sessao: Pick<Sessao, 'trocas' | 'esteira'>,
  series: Pick<Serie, 'exercicioId'>[],
  agora = Date.now(),
): number {
  if (modelo.tipo === 'esteira') {
    const total = modelo.etapas.reduce((s, e) => s + e.segundos, 0)
    return total ? Math.min(1, tempoEsteiraSeg(sessao.esteira, agora) / total) : 0
  }
  const planejadas = modelo.itens.reduce((s, i) => s + i.series, 0)
  if (!planejadas) return 0
  let feitas = 0
  for (const item of modelo.itens) {
    const id = exercicioEfetivo(sessao, item.exercicioId)
    feitas += Math.min(item.series, series.filter((s) => s.exercicioId === id).length)
  }
  return feitas / planejadas
}

// ---------- Recordes ----------

export type TipoRecorde = 'carga' | 'reps' | 'volume'

export interface Recorde {
  exercicioId: string
  tipo: TipoRecorde
  valor: number
  /** Carga em que as reps foram feitas (recorde de reps). */
  cargaKg?: number
  anterior: number
}

/**
 * Recordes batidos nesta sessão, comparando com todas as sessões anteriores.
 * Na primeira vez que um exercício é feito não há recorde (não há com o que comparar).
 * - carga: maior carga já usada
 * - reps: mais reps com uma carga igual ou maior que qualquer anterior com ao menos aquela carga
 * - volume: maior volume (carga × reps) do exercício numa sessão
 */
export function recordesDaSessao(
  atuais: Serie[],
  anteriores: Serie[],
  exercicios: Map<string, Exercicio>,
): Recorde[] {
  const recordes: Recorde[] = []
  const ids = [...new Set(atuais.map((s) => s.exercicioId))]
  for (const id of ids) {
    const hoje = atuais.filter((s) => s.exercicioId === id)
    const antes = anteriores.filter((s) => s.exercicioId === id)
    if (antes.length === 0) continue
    const porTempo = exercicios.get(id)?.medida === 'segundos'

    if (!porTempo) {
      const cargaAntes = Math.max(...antes.map((s) => s.cargaKg))
      const cargaHoje = Math.max(...hoje.map((s) => s.cargaKg))
      if (cargaHoje > cargaAntes)
        recordes.push({ exercicioId: id, tipo: 'carga', valor: cargaHoje, anterior: cargaAntes })
    }

    let melhorReps: Recorde | undefined
    for (const s of hoje) {
      const comparaveis = antes.filter((a) => a.cargaKg >= s.cargaKg)
      if (comparaveis.length === 0) continue
      const maxAntes = Math.max(...comparaveis.map((a) => a.reps))
      if (s.reps > maxAntes && (!melhorReps || s.reps - maxAntes > melhorReps.valor - melhorReps.anterior))
        melhorReps = { exercicioId: id, tipo: 'reps', valor: s.reps, cargaKg: s.cargaKg, anterior: maxAntes }
    }
    if (melhorReps) recordes.push(melhorReps)

    if (!porTempo) {
      const porSessao = new Map<number, number>()
      for (const s of antes) porSessao.set(s.sessaoId, (porSessao.get(s.sessaoId) ?? 0) + s.cargaKg * s.reps)
      const volAntes = Math.max(...porSessao.values())
      const volHoje = volumeKg(hoje)
      if (volHoje > volAntes) recordes.push({ exercicioId: id, tipo: 'volume', valor: volHoje, anterior: volAntes })
    }
  }
  return recordes
}

// ---------- Cronômetros (sempre por horário, para sobreviver à tela bloqueada) ----------

export function segundosRestantes(ate: number | undefined, agora = Date.now()): number {
  if (!ate) return 0
  return Math.max(0, Math.ceil((ate - agora) / 1000))
}

/** Segundos que faltam dos minutos da sessão (negativo quando passou). */
export function restanteSessaoSeg(inicioEm: number, duracaoMin: number, agora = Date.now()): number {
  return Math.round(duracaoMin * 60 - (agora - inicioEm) / 1000)
}

export function tempoEsteiraSeg(estado: Sessao['esteira'], agora = Date.now()): number {
  if (!estado) return 0
  const rodando = estado.rodandoDesde !== undefined ? (agora - estado.rodandoDesde) / 1000 : 0
  return estado.acumuladoSeg + rodando
}

export function pausarEsteira(estado: Sessao['esteira'], agora = Date.now()): NonNullable<Sessao['esteira']> {
  return { acumuladoSeg: tempoEsteiraSeg(estado, agora) }
}

export function retomarEsteira(estado: Sessao['esteira'], agora = Date.now()): NonNullable<Sessao['esteira']> {
  return { acumuladoSeg: estado?.acumuladoSeg ?? 0, rodandoDesde: agora }
}

export interface PosicaoEsteira {
  indice: number // etapa atual; = etapas.length quando terminou
  restanteSeg: number // na etapa atual
  terminou: boolean
}

export function posicaoEsteira(etapas: EtapaEsteira[], decorridoSeg: number): PosicaoEsteira {
  let acumulado = 0
  for (let i = 0; i < etapas.length; i++) {
    acumulado += etapas[i].segundos
    if (decorridoSeg < acumulado)
      return { indice: i, restanteSeg: Math.ceil(acumulado - decorridoSeg), terminou: false }
  }
  return { indice: etapas.length, restanteSeg: 0, terminou: true }
}

/** Segundos decorridos no início de uma etapa (para o botão "próxima etapa"). */
export function inicioDaEtapa(etapas: EtapaEsteira[], indice: number): number {
  return etapas.slice(0, indice).reduce((s, e) => s + e.segundos, 0)
}

/** Tempo total de trote numa sessão de esteira, considerando até onde chegou. */
export function segundosDeTrote(etapas: EtapaEsteira[], decorridoSeg: number): number {
  let inicio = 0
  let trote = 0
  for (const e of etapas) {
    const feito = Math.max(0, Math.min(e.segundos, decorridoSeg - inicio))
    if (e.intensidade === 'trote') trote += feito
    inicio += e.segundos
  }
  return trote
}

/** mm:ss (com sinal quando negativo). */
export function formatarRelogio(segundos: number): string {
  const neg = segundos < 0
  const s = Math.abs(Math.round(segundos))
  const txt = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  return neg ? `-${txt}` : txt
}
