import type { RegistroPeso } from '../db/tipos'
import { dataDaChave, somarDias } from './datas'
import { pesoPorDia } from './evolucao'
import { formatarLitros, formatarNumero } from './numeros'
import { inicioDaSemana, type StatusDia } from './statusDia'

export interface Tendencia {
  id: 'agua-treino' | 'proteina-treino' | 'dia-semana' | 'semanas-peso'
  texto: string
  /** Quantos dias ou semanas sustentam a tendência. */
  base: string
}

export interface ResultadoTendencias {
  diasComDados: number
  minimoDias: number
  itens: Tendencia[]
}

export const MINIMO_DIAS = 14
const MINIMO_POR_GRUPO = 5
const NOMES_DIA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

const media = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length

/**
 * Tendências entre treino, água, comida e peso, só quando há dados suficientes.
 * São comparações nos registros dele, nunca causa e efeito.
 * `dias` vai até hoje; o dia de hoje fica de fora (ainda não acabou).
 */
export function tendencias(dias: StatusDia[], pesos: Pick<RegistroPeso, 'data' | 'em' | 'kg'>[], hoje: string): ResultadoTendencias {
  const passados = dias.filter((d) => d.data < hoje && d.resumo.temRegistro)
  const resultado: ResultadoTendencias = { diasComDados: passados.length, minimoDias: MINIMO_DIAS, itens: [] }
  if (passados.length < MINIMO_DIAS) return resultado

  const treinou = passados.filter((d) => d.resumo.treinoConcluido)
  const naoTreinou = passados.filter((d) => !d.resumo.treinoConcluido)

  if (treinou.length >= MINIMO_POR_GRUPO && naoTreinou.length >= MINIMO_POR_GRUPO) {
    const aT = media(treinou.map((d) => d.resumo.aguaMl))
    const aN = media(naoTreinou.map((d) => d.resumo.aguaMl))
    if (Math.abs(aT - aN) >= 300) {
      resultado.itens.push({
        id: 'agua-treino',
        texto: `Nos dias em que você treina, bebe em média ${formatarLitros(aT)} L de água; nos outros dias, ${formatarLitros(aN)} L.`,
        base: `${treinou.length} dias com treino e ${naoTreinou.length} sem`,
      })
    }
    const pT = media(treinou.map((d) => d.resumo.proteinaG))
    const pN = media(naoTreinou.map((d) => d.resumo.proteinaG))
    if (Math.abs(pT - pN) >= 10) {
      resultado.itens.push({
        id: 'proteina-treino',
        texto: `Nos dias de treino você come em média ${formatarNumero(Math.round(pT))} g de proteína; nos outros, ${formatarNumero(Math.round(pN))} g.`,
        base: `${treinou.length} dias com treino e ${naoTreinou.length} sem`,
      })
    }
  }

  // Dia da semana em que o treino planejado mais fica para trás
  const planejados = dias.filter((d) => d.data < hoje && d.resumo.tipo !== 'descanso' && d.resumo.justificado === undefined)
  const porDia = new Map<number, { feitos: number; total: number }>()
  for (const d of planejados) {
    const dia = dataDaChave(d.data).getDay()
    const atual = porDia.get(dia) ?? { feitos: 0, total: 0 }
    atual.total++
    if (d.resumo.treinoConcluido) atual.feitos++
    porDia.set(dia, atual)
  }
  const comBase = [...porDia.entries()].filter(([, v]) => v.total >= 3)
  if (comBase.length >= 3) {
    const taxa = (v: { feitos: number; total: number }) => v.feitos / v.total
    const [pior, vp] = comBase.reduce((a, b) => (taxa(b[1]) < taxa(a[1]) ? b : a))
    const outros = comBase.filter(([d]) => d !== pior)
    const mediaOutros = media(outros.map(([, v]) => taxa(v)))
    if (mediaOutros - taxa(vp) >= 0.25) {
      resultado.itens.push({
        id: 'dia-semana',
        texto: `${NOMES_DIA[pior][0].toUpperCase()}${NOMES_DIA[pior].slice(1)} é o dia em que o treino mais fica para trás: ${vp.feitos} de ${vp.total} feitos. Nos outros dias, ${Math.round(mediaOutros * 100)}%.`,
        base: `${planejados.length} treinos planejados`,
      })
    }
  }

  // Semanas com mais treinos e a média do peso
  const porDiaPeso = pesoPorDia(pesos)
  const semanaAtual = inicioDaSemana(hoje)
  const semanas = new Map<string, number>()
  for (const d of dias) {
    const s = inicioDaSemana(d.data)
    if (s >= semanaAtual) continue
    semanas.set(s, (semanas.get(s) ?? 0) + (d.resumo.treinoConcluido ? 1 : 0))
  }
  const mediaPesoSemana = (inicio: string) => {
    const fim = somarDias(inicio, 6)
    const lista = porDiaPeso.filter((p) => p.data >= inicio && p.data <= fim).map((p) => p.kg)
    return lista.length ? media(lista) : undefined
  }
  const variacoes: { treinos: number; delta: number }[] = []
  for (const [inicio, treinos] of semanas) {
    const atual = mediaPesoSemana(inicio)
    const anterior = mediaPesoSemana(somarDias(inicio, -7))
    if (atual !== undefined && anterior !== undefined) variacoes.push({ treinos, delta: atual - anterior })
  }
  const muitas = variacoes.filter((v) => v.treinos >= 4)
  const poucas = variacoes.filter((v) => v.treinos < 4)
  if (muitas.length >= 3 && poucas.length >= 3) {
    const dm = Math.round(media(muitas.map((v) => v.delta)) * 10) / 10
    const dp = Math.round(media(poucas.map((v) => v.delta)) * 10) / 10
    if (Math.abs(dm - dp) >= 0.2) {
      const fmt = (n: number) => `${n > 0 ? '+' : ''}${formatarNumero(n)} kg`
      resultado.itens.push({
        id: 'semanas-peso',
        texto: `Nas semanas com 4 ou mais treinos, a média do seu peso mudou ${fmt(dm)} por semana; nas semanas com menos, ${fmt(dp)}.`,
        base: `${variacoes.length} semanas com pesagens`,
      })
    }
  }

  return resultado
}
