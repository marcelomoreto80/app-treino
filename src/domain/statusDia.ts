import type {
  Configuracoes, DataChave, DiaJustificado, MetasTipoDia, Refeicao, RegistroAgua, RegistroMedidas,
  RegistroPeso, Sessao, TipoDia, TreinoModelo,
} from '../db/tipos'
import { alimentacaoOk, totalAgua, totalProteina } from './alimentacao'
import { dataDaChave, diaPlanejado, somarDias } from './datas'

/** Tudo o que importa de um dia para dar a cor e a pontuação. */
export interface ResumoDia {
  data: DataChave
  tipo: TipoDia
  treinoConcluido: boolean
  aguaMl: number
  proteinaG: number
  alimentacaoOk: boolean
  qtdRefeicoes: number
  temRegistro: boolean
  justificado?: string
  meta: MetasTipoDia
}

export type CorDia = 'verde' | 'amarelo' | 'vermelho' | 'azul' | 'cinza' | 'justificado' | 'pendente' | 'futuro'

export interface StatusDia {
  data: DataChave
  cor: CorDia
  /** 0 a 100. */
  pontos: number
  partes: { treino: number; agua: number; alimentacao: number }
  /** Quanto cada parte vale neste dia (o treino não conta em dia de descanso sem treino). */
  pesos: { treino: number; agua: number; alimentacao: number }
  resumo: ResumoDia
}

export interface RegistrosPeriodo {
  sessoes: Pick<Sessao, 'data' | 'status'>[]
  agua: Pick<RegistroAgua, 'data' | 'ml'>[]
  refeicoes: Pick<Refeicao, 'data' | 'proteinaG' | 'dentroDoPlano'>[]
  pesos: Pick<RegistroPeso, 'data'>[]
  medidas: Pick<RegistroMedidas, 'data'>[]
  justificados: DiaJustificado[]
}

function agrupar<T extends { data: DataChave }>(lista: T[]): Map<DataChave, T[]> {
  const mapa = new Map<DataChave, T[]>()
  for (const item of lista) {
    const atual = mapa.get(item.data)
    if (atual) atual.push(item)
    else mapa.set(item.data, [item])
  }
  return mapa
}

/** Monta o resumo de cada dia de `inicio` a `fim` (inclusive). */
export function montarResumos(
  inicio: DataChave,
  fim: DataChave,
  reg: RegistrosPeriodo,
  modelos: TreinoModelo[],
  config: Configuracoes,
  metas: Record<TipoDia, MetasTipoDia>,
): ResumoDia[] {
  const sessoes = agrupar(reg.sessoes)
  const agua = agrupar(reg.agua)
  const refeicoes = agrupar(reg.refeicoes)
  const pesos = new Set(reg.pesos.map((p) => p.data))
  const medidas = new Set(reg.medidas.map((m) => m.data))
  const justificados = new Map(reg.justificados.map((j) => [j.data, j.motivo]))
  const dias: ResumoDia[] = []
  for (let d = inicio; d <= fim; d = somarDias(d, 1)) {
    const tipo = diaPlanejado(d, modelos, config).tipo
    const meta = metas[tipo]
    const ses = sessoes.get(d) ?? []
    const ag = agua.get(d) ?? []
    const ref = refeicoes.get(d) ?? []
    dias.push({
      data: d,
      tipo,
      treinoConcluido: ses.some((s) => s.status === 'concluida'),
      aguaMl: totalAgua(ag),
      proteinaG: totalProteina(ref),
      alimentacaoOk: alimentacaoOk(ref, meta, config),
      qtdRefeicoes: ref.length,
      temRegistro: ses.length > 0 || ag.length > 0 || ref.length > 0 || pesos.has(d) || medidas.has(d),
      justificado: justificados.get(d),
      meta,
    })
  }
  return dias
}

/**
 * Pontuação e cor do dia.
 * - Dia de treino: treino 60, água 20, alimentação 20 (pesos editáveis). Verde a partir de 90, amarelo a partir de 30.
 * - Dia de descanso: o treino sai da conta e água e alimentação valem 100. Cumprido = azul (ou verde);
 *   sem nada registrado ou incompleto = cinza. Descanso nunca fica vermelho.
 * - Treinou no descanso: conta como dia de treino.
 * - Hoje ainda não fica vermelho: fica "pendente" até o dia acabar.
 */
export function statusDoDia(
  r: ResumoDia,
  hoje: DataChave,
  config: Pick<Configuracoes, 'pesosPontuacao' | 'limitesCor' | 'azulNoDescanso'>,
  inicioPlano?: DataChave,
): StatusDia {
  const partes = {
    treino: r.treinoConcluido ? 1 : 0,
    agua: r.meta.aguaMl > 0 ? Math.min(1, r.aguaMl / r.meta.aguaMl) : 1,
    alimentacao: r.alimentacaoOk ? 1 : 0,
  }
  const descanso = r.tipo === 'descanso' && !r.treinoConcluido
  const pesos = descanso ? { ...config.pesosPontuacao, treino: 0 } : { ...config.pesosPontuacao }
  const total = pesos.treino + pesos.agua + pesos.alimentacao
  const pontos =
    total > 0
      ? Math.round(((partes.treino * pesos.treino + partes.agua * pesos.agua + partes.alimentacao * pesos.alimentacao) / total) * 100)
      : 0
  const base = { data: r.data, pontos, partes, pesos, resumo: r }

  if (r.data > hoje) return { ...base, cor: 'futuro' }
  if (inicioPlano && r.data < inicioPlano && !r.temRegistro) return { ...base, cor: 'futuro' }
  if (r.justificado !== undefined) return { ...base, cor: 'justificado' }

  const { verde, amarelo } = config.limitesCor
  if (descanso) {
    if (pontos >= verde) return { ...base, cor: config.azulNoDescanso ? 'azul' : 'verde' }
    return { ...base, cor: 'cinza' }
  }
  if (pontos >= verde) return { ...base, cor: 'verde' }
  if (pontos >= amarelo) return { ...base, cor: 'amarelo' }
  if (r.data === hoje) return { ...base, cor: 'pendente' }
  return { ...base, cor: 'vermelho' }
}

/** Cores que somam na sequência. Cinza (descanso), justificado e hoje pendente não somam nem quebram. */
const SOMA: CorDia[] = ['verde', 'amarelo', 'azul']
const NEUTRO: CorDia[] = ['cinza', 'justificado', 'pendente', 'futuro']

/** Sequência atual, contando de hoje para trás. `dias` em ordem crescente, terminando em hoje. */
export function sequenciaAtual(dias: Pick<StatusDia, 'cor'>[]): number {
  let n = 0
  for (let i = dias.length - 1; i >= 0; i--) {
    const cor = dias[i].cor
    if (SOMA.includes(cor)) n++
    else if (!NEUTRO.includes(cor)) break
  }
  return n
}

/** Maior sequência do período. */
export function melhorSequencia(dias: Pick<StatusDia, 'cor'>[]): number {
  let melhor = 0
  let atual = 0
  for (const { cor } of dias) {
    if (SOMA.includes(cor)) melhor = Math.max(melhor, ++atual)
    else if (!NEUTRO.includes(cor)) atual = 0
  }
  return melhor
}

/** Treinos concluídos e planejados no mês da data (planejados só até hoje). */
export function treinosNoMes(dias: StatusDia[], chave: DataChave, hoje: DataChave) {
  const mes = chave.slice(0, 7)
  const doMes = dias.filter((d) => d.data.startsWith(mes))
  return {
    feitos: doMes.filter((d) => d.resumo.treinoConcluido).length,
    planejados: doMes.filter((d) => d.resumo.tipo !== 'descanso' && d.data <= hoje && d.resumo.justificado === undefined).length,
  }
}

/** Segunda-feira da semana da data. */
export function inicioDaSemana(chave: DataChave): DataChave {
  const dia = dataDaChave(chave).getDay() // 0 = domingo
  return somarDias(chave, dia === 0 ? -6 : 1 - dia)
}

/** Grade do mês para o calendário: semanas de segunda a domingo; null fora do mês. */
export function gradeDoMes(ano: number, mes: number): (DataChave | null)[][] {
  const primeiro = `${ano}-${String(mes).padStart(2, '0')}-01`
  const semanas: (DataChave | null)[][] = []
  let d = inicioDaSemana(primeiro)
  const prefixo = primeiro.slice(0, 7)
  while (true) {
    const semana: (DataChave | null)[] = []
    for (let i = 0; i < 7; i++) {
      semana.push(d.startsWith(prefixo) ? d : null)
      d = somarDias(d, 1)
    }
    semanas.push(semana)
    if (!d.startsWith(prefixo)) break
  }
  return semanas
}
