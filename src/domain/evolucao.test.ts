import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { MetasTipoDia, TipoDia } from '../db/tipos'
import { criarBanco, type BancoApp } from '../db/db'
import { apagarFoto, registrarBio, salvarFoto } from './acoesRegistro'
import { somarDias } from './datas'
import {
  mediaMovel7, pesoPorDia, resumoMedidas, resumoSemanal, validarBio, variacaoBio, variacaoMedia,
} from './evolucao'
import { CONFIG_PADRAO, metasSugeridas } from './metas'
import { MODELOS_SEED } from './seed'
import { montarResumos, statusDoDia } from './statusDia'

const em = (data: string, hora = 6) => {
  const [a, m, d] = data.split('-').map(Number)
  return new Date(a, m - 1, d, hora).getTime()
}
const p = (data: string, kg: number, hora = 6) => ({ data, em: em(data, hora), kg })

describe('média móvel do peso', () => {
  it('fica com a última pesagem de cada dia', () => {
    expect(pesoPorDia([p('2026-12-02', 82, 6), p('2026-12-01', 83), p('2026-12-02', 81.6, 20)])).toEqual([
      { data: '2026-12-01', kg: 83 },
      { data: '2026-12-02', kg: 81.6 },
    ])
  })

  it('faz a média dos 7 dias corridos que terminam em cada pesagem', () => {
    const serie = mediaMovel7([
      p('2026-12-01', 84),
      p('2026-12-02', 83),
      p('2026-12-04', 82),
      p('2026-12-07', 81), // janela 01..07: 84, 83, 82, 81
      p('2026-12-08', 80), // janela 02..08: 83, 82, 81, 80
    ])
    expect(serie.map((s) => s.media)).toEqual([84, 83.5, 83, 82.5, 81.5])
  })

  it('dias sem pesagem não puxam a média para baixo', () => {
    const serie = mediaMovel7([p('2026-12-01', 82), p('2026-12-15', 81)])
    expect(serie[1].media).toBe(81)
  })

  it('variação da média em 7 dias', () => {
    const pesos = Array.from({ length: 15 }, (_, i) => p(somarDias('2026-12-01', i), 84 - i * 0.2))
    const serie = mediaMovel7(pesos)
    expect(variacaoMedia(serie, 7)).toBe(-1.4)
    expect(variacaoMedia(serie.slice(0, 1), 7)).toBeUndefined()
  })
})

describe('medidas e bioimpedância', () => {
  it('mostra o valor atual de cada medida e quanto mudou', () => {
    const r = resumoMedidas([
      { data: '2026-12-01', em: em('2026-12-01'), cinturaCm: 96, bracoCm: 34 },
      { data: '2026-12-08', em: em('2026-12-08'), cinturaCm: 94.5 },
    ])
    expect(r).toEqual([
      { campo: 'cinturaCm', nome: 'Cintura', atual: 94.5, primeira: 96, dataAtual: '2026-12-08', variacao: -1.5 },
      { campo: 'bracoCm', nome: 'Braço', atual: 34, primeira: 34, dataAtual: '2026-12-01', variacao: undefined },
    ])
  })

  it('valida a bioimpedância', () => {
    expect(validarBio({})).toMatch(/ao menos um/)
    expect(validarBio({ gorduraPct: 90 })).toMatch(/gordura/)
    expect(validarBio({ gorduraPct: 24.5, massaMuscularKg: 35 })).toBeUndefined()
  })

  it('variação da bioimpedância da primeira para a última', () => {
    expect(
      variacaoBio([
        { data: '2026-12-08', em: em('2026-12-08'), gorduraPct: 23.1, massaMuscularKg: 35.6 },
        { data: '2026-11-08', em: em('2026-11-08'), gorduraPct: 25, massaMuscularKg: 35 },
      ]),
    ).toEqual({ gorduraPct: -1.9, massaMuscularKg: 0.6 })
  })
})

describe('resumo da semana', () => {
  const metas = Object.fromEntries(metasSugeridas(82).map((m) => [m.tipo, m])) as Record<TipoDia, MetasTipoDia>

  it('junta treinos, dias verdes, água, proteína, peso e cintura', () => {
    const dias = montarResumos(
      '2026-12-07',
      '2026-12-13',
      {
        sessoes: [
          { data: '2026-12-07', status: 'concluida' },
          { data: '2026-12-08', status: 'concluida' },
          { data: '2026-12-09', status: 'concluida' },
        ],
        agua: [
          { data: '2026-12-07', ml: 3350 },
          { data: '2026-12-08', ml: 2000 },
          { data: '2026-12-09', ml: 3350 },
        ],
        refeicoes: [
          { data: '2026-12-07', proteinaG: 130, dentroDoPlano: true },
          { data: '2026-12-09', proteinaG: 140 },
        ],
        pesos: [],
        medidas: [],
        justificados: [],
      },
      MODELOS_SEED,
      CONFIG_PADRAO,
      metas,
    ).map((r) => statusDoDia(r, '2026-12-11', CONFIG_PADRAO))

    const pesos = [p('2026-12-01', 83), p('2026-12-03', 83.4), p('2026-12-08', 82.4), p('2026-12-11', 82)]
    const medidas = [
      { data: '2026-11-30', em: em('2026-11-30'), cinturaCm: 96 },
      { data: '2026-12-11', em: em('2026-12-11'), cinturaCm: 95 },
    ]
    const r = resumoSemanal('2026-12-07', dias, pesos, medidas, '2026-12-11')
    expect(r).toEqual({
      inicio: '2026-12-07',
      fim: '2026-12-13',
      treinos: { feitos: 3, planejados: 5 },
      diasVerdes: 2,
      diasComDados: 3,
      aguaMediaMl: 2900,
      diasProteinaOk: 2,
      pesoMedio: 82.2,
      variacaoPeso: -1,
      variacaoCintura: -1,
    })
  })
})

describe('salvar bio e fotos', () => {
  let banco: BancoApp
  beforeEach(() => {
    banco = criarBanco(`evo-${Math.random()}`)
  })
  afterEach(async () => {
    await banco.delete()
  })

  it('salva a bioimpedância válida e recusa a inválida', async () => {
    await registrarBio(banco, { gorduraPct: 24 }, new Date(2026, 11, 11, 7))
    expect(await banco.bio.toArray()).toMatchObject([{ data: '2026-12-11', gorduraPct: 24 }])
    await expect(registrarBio(banco, {})).rejects.toThrow(/ao menos um/)
  })

  it('guarda a foto no aparelho e apaga', async () => {
    const id = await salvarFoto(banco, 'frente', new Blob(['x'], { type: 'image/jpeg' }), new Date(2026, 11, 11, 7))
    expect(await banco.fotos.count()).toBe(1)
    expect((await banco.fotos.get(id))?.pose).toBe('frente')
    await apagarFoto(banco, id as number)
    expect(await banco.fotos.count()).toBe(0)
    await expect(salvarFoto(banco, 'lado', new Blob([]))).rejects.toThrow(/vazia/)
  })
})
