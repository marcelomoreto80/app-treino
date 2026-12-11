import { describe, expect, it } from 'vitest'
import type { MetasTipoDia, Serie, Sessao, TipoDia } from '../db/tipos'
import { somarDias } from './datas'
import { CONFIG_PADRAO, metasSugeridas } from './metas'
import {
  estatisticasEsteira, historicoDoExercicio, incrementoKg, recordePessoal, sugestaoProgressao,
} from './progressao'
import { EXERCICIOS_SEED, MODELOS_SEED } from './seed'
import { montarResumos, statusDoDia } from './statusDia'
import { tendencias } from './tendencias'

const ex = (id: string) => EXERCICIOS_SEED.find((e) => e.id === id)!
const item = { series: 2, alvoMax: 12 }
const serie = (cargaKg: number, reps: number, rir?: number, ordem = 0) => ({ cargaKg, reps, rir, ordem })

describe('sugestão de progressão', () => {
  it('sugere +2,5 kg no leg press após 2 sessões com tudo no topo e RIR 3+', () => {
    const s = sugestaoProgressao(item, ex('leg-press'), [
      [serie(40, 12, 3), serie(40, 12, 4, 1)],
      [serie(40, 12, 3), serie(40, 12, 3, 1)],
    ])
    expect(s).toMatchObject({ tipo: 'carga', de: 40, para: 42.5 })
  })

  it('sugere +1 kg em exercício com halteres ou músculo pequeno', () => {
    expect(incrementoKg(ex('supino-halteres'))).toBe(1)
    expect(incrementoKg(ex('elevacao-lateral'))).toBe(1)
    expect(incrementoKg(ex('puxada-frontal'))).toBe(2.5)
    const s = sugestaoProgressao(item, ex('rosca-direta'), [
      [serie(10, 12, 3), serie(10, 12, 3, 1)],
      [serie(10, 12, 4), serie(10, 12, 3, 1)],
    ])
    expect(s).toMatchObject({ tipo: 'carga', para: 11 })
  })

  it('não sugere com só uma sessão', () => {
    expect(sugestaoProgressao(item, ex('leg-press'), [[serie(40, 12, 3), serie(40, 12, 3, 1)]])).toBeUndefined()
  })

  it('não sugere se alguma série ficou abaixo do topo da faixa', () => {
    expect(
      sugestaoProgressao(item, ex('leg-press'), [
        [serie(40, 12, 3), serie(40, 11, 3, 1)],
        [serie(40, 12, 3), serie(40, 12, 3, 1)],
      ]),
    ).toBeUndefined()
  })

  it('não sugere com RIR abaixo de 3 ou sem RIR anotado', () => {
    expect(
      sugestaoProgressao(item, ex('leg-press'), [
        [serie(40, 12, 2), serie(40, 12, 3, 1)],
        [serie(40, 12, 3), serie(40, 12, 3, 1)],
      ]),
    ).toBeUndefined()
    expect(
      sugestaoProgressao(item, ex('leg-press'), [
        [serie(40, 12), serie(40, 12, 3, 1)],
        [serie(40, 12, 3), serie(40, 12, 3, 1)],
      ]),
    ).toBeUndefined()
  })

  it('não sugere se faltou série ou se a carga mudou entre as duas vezes', () => {
    expect(sugestaoProgressao(item, ex('leg-press'), [[serie(40, 12, 3)], [serie(40, 12, 3), serie(40, 12, 3, 1)]])).toBeUndefined()
    expect(
      sugestaoProgressao(item, ex('leg-press'), [
        [serie(40, 12, 3), serie(40, 12, 3, 1)],
        [serie(37.5, 12, 3), serie(37.5, 12, 3, 1)],
      ]),
    ).toBeUndefined()
  })

  it('prancha sobe 5 s; exercício sem carga sobe 2 reps', () => {
    expect(
      sugestaoProgressao({ series: 2, alvoMax: 30 }, ex('prancha'), [
        [serie(0, 30, 3), serie(0, 30, 3, 1)],
        [serie(0, 30, 3), serie(0, 30, 3, 1)],
      ]),
    ).toMatchObject({ tipo: 'tempo', para: 35 })
    expect(
      sugestaoProgressao(item, ex('abdominal-infra'), [
        [serie(0, 12, 3), serie(0, 12, 3, 1)],
        [serie(0, 12, 3), serie(0, 12, 4, 1)],
      ]),
    ).toMatchObject({ tipo: 'reps', para: 14 })
  })
})

describe('histórico e recordes pessoais', () => {
  const sessoes = new Map<number, Pick<Sessao, 'id' | 'data' | 'em' | 'status'>>([
    [1, { id: 1, data: '2026-12-01', em: 1, status: 'concluida' }],
    [2, { id: 2, data: '2026-12-08', em: 2, status: 'concluida' }],
    [3, { id: 3, data: '2026-12-10', em: 3, status: 'abandonada' }],
  ])
  const s = (sessaoId: number, ordem: number, cargaKg: number, reps: number): Serie => ({
    sessaoId, ordem, cargaKg, reps, exercicioId: 'leg-press', em: sessaoId * 10 + ordem,
  })
  const series = [s(1, 0, 30, 12), s(1, 1, 30, 10), s(2, 0, 35, 12), s(2, 1, 35, 12), s(3, 0, 80, 12)]

  it('agrupa por treino concluído, do mais recente ao mais antigo', () => {
    const h = historicoDoExercicio(series, sessoes)
    expect(h.map((x) => x.sessaoId)).toEqual([2, 1])
    expect(h[0]).toMatchObject({ cargaMax: 35, repsMax: 12, volume: 840 })
  })

  it('melhores marcas ignoram treinos descartados', () => {
    const r = recordePessoal('leg-press', historicoDoExercicio(series, sessoes))
    expect(r).toMatchObject({
      vezes: 2,
      ultimaData: '2026-12-08',
      cargaMax: { valor: 35, reps: 12, data: '2026-12-08' },
      volumeMax: { valor: 840, data: '2026-12-08' },
      cargaInicial: 30,
    })
    expect(recordePessoal('x', [])).toBeUndefined()
  })
})

describe('esteira', () => {
  it('soma tempo, km, trote e velocidade', () => {
    const e = estatisticasEsteira(
      [
        { id: 1, data: '2026-12-08', em: 1, status: 'concluida', tipo: 'esteira', distanciaKm: 2.1 },
        { id: 2, data: '2026-12-10', em: 2, status: 'concluida', tipo: 'esteira' },
        { id: 3, data: '2026-12-09', em: 3, status: 'concluida', tipo: 'musculacao' },
      ],
      [
        { sessaoId: 1, ordem: 0, segundos: 300, velocidadeKmh: 5 },
        { sessaoId: 1, ordem: 1, segundos: 1200, velocidadeKmh: 6 },
        { sessaoId: 2, ordem: 0, segundos: 300 },
        { sessaoId: 2, ordem: 1, segundos: 60, velocidadeKmh: 8 },
        { sessaoId: 2, ordem: 2, segundos: 120, velocidadeKmh: 5.5 },
      ],
      (sessaoId, ordem) => sessaoId === 2 && ordem === 1,
    )
    expect(e).toMatchObject({ treinos: 2, minutos: 33, km: 2.1, minutosTrote: 1, velocidadeMaxKmh: 8 })
    expect(e.porTreino[0]).toEqual({ data: '2026-12-08', minutos: 25, km: 2.1, velocidadeMedia: 5.8 })
  })
})

describe('tendências', () => {
  const metas = Object.fromEntries(metasSugeridas(82).map((m) => [m.tipo, m])) as Record<TipoDia, MetasTipoDia>
  const HOJE = '2027-01-25' // segunda

  function cenario(dias: number, regra: (d: string, i: number) => { treino: boolean; agua: number; proteina: number }) {
    const inicio = somarDias(HOJE, -dias)
    const sessoes: { data: string; status: 'concluida' }[] = []
    const agua: { data: string; ml: number }[] = []
    const refeicoes: { data: string; proteinaG: number }[] = []
    for (let i = 0; i < dias; i++) {
      const d = somarDias(inicio, i)
      const r = regra(d, i)
      if (r.treino) sessoes.push({ data: d, status: 'concluida' })
      agua.push({ data: d, ml: r.agua })
      refeicoes.push({ data: d, proteinaG: r.proteina })
    }
    return montarResumos(inicio, HOJE, { sessoes, agua, refeicoes, pesos: [], medidas: [], justificados: [] }, MODELOS_SEED, CONFIG_PADRAO, metas).map(
      (r) => statusDoDia(r, HOJE, CONFIG_PADRAO),
    )
  }

  it('não mostra nada com menos de 14 dias de dados', () => {
    const r = tendencias(cenario(10, () => ({ treino: true, agua: 3000, proteina: 120 })), [], HOJE)
    expect(r).toEqual({ diasComDados: 10, minimoDias: 14, itens: [] })
  })

  it('compara água e proteína entre dias com e sem treino', () => {
    const dias = cenario(28, (_, i) => (i % 2 === 0 ? { treino: true, agua: 3200, proteina: 130 } : { treino: false, agua: 2400, proteina: 100 }))
    const r = tendencias(dias, [], HOJE)
    expect(r.itens.find((t) => t.id === 'agua-treino')?.texto).toBe(
      'Nos dias em que você treina, bebe em média 3,2 L de água; nos outros dias, 2,4 L.',
    )
    expect(r.itens.find((t) => t.id === 'proteina-treino')?.texto).toMatch(/130 g de proteína; nos outros, 100 g/)
  })

  it('aponta o dia da semana em que o treino mais fica para trás', () => {
    // 4 semanas; nas quintas (esteira) nunca treinou, nos outros dias sempre
    const dias = cenario(28, (d) => {
      const dow = new Date(`${d}T12:00`).getDay()
      return { treino: dow >= 1 && dow <= 5 && dow !== 4, agua: 2800, proteina: 120 }
    })
    const r = tendencias(dias, [], HOJE)
    expect(r.itens.find((t) => t.id === 'dia-semana')?.texto).toBe(
      'Quinta é o dia em que o treino mais fica para trás: 0 de 4 feitos. Nos outros dias, 100%.',
    )
  })

  it('não inventa diferença quando os grupos são parecidos', () => {
    const dias = cenario(28, (_, i) => ({ treino: i % 2 === 0, agua: 2800, proteina: 120 }))
    expect(tendencias(dias, [], HOJE).itens.filter((t) => t.id === 'agua-treino' || t.id === 'proteina-treino')).toEqual([])
  })

  it('compara a variação do peso em semanas com mais e menos treinos', () => {
    // 8 semanas: alternando 5 treinos (peso cai 0,5) e 2 treinos (peso sobe 0,1)
    let kg = 85
    const pesos: { data: string; em: number; kg: number }[] = []
    const inicio = somarDias(HOJE, -56)
    const dias = cenario(56, (_, i) => {
      const semana = Math.floor(i / 7)
      const dow = i % 7 // 0 = segunda
      return { treino: semana % 2 === 0 ? dow < 5 : dow < 2, agua: 2800, proteina: 120 }
    })
    for (let w = 0; w < 8; w++) {
      kg += w === 0 ? 0 : w % 2 === 0 ? -0.5 : 0.1
      pesos.push({ data: somarDias(inicio, w * 7 + 1), em: w, kg })
    }
    const t = tendencias(dias, pesos, HOJE).itens.find((x) => x.id === 'semanas-peso')
    expect(t?.texto).toBe('Nas semanas com 4 ou mais treinos, a média do seu peso mudou -0,5 kg por semana; nas semanas com menos, +0,1 kg.')
  })
})
