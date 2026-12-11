import { describe, expect, it } from 'vitest'
import { metasSugeridas, validarMetas } from './metas'
import { lerNumeroBR, formatarLitros, formatarNumero } from './numeros'

describe('metas sugeridas', () => {
  it('usa 1,6 g/kg de proteína e 35 ml/kg de água, +500 ml em dia de treino', () => {
    const [musc, esteira, descanso] = metasSugeridas(82)
    expect(musc).toEqual({ tipo: 'musculacao', proteinaG: 130, aguaMl: 3350 })
    expect(esteira.aguaMl).toBe(3350)
    expect(descanso).toEqual({ tipo: 'descanso', proteinaG: 130, aguaMl: 2850 })
  })

  it('recusa metas fora do razoável', () => {
    expect(validarMetas({ tipo: 'descanso', proteinaG: 0, aguaMl: 2000 })).toBeDefined()
    expect(validarMetas({ tipo: 'descanso', proteinaG: 120, aguaMl: 100 })).toBeDefined()
    expect(validarMetas({ tipo: 'descanso', proteinaG: 120, aguaMl: 2500 })).toBeUndefined()
  })
})

describe('números em português', () => {
  it('lê vírgula decimal e ponto de milhar', () => {
    expect(lerNumeroBR('82,5')).toBe(82.5)
    expect(lerNumeroBR(' 90 ')).toBe(90)
    expect(lerNumeroBR('1.250')).toBe(1250)
    expect(lerNumeroBR('1.250,5')).toBe(1250.5)
    expect(lerNumeroBR('82.5')).toBe(82.5)
    expect(lerNumeroBR('')).toBeUndefined()
    expect(lerNumeroBR('abc')).toBeUndefined()
  })
  it('formata no padrão brasileiro', () => {
    expect(formatarNumero(82.5)).toBe('82,5')
    expect(formatarNumero(2850)).toBe('2.850')
    expect(formatarLitros(250)).toBe('0,25')
    expect(formatarLitros(3350)).toBe('3,35')
  })
})
