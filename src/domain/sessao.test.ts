import { describe, expect, it } from 'vitest'
import type { Serie } from '../db/tipos'
import { EXERCICIOS_SEED, MODELOS_SEED } from './seed'
import {
  formatarRelogio, inicioDaEtapa, pausarEsteira, posicaoEsteira, progressoSessao, recordesDaSessao,
  restanteSessaoSeg, retomarEsteira, segundosDeTrote, segundosRestantes, seriesDaUltimaVez,
  tempoEsteiraSeg, valoresIniciais, volumeKg,
} from './sessao'

const ex = new Map(EXERCICIOS_SEED.map((e) => [e.id, e]))
const fullA = MODELOS_SEED.find((m) => m.id === 'full-a')!
const intervalado = MODELOS_SEED.find((m) => m.id === 'esteira-intervalado')!
let n = 0
const serie = (sessaoId: number, exercicioId: string, cargaKg: number, reps: number, ordem = 0, em = sessaoId * 1000 + ordem): Serie =>
  ({ id: ++n, sessaoId, exercicioId, cargaKg, reps, ordem, em })

describe('séries pré-preenchidas', () => {
  const item = fullA.itens[0] // leg press 2 × 10–12

  it('sem histórico: carga 0 e alvo máximo', () => {
    expect(valoresIniciais(item, [])).toEqual([{ cargaKg: 0, reps: 12 }, { cargaKg: 0, reps: 12 }])
  })

  it('repete a última vez, série por série', () => {
    const ultima = [serie(1, 'leg-press', 60, 11, 1), serie(1, 'leg-press', 50, 12, 0)]
    expect(valoresIniciais(item, ultima)).toEqual([{ cargaKg: 50, reps: 12 }, { cargaKg: 60, reps: 11 }])
  })

  it('com mais séries hoje, repete a última feita', () => {
    expect(valoresIniciais({ ...item, series: 3 }, [serie(1, 'leg-press', 40, 10)])).toHaveLength(3)
    expect(valoresIniciais({ ...item, series: 3 }, [serie(1, 'leg-press', 40, 10)])[2]).toEqual({ cargaKg: 40, reps: 10 })
  })

  it('pega a sessão encerrada mais recente e ignora a atual', () => {
    const hist = [serie(1, 'leg-press', 40, 10), serie(2, 'leg-press', 45, 10), serie(3, 'leg-press', 99, 1)]
    expect(seriesDaUltimaVez(hist, new Set([1, 2])).map((s) => s.cargaKg)).toEqual([45])
    expect(seriesDaUltimaVez(hist, new Set())).toEqual([])
  })
})

describe('progresso e volume', () => {
  it('soma volume', () => {
    expect(volumeKg([{ cargaKg: 50, reps: 10 }, { cargaKg: 60, reps: 8 }])).toBe(980)
  })

  it('musculação: séries feitas / planejadas, contando trocas', () => {
    const feitas = [{ exercicioId: 'leg-press' }, { exercicioId: 'leg-press' }, { exercicioId: 'supino-halteres' }]
    expect(progressoSessao(fullA, {}, feitas)).toBeCloseTo(2 / 12)
    expect(progressoSessao(fullA, { trocas: { 'supino-maquina': 'supino-halteres' } }, feitas)).toBeCloseTo(3 / 12)
    // séries a mais não passam de 100% do exercício
    const extras = Array.from({ length: 5 }, () => ({ exercicioId: 'leg-press' }))
    expect(progressoSessao(fullA, {}, extras)).toBeCloseTo(2 / 12)
  })

  it('esteira: tempo feito / planejado', () => {
    expect(progressoSessao(intervalado, { esteira: { acumuladoSeg: 900 } }, [])).toBeCloseTo(0.5)
    expect(progressoSessao(intervalado, { esteira: { acumuladoSeg: 5000 } }, [])).toBe(1)
  })
})

describe('recordes', () => {
  const antes = [serie(1, 'leg-press', 50, 12, 0), serie(1, 'leg-press', 50, 10, 1), serie(2, 'leg-press', 55, 8, 0)]

  it('primeira vez não gera recorde', () => {
    expect(recordesDaSessao([serie(9, 'supino-maquina', 30, 12)], [], ex)).toEqual([])
  })

  it('detecta carga, reps e volume', () => {
    const hoje = [serie(3, 'leg-press', 60, 10, 0), serie(3, 'leg-press', 60, 9, 1)]
    const r = recordesDaSessao(hoje, antes, ex)
    expect(r.find((x) => x.tipo === 'carga')).toMatchObject({ valor: 60, anterior: 55 })
    expect(r.find((x) => x.tipo === 'volume')).toMatchObject({ valor: 1140, anterior: 1100 })
    // 60 kg nunca foi feito antes, então não há base para recorde de reps
    expect(r.find((x) => x.tipo === 'reps')).toBeUndefined()
  })

  it('reps: mais reps com a mesma carga ou maior', () => {
    const r = recordesDaSessao([serie(3, 'leg-press', 55, 11)], antes, ex)
    expect(r).toEqual([{ exercicioId: 'leg-press', tipo: 'reps', valor: 11, cargaKg: 55, anterior: 8 }])
  })

  it('nada quando não superou', () => {
    expect(recordesDaSessao([serie(3, 'leg-press', 50, 10)], antes, ex)).toEqual([])
  })

  it('prancha: só recorde de tempo', () => {
    const r = recordesDaSessao([serie(3, 'prancha', 0, 40)], [serie(1, 'prancha', 0, 30)], ex)
    expect(r).toEqual([{ exercicioId: 'prancha', tipo: 'reps', valor: 40, cargaKg: 0, anterior: 30 }])
  })
})

describe('cronômetros', () => {
  it('descanso e sessão por horário', () => {
    expect(segundosRestantes(10_000, 0)).toBe(10)
    expect(segundosRestantes(10_000, 9_100)).toBe(1)
    expect(segundosRestantes(10_000, 20_000)).toBe(0)
    expect(restanteSessaoSeg(0, 30, 60_000)).toBe(29 * 60)
    expect(restanteSessaoSeg(0, 30, 31 * 60_000)).toBe(-60)
    expect(formatarRelogio(-60)).toBe('-1:00')
    expect(formatarRelogio(605)).toBe('10:05')
  })

  it('esteira pausa e retoma sem perder tempo', () => {
    let e = retomarEsteira(undefined, 0)
    expect(tempoEsteiraSeg(e, 30_000)).toBe(30)
    e = pausarEsteira(e, 30_000)
    expect(tempoEsteiraSeg(e, 999_000)).toBe(30)
    e = retomarEsteira(e, 100_000)
    expect(tempoEsteiraSeg(e, 110_000)).toBe(40)
  })

  it('sabe em que etapa está', () => {
    const et = intervalado.etapas
    expect(posicaoEsteira(et, 0)).toEqual({ indice: 0, restanteSeg: 300, terminou: false })
    expect(posicaoEsteira(et, 300)).toMatchObject({ indice: 1, restanteSeg: 60 })
    expect(et[posicaoEsteira(et, 365).indice].nome).toBe('Caminhada')
    expect(posicaoEsteira(et, 1800)).toMatchObject({ terminou: true, indice: et.length })
    expect(inicioDaEtapa(et, 2)).toBe(360)
  })

  it('conta o tempo de trote feito', () => {
    expect(segundosDeTrote(intervalado.etapas, 1800)).toBe(360)
    expect(segundosDeTrote(intervalado.etapas, 330)).toBe(30)
  })
})
