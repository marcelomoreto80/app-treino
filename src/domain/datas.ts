import type { Configuracoes, DataChave, TipoDia, TreinoModelo } from '../db/tipos'

const dois = (n: number) => String(n).padStart(2, '0')

/** Chave 'aaaa-mm-dd' no fuso do aparelho. */
export function chaveData(d: Date): DataChave {
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`
}

/** Converte a chave de volta para uma data local ao meio-dia (evita bugs de horário de verão). */
export function dataDaChave(chave: DataChave): Date {
  const [a, m, d] = chave.split('-').map(Number)
  return new Date(a, m - 1, d, 12)
}

export function somarDias(chave: DataChave, dias: number): DataChave {
  const d = dataDaChave(chave)
  d.setDate(d.getDate() + dias)
  return chaveData(d)
}

/** dd/mm/aaaa */
export function formatarDataBR(chave: DataChave): string {
  const [a, m, d] = chave.split('-')
  return `${d}/${m}/${a}`
}

const DIAS_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

export function nomeDiaSemana(diaSemana: number): string {
  return DIAS_SEMANA[diaSemana]
}

/** "quinta, 11/12/2026" */
export function formatarDiaLongo(chave: DataChave): string {
  return `${DIAS_SEMANA[dataDaChave(chave).getDay()]}, ${formatarDataBR(chave)}`
}

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher, calendário gregoriano). */
export function domingoDePascoa(ano: number): DataChave {
  const a = ano % 19
  const b = Math.floor(ano / 100)
  const c = ano % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31)
  const dia = ((h + l - 7 * m + 114) % 31) + 1
  return `${ano}-${dois(mes)}-${dois(dia)}`
}

export interface Feriado {
  data: DataChave
  nome: string
  facultativo?: boolean
}

/** Feriados nacionais do Brasil (e, se pedido, Carnaval e Corpus Christi). */
export function feriadosDoAno(ano: number, incluirFacultativos: boolean): Feriado[] {
  const pascoa = domingoDePascoa(ano)
  const fixos: Feriado[] = [
    { data: `${ano}-01-01`, nome: 'Confraternização Universal' },
    { data: `${ano}-04-21`, nome: 'Tiradentes' },
    { data: `${ano}-05-01`, nome: 'Dia do Trabalho' },
    { data: `${ano}-09-07`, nome: 'Independência' },
    { data: `${ano}-10-12`, nome: 'Nossa Senhora Aparecida' },
    { data: `${ano}-11-02`, nome: 'Finados' },
    { data: `${ano}-11-15`, nome: 'Proclamação da República' },
    { data: `${ano}-11-20`, nome: 'Consciência Negra' },
    { data: `${ano}-12-25`, nome: 'Natal' },
    { data: somarDias(pascoa, -2), nome: 'Sexta-feira Santa' },
  ]
  const facultativos: Feriado[] = incluirFacultativos
    ? [
        { data: somarDias(pascoa, -48), nome: 'Carnaval', facultativo: true },
        { data: somarDias(pascoa, -47), nome: 'Carnaval', facultativo: true },
        { data: somarDias(pascoa, 60), nome: 'Corpus Christi', facultativo: true },
      ]
    : []
  return [...fixos, ...facultativos].sort((x, y) => x.data.localeCompare(y.data))
}

type ConfigFeriados = Pick<
  Configuracoes,
  'feriadosNacionais' | 'feriadosFacultativos' | 'feriadosExtras'
>

export function feriadoDoDia(chave: DataChave, config: ConfigFeriados): Feriado | undefined {
  const extra = config.feriadosExtras.find((f) => f.data === chave)
  if (extra) return extra
  if (!config.feriadosNacionais) return undefined
  const ano = Number(chave.slice(0, 4))
  return feriadosDoAno(ano, config.feriadosFacultativos).find((f) => f.data === chave)
}

export interface DiaPlanejado {
  tipo: TipoDia
  modelo?: TreinoModelo
  feriado?: Feriado
}

/**
 * O que estava planejado para o dia: o treino do dia da semana, ou descanso
 * quando não há treino nesse dia ou quando é feriado.
 */
export function diaPlanejado(
  chave: DataChave,
  modelos: TreinoModelo[],
  config: ConfigFeriados,
): DiaPlanejado {
  const feriado = feriadoDoDia(chave, config)
  if (feriado) return { tipo: 'descanso', feriado }
  const diaSemana = dataDaChave(chave).getDay()
  const modelo = modelos.find((m) => m.diaSemana === diaSemana)
  if (!modelo) return { tipo: 'descanso' }
  return { tipo: modelo.tipo, modelo }
}

/** Semana do ciclo de 8 semanas (1 a 8; depois disso continua contando). */
export function semanaDoCiclo(inicio: DataChave, hoje: DataChave): number {
  const dias = Math.round((dataDaChave(hoje).getTime() - dataDaChave(inicio).getTime()) / 86_400_000)
  return Math.max(1, Math.floor(dias / 7) + 1)
}

/** Início do ciclo atual de 8 semanas. */
export function inicioDoCiclo(perfil: { inicioPlano: DataChave; inicioCiclo?: DataChave }): DataChave {
  return perfil.inicioCiclo ?? perfil.inicioPlano
}
