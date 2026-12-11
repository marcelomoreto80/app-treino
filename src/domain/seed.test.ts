import { describe, expect, it } from 'vitest'
import { avisoDeLimitacao } from './limitacoes'
import { EXERCICIOS_SEED, MODELOS_SEED, duracaoEtapasMin } from './seed'

const porId = new Map(EXERCICIOS_SEED.map((e) => [e.id, e]))

describe('plano inicial', () => {
  it('não tem ids repetidos e toda alternativa existe', () => {
    expect(porId.size).toBe(EXERCICIOS_SEED.length)
    for (const e of EXERCICIOS_SEED)
      for (const alt of e.alternativas) expect(porId.has(alt), `${e.id} → ${alt}`).toBe(true)
  })

  it('cada musculação tem 6 exercícios existentes, 4 prioritários, 2 séries', () => {
    const musc = MODELOS_SEED.filter((m) => m.tipo === 'musculacao')
    expect(musc.map((m) => m.diaSemana)).toEqual([1, 3, 5])
    for (const m of musc) {
      expect(m.itens).toHaveLength(6)
      expect(m.itens.filter((i) => i.prioritario).map((i) => i.exercicioId)).toEqual(
        m.itens.slice(0, 4).map((i) => i.exercicioId),
      )
      for (const i of m.itens) {
        expect(porId.has(i.exercicioId)).toBe(true)
        expect(i.series).toBe(2)
      }
    }
  })

  it('as duas esteiras somam 30 minutos', () => {
    const esteiras = MODELOS_SEED.filter((m) => m.tipo === 'esteira')
    expect(esteiras.map((m) => m.diaSemana)).toEqual([2, 4])
    for (const m of esteiras) expect(duracaoEtapasMin(m.etapas)).toBe(30)
    const intervalado = esteiras.find((m) => m.id === 'esteira-intervalado')!
    expect(intervalado.etapas.filter((e) => e.intensidade === 'trote')).toHaveLength(6)
  })
})

describe('limitações', () => {
  it('avisa e sugere uma alternativa que não incomoda', () => {
    const aviso = avisoDeLimitacao(porId.get('leg-press')!, ['joelho'], porId)
    expect(aviso?.limitacoes).toEqual(['joelho'])
    // goblet e smith também incomodam joelho, então não há alternativa segura
    expect(aviso?.alternativa).toBeUndefined()

    const stiff = avisoDeLimitacao(porId.get('stiff-halteres')!, ['coluna'], porId)
    expect(stiff?.alternativa?.id).toBe('ponte-gluteo')
  })

  it('não avisa quando não há conflito', () => {
    expect(avisoDeLimitacao(porId.get('supino-maquina')!, ['joelho', 'coluna'], porId)).toBeUndefined()
    expect(avisoDeLimitacao(porId.get('leg-press')!, [], porId)).toBeUndefined()
  })
})
