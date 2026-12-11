import type { Bioimpedancia, DataChave, RegistroMedidas, RegistroPeso } from '../db/tipos'
import { somarDias } from './datas'
import type { StatusDia } from './statusDia'

export interface PontoPeso {
  data: DataChave
  kg: number
  /** Média dos pesos dos últimos 7 dias (o dia e os 6 anteriores). */
  media: number
}

const umaCasa = (n: number) => Math.round(n * 10) / 10

/** Um peso por dia: o último registrado naquele dia. Ordenado por data. */
export function pesoPorDia(pesos: Pick<RegistroPeso, 'data' | 'em' | 'kg'>[]): { data: DataChave; kg: number }[] {
  const mapa = new Map<DataChave, { em: number; kg: number }>()
  for (const p of pesos) {
    const atual = mapa.get(p.data)
    if (!atual || p.em >= atual.em) mapa.set(p.data, { em: p.em, kg: p.kg })
  }
  return [...mapa.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([data, v]) => ({ data, kg: v.kg }))
}

/**
 * Média móvel de 7 dias do peso. Para cada dia com pesagem, faz a média das pesagens
 * dos 7 dias corridos que terminam nele. Dias sem pesagem não entram como zero.
 */
export function mediaMovel7(pesos: Pick<RegistroPeso, 'data' | 'em' | 'kg'>[]): PontoPeso[] {
  const dias = pesoPorDia(pesos)
  return dias.map((d, i) => {
    const desde = somarDias(d.data, -6)
    const janela = []
    for (let j = i; j >= 0 && dias[j].data >= desde; j--) janela.push(dias[j].kg)
    return { data: d.data, kg: d.kg, media: umaCasa(janela.reduce((s, x) => s + x, 0) / janela.length) }
  })
}

/** Variação da média móvel entre o último ponto e o ponto de `dias` dias antes (ou o mais próximo antes dele). */
export function variacaoMedia(serie: PontoPeso[], dias: number): number | undefined {
  if (serie.length < 2) return undefined
  const ultimo = serie[serie.length - 1]
  const alvo = somarDias(ultimo.data, -dias)
  const anteriores = serie.filter((p) => p.data <= alvo)
  const base = anteriores.length > 0 ? anteriores[anteriores.length - 1] : undefined
  return base ? umaCasa(ultimo.media - base.media) : undefined
}

export const CAMPOS_MEDIDAS = [
  ['cinturaCm', 'Cintura'],
  ['abdomenCm', 'Abdômen'],
  ['quadrilCm', 'Quadril'],
  ['peitoCm', 'Peito'],
  ['bracoCm', 'Braço'],
  ['coxaCm', 'Coxa'],
] as const

export type CampoMedida = (typeof CAMPOS_MEDIDAS)[number][0]

export interface ResumoMedida {
  campo: CampoMedida
  nome: string
  atual: number
  dataAtual: DataChave
  primeira: number
  /** atual − primeira; undefined se só houver uma medição. */
  variacao?: number
}

/** Valor mais recente de cada medida e quanto mudou desde a primeira vez. */
export function resumoMedidas(medidas: RegistroMedidas[]): ResumoMedida[] {
  const ordenadas = [...medidas].sort((a, b) => a.em - b.em)
  const saida: ResumoMedida[] = []
  for (const [campo, nome] of CAMPOS_MEDIDAS) {
    const comValor = ordenadas.filter((m) => m[campo] !== undefined)
    if (comValor.length === 0) continue
    const primeira = comValor[0][campo] as number
    const ultima = comValor[comValor.length - 1]
    const atual = ultima[campo] as number
    saida.push({
      campo, nome, atual, primeira, dataAtual: ultima.data,
      variacao: comValor.length > 1 ? umaCasa(atual - primeira) : undefined,
    })
  }
  return saida
}

export const CAMPOS_BIO = [
  ['gorduraPct', 'Gordura', '%'],
  ['massaMuscularKg', 'Massa muscular', 'kg'],
  ['massaMagraKg', 'Massa magra', 'kg'],
  ['aguaPct', 'Água corporal', '%'],
  ['gorduraVisceral', 'Gordura visceral', ''],
] as const

export type CampoBio = (typeof CAMPOS_BIO)[number][0]

/** Faixas aceitas em cada campo da bioimpedância. */
export const LIMITES_BIO: Record<CampoBio, [number, number]> = {
  gorduraPct: [3, 70],
  massaMuscularKg: [10, 120],
  massaMagraKg: [20, 150],
  aguaPct: [20, 80],
  gorduraVisceral: [1, 60],
}

export function validarBio(bio: Partial<Record<CampoBio, number>>): string | undefined {
  const preenchidos = CAMPOS_BIO.filter(([c]) => bio[c] !== undefined)
  if (preenchidos.length === 0) return 'Preencha ao menos um campo da bioimpedância.'
  for (const [c, nome, unidade] of preenchidos) {
    const [min, max] = LIMITES_BIO[c]
    const v = bio[c] as number
    if (!(v >= min && v <= max)) return `Confira ${nome.toLowerCase()} (${min} a ${max}${unidade ? ` ${unidade}` : ''}).`
  }
  return undefined
}

/** Diferença entre a última e a primeira bioimpedância, campo a campo. */
export function variacaoBio(registros: Bioimpedancia[]): Partial<Record<CampoBio, number>> {
  const ord = [...registros].sort((a, b) => a.em - b.em)
  const saida: Partial<Record<CampoBio, number>> = {}
  for (const [c] of CAMPOS_BIO) {
    const com = ord.filter((r) => r[c] !== undefined)
    if (com.length > 1) saida[c] = umaCasa((com[com.length - 1][c] as number) - (com[0][c] as number))
  }
  return saida
}

export interface ResumoSemanal {
  inicio: DataChave
  fim: DataChave
  treinos: { feitos: number; planejados: number }
  diasVerdes: number
  diasComDados: number
  aguaMediaMl: number
  diasProteinaOk: number
  /** Média do peso na semana e variação contra a semana anterior. */
  pesoMedio?: number
  variacaoPeso?: number
  /** Variação da cintura: última medida da semana contra a última antes dela. */
  variacaoCintura?: number
}

/**
 * Resumo de uma semana (segunda a domingo), contando só os dias até hoje.
 * `dias` precisa cobrir a semana; `pesos` e `medidas` podem ter qualquer período.
 */
export function resumoSemanal(
  inicio: DataChave,
  dias: StatusDia[],
  pesos: Pick<RegistroPeso, 'data' | 'em' | 'kg'>[],
  medidas: RegistroMedidas[],
  hoje: DataChave,
): ResumoSemanal {
  const fim = somarDias(inicio, 6)
  const daSemana = dias.filter((d) => d.data >= inicio && d.data <= fim && d.data <= hoje)
  const comDados = daSemana.filter((d) => d.resumo.temRegistro)
  const media = (lista: number[]) => (lista.length ? lista.reduce((s, x) => s + x, 0) / lista.length : undefined)

  const porDia = pesoPorDia(pesos)
  const pesoSemana = media(porDia.filter((p) => p.data >= inicio && p.data <= fim).map((p) => p.kg))
  const antes = somarDias(inicio, -7)
  const pesoAnterior = media(porDia.filter((p) => p.data >= antes && p.data < inicio).map((p) => p.kg))

  const cinturas = [...medidas].filter((m) => m.cinturaCm !== undefined).sort((a, b) => a.em - b.em)
  const ultimaNaSemana = cinturas.filter((m) => m.data >= inicio && m.data <= fim).at(-1)
  const ultimaAntes = cinturas.filter((m) => m.data < inicio).at(-1)

  return {
    inicio,
    fim,
    treinos: {
      feitos: daSemana.filter((d) => d.resumo.treinoConcluido).length,
      planejados: daSemana.filter((d) => d.resumo.tipo !== 'descanso' && d.resumo.justificado === undefined).length,
    },
    diasVerdes: daSemana.filter((d) => d.cor === 'verde' || d.cor === 'azul').length,
    diasComDados: comDados.length,
    aguaMediaMl: Math.round(media(comDados.map((d) => d.resumo.aguaMl)) ?? 0),
    diasProteinaOk: daSemana.filter((d) => d.resumo.proteinaG >= d.resumo.meta.proteinaG && d.resumo.proteinaG > 0).length,
    pesoMedio: pesoSemana !== undefined ? umaCasa(pesoSemana) : undefined,
    variacaoPeso: pesoSemana !== undefined && pesoAnterior !== undefined ? umaCasa(pesoSemana - pesoAnterior) : undefined,
    variacaoCintura:
      ultimaNaSemana && ultimaAntes ? umaCasa((ultimaNaSemana.cinturaCm as number) - (ultimaAntes.cinturaCm as number)) : undefined,
  }
}
