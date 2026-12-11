import type { DataChave, EtapaEsteira, EtapaFeita } from '../db/tipos'
import { dataDaChave, somarDias } from './datas'
import { inicioDaSemana, melhorSequencia, type CorDia, type StatusDia } from './statusDia'

// ---------- Sequência de semanas completas ----------

export type SituacaoSemana = 'completa' | 'incompleta' | 'neutra'

/**
 * Semana (segunda a domingo) completa: nenhum dia vermelho e todos os treinos planejados
 * feitos. Dias justificados não contam. Semana sem treino a cobrar (férias justificadas,
 * antes do início do plano) é neutra: não soma nem quebra.
 */
export function situacaoDaSemana(dias: Pick<StatusDia, 'cor' | 'resumo'>[]): SituacaoSemana {
  const validos = dias.filter((d) => d.cor !== 'futuro' && d.cor !== 'justificado')
  if (validos.some((d) => d.cor === 'vermelho')) return 'incompleta'
  const treinos = validos.filter((d) => d.resumo.tipo !== 'descanso')
  if (treinos.length === 0) return 'neutra'
  return treinos.every((d) => d.resumo.treinoConcluido) ? 'completa' : 'incompleta'
}

/** Agrupa os dias em semanas que já terminaram (o domingo é antes de hoje). */
export function semanasEncerradas(dias: StatusDia[], hoje: DataChave): StatusDia[][] {
  const grupos = new Map<DataChave, StatusDia[]>()
  for (const d of dias) {
    const seg = inicioDaSemana(d.data)
    if (somarDias(seg, 6) >= hoje) continue
    const g = grupos.get(seg)
    if (g) g.push(d)
    else grupos.set(seg, [d])
  }
  return [...grupos.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, g]) => g)
}

/** Semanas completas seguidas (atual, contando a última semana encerrada para trás) e a melhor. */
export function sequenciaDeSemanas(dias: StatusDia[], hoje: DataChave): { atual: number; melhor: number } {
  const situacoes = semanasEncerradas(dias, hoje).map(situacaoDaSemana)
  let atual = 0
  for (let i = situacoes.length - 1; i >= 0; i--) {
    if (situacoes[i] === 'completa') atual++
    else if (situacoes[i] === 'incompleta') break
  }
  let melhor = 0
  let corrida = 0
  for (const s of situacoes) {
    if (s === 'completa') melhor = Math.max(melhor, ++corrida)
    else if (s === 'incompleta') corrida = 0
  }
  return { atual, melhor }
}

// ---------- Apoio ----------

/** Maior trote sem parar num treino: soma etapas de trote seguidas no plano. */
export function maiorTroteContinuo(feitas: Pick<EtapaFeita, 'ordem' | 'segundos'>[], plano: EtapaEsteira[]): number {
  const porOrdem = new Map(feitas.map((e) => [e.ordem, e.segundos]))
  let maior = 0
  let atual = 0
  plano.forEach((etapa, ordem) => {
    const feito = porOrdem.get(ordem) ?? 0
    if (etapa.intensidade === 'trote' && feito > 0) {
      atual += feito
      maior = Math.max(maior, atual)
      // etapa de trote interrompida no meio não emenda com a próxima
      if (feito < etapa.segundos) atual = 0
    } else atual = 0
  })
  return maior
}

/** Maior número de dias seguidos em que a condição valeu (dias de hoje para trás que ainda não bateram não quebram). */
function maiorCorrida(dias: StatusDia[], hoje: DataChave, ok: (d: StatusDia) => boolean): number {
  let melhor = 0
  let atual = 0
  for (const d of dias) {
    if (d.data > hoje || d.cor === 'futuro') continue
    if (ok(d)) melhor = Math.max(melhor, ++atual)
    else if (d.data < hoje) atual = 0
  }
  return melhor
}

const OK_SEMANA_VERDE: CorDia[] = ['verde', 'azul']

// ---------- Conquistas ----------

export interface ContextoConquistas {
  hoje: DataChave
  /** Status de cada dia, do início do plano até hoje, em ordem. */
  dias: StatusDia[]
  inicioPlano: DataChave
  treinosConcluidos: number
  /** Maior trote sem parar, em segundos, somando todos os treinos de esteira. */
  maiorTroteSeg: number
  /** Exercícios em que a carga máxima já passou a da primeira vez. */
  exerciciosComCargaNova: number
  cinturaInicialCm?: number
  cinturaAtualCm?: number
  pesoInicialKg?: number
  /** Última média de 7 dias do peso. */
  pesoMediaAtualKg?: number
}

export interface DefinicaoConquista {
  id: string
  emoji: string
  nome: string
  descricao: string
  alvo: number
  /** Unidade do progresso, para a barra ("treinos", "dias", "min"). */
  unidade: string
  progresso: (c: ContextoConquistas) => number
}

export interface ProgressoConquista {
  def: DefinicaoConquista
  atual: number
  feita: boolean
}

const contar = (alvo: number, emoji: string, nome: string): DefinicaoConquista => ({
  id: `treinos-${alvo}`,
  emoji,
  nome,
  descricao: `${alvo} ${alvo === 1 ? 'treino concluído' : 'treinos concluídos'}.`,
  alvo,
  unidade: 'treinos',
  progresso: (c) => c.treinosConcluidos,
})

export const CONQUISTAS: DefinicaoConquista[] = [
  contar(1, '🎯', 'Primeiro treino'),
  contar(10, '💪', '10 treinos'),
  contar(25, '🏋️', '25 treinos'),
  contar(50, '🦾', '50 treinos'),
  {
    id: 'sequencia-7',
    emoji: '🔥',
    nome: 'Uma semana sem falhar',
    descricao: '7 dias seguidos na sequência.',
    alvo: 7,
    unidade: 'dias',
    progresso: (c) => melhorSequencia(c.dias.filter((d) => d.data <= c.hoje)),
  },
  {
    id: 'sequencia-30',
    emoji: '☄️',
    nome: 'Um mês sem falhar',
    descricao: '30 dias seguidos na sequência.',
    alvo: 30,
    unidade: 'dias',
    progresso: (c) => melhorSequencia(c.dias.filter((d) => d.data <= c.hoje)),
  },
  {
    id: 'semana-verde',
    emoji: '🟢',
    nome: 'Semana 100%',
    descricao: 'Uma semana inteira, de segunda a domingo, com todos os dias completos.',
    alvo: 7,
    unidade: 'dias',
    progresso: (c) =>
      Math.max(0, ...semanasEncerradas(c.dias, c.hoje).map((s) => (s.length === 7 ? s.filter((d) => OK_SEMANA_VERDE.includes(d.cor)).length : 0))),
  },
  {
    id: 'semanas-4',
    emoji: '📆',
    nome: 'Um mês de semanas completas',
    descricao: '4 semanas seguidas com todos os treinos feitos.',
    alvo: 4,
    unidade: 'semanas',
    progresso: (c) => sequenciaDeSemanas(c.dias, c.hoje).melhor,
  },
  {
    id: 'agua-7',
    emoji: '💧',
    nome: 'Bem hidratado',
    descricao: '7 dias seguidos batendo a meta de água.',
    alvo: 7,
    unidade: 'dias',
    progresso: (c) => maiorCorrida(c.dias, c.hoje, (d) => d.resumo.aguaMl >= d.resumo.meta.aguaMl),
  },
  {
    id: 'proteina-7',
    emoji: '🥩',
    nome: 'Proteína em dia',
    descricao: '7 dias seguidos batendo a meta de proteína.',
    alvo: 7,
    unidade: 'dias',
    progresso: (c) => maiorCorrida(c.dias, c.hoje, (d) => d.resumo.proteinaG >= d.resumo.meta.proteinaG),
  },
  {
    id: 'trote-5',
    emoji: '🏃',
    nome: '5 minutos de trote',
    descricao: 'Trotar 5 minutos sem parar na esteira.',
    alvo: 5,
    unidade: 'min',
    progresso: (c) => Math.floor(c.maiorTroteSeg / 60),
  },
  {
    id: 'carga-nova',
    emoji: '🏆',
    nome: 'Mais forte',
    descricao: 'Subir a carga de um exercício acima da primeira vez.',
    alvo: 1,
    unidade: 'exercícios',
    progresso: (c) => c.exerciciosComCargaNova,
  },
  {
    id: 'cargas-5',
    emoji: '📈',
    nome: 'Força em tudo',
    descricao: 'Subir a carga em 5 exercícios diferentes.',
    alvo: 5,
    unidade: 'exercícios',
    progresso: (c) => c.exerciciosComCargaNova,
  },
  {
    id: 'cintura-2',
    emoji: '📏',
    nome: '−2 cm de cintura',
    descricao: 'A cintura 2 cm abaixo da medida do início.',
    alvo: 2,
    unidade: 'cm',
    progresso: (c) =>
      c.cinturaInicialCm !== undefined && c.cinturaAtualCm !== undefined
        ? Math.max(0, Math.round((c.cinturaInicialCm - c.cinturaAtualCm) * 10) / 10)
        : 0,
  },
  {
    id: 'peso-2',
    emoji: '⚖️',
    nome: '−2 kg na média',
    descricao: 'A média de 7 dias do peso 2 kg abaixo do peso do início.',
    alvo: 2,
    unidade: 'kg',
    progresso: (c) =>
      c.pesoInicialKg !== undefined && c.pesoMediaAtualKg !== undefined
        ? Math.max(0, Math.round((c.pesoInicialKg - c.pesoMediaAtualKg) * 10) / 10)
        : 0,
  },
  {
    id: 'ciclo-8',
    emoji: '🎓',
    nome: '8 semanas de plano',
    descricao: 'Chegar ao fim do primeiro ciclo de 8 semanas.',
    alvo: 8,
    unidade: 'semanas',
    progresso: (c) => {
      const dias = Math.round((dataDaChave(c.hoje).getTime() - dataDaChave(c.inicioPlano).getTime()) / 86_400_000)
      return Math.max(0, Math.min(8, Math.floor((dias + 1) / 7)))
    },
  },
]

export function avaliarConquistas(c: ContextoConquistas): ProgressoConquista[] {
  return CONQUISTAS.map((def) => {
    const atual = def.progresso(c)
    return { def, atual: Math.min(atual, def.alvo), feita: atual >= def.alvo }
  })
}

/** Conquistas feitas agora que ainda não estavam guardadas. */
export function conquistasNovas(progresso: ProgressoConquista[], obtidas: Set<string>): ProgressoConquista[] {
  return progresso.filter((p) => p.feita && !obtidas.has(p.def.id))
}

// ---------- Frase do dia ----------

export interface ContextoFrase {
  hoje: DataChave
  tipoHoje: 'musculacao' | 'esteira' | 'descanso'
  treinoFeitoHoje: boolean
  corHoje?: CorDia
  corOntem?: CorDia
  sequencia: number
  melhorSequencia: number
  semanasCompletas: number
}

const FRASES: Record<string, string[]> = {
  completo: [
    'Dia fechado: treino, água e comida em ordem.',
    'Tudo verde hoje. É assim que o corpo muda.',
    'Mais um dia completo na conta.',
    'Feito. Agora é descansar e repetir amanhã.',
  ],
  treinou: [
    'Treino feito. Falta só cuidar da água e da comida.',
    'A parte mais difícil do dia já foi.',
    'Treino na conta. Capriche na proteína hoje.',
    'Você apareceu, e isso é o que mais conta.',
  ],
  recorde: [
    '{n} dias seguidos, a sua melhor sequência até agora.',
    'Sequência recorde: {n} dias. Continue protegendo ela.',
    '{n} dias sem falhar. Nunca foi tão longe.',
  ],
  retomada: [
    'Ontem não deu. Hoje é um dia novo, e um treino já resolve.',
    'Um dia ruim não apaga as semanas boas. Bora hoje.',
    'O que importa é voltar logo. Hoje é o dia.',
  ],
  semanas: [
    '{s} semanas completas seguidas. Constância de verdade.',
    'Você fechou {s} semanas seguidas com todos os treinos.',
  ],
  descanso: [
    'Dia de descanso. Água e proteína seguem valendo.',
    'Descansar também faz parte do plano.',
    'Hoje o músculo cresce. Uma caminhada leve, se quiser.',
  ],
  vamos: [
    'Treino de hoje esperando. 30 minutos e está feito.',
    'Ninguém se arrepende de um treino feito.',
    'Uma manhã de cada vez. Hoje é mais uma.',
    'Começar é a parte mais difícil. Depois é só seguir a lista.',
  ],
}

function numeroDoDia(chave: DataChave): number {
  return Math.round(dataDaChave(chave).getTime() / 86_400_000)
}

/** Frase curta para o topo do painel, conforme o momento. Muda de um dia para o outro. */
export function fraseDoDia(c: ContextoFrase): string {
  let grupo: string
  if (c.treinoFeitoHoje && (c.corHoje === 'verde' || c.corHoje === 'azul')) grupo = 'completo'
  else if (c.treinoFeitoHoje) grupo = 'treinou'
  else if (c.corOntem === 'vermelho') grupo = 'retomada'
  else if (c.sequencia >= 3 && c.sequencia >= c.melhorSequencia) grupo = 'recorde'
  else if (c.semanasCompletas >= 2) grupo = 'semanas'
  else if (c.tipoHoje === 'descanso') grupo = c.corHoje === 'azul' ? 'completo' : 'descanso'
  else grupo = 'vamos'
  const lista = FRASES[grupo]
  return lista[numeroDoDia(c.hoje) % lista.length].replace('{n}', String(c.sequencia)).replace('{s}', String(c.semanasCompletas))
}

