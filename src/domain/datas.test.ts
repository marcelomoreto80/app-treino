import { describe, expect, it } from 'vitest'
import {
  chaveData, diaPlanejado, domingoDePascoa, feriadoDoDia, feriadosDoAno,
  formatarDataBR, formatarDiaLongo, semanaDoCiclo, somarDias,
} from './datas'
import { CONFIG_PADRAO } from './metas'
import { MODELOS_SEED } from './seed'

describe('datas', () => {
  it('gera a chave local e formata em dd/mm/aaaa', () => {
    expect(chaveData(new Date(2026, 11, 11, 23, 59))).toBe('2026-12-11')
    expect(formatarDataBR('2026-12-11')).toBe('11/12/2026')
    expect(formatarDiaLongo('2026-12-11')).toBe('sexta, 11/12/2026')
  })

  it('soma dias atravessando mês e ano', () => {
    expect(somarDias('2026-12-31', 1)).toBe('2027-01-01')
    expect(somarDias('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('calcula a Páscoa', () => {
    expect(domingoDePascoa(2026)).toBe('2026-04-05')
    expect(domingoDePascoa(2027)).toBe('2027-03-28')
    expect(domingoDePascoa(2024)).toBe('2024-03-31')
  })

  it('lista feriados nacionais e facultativos de 2026', () => {
    const datas = feriadosDoAno(2026, true).map((f) => f.data)
    expect(datas).toContain('2026-04-03') // Sexta-feira Santa
    expect(datas).toContain('2026-02-16') // Carnaval
    expect(datas).toContain('2026-02-17')
    expect(datas).toContain('2026-06-04') // Corpus Christi
    expect(datas).toContain('2026-11-20')
    expect(feriadosDoAno(2026, false).map((f) => f.data)).not.toContain('2026-02-16')
  })

  it('respeita feriados extras e desligados', () => {
    const config = { ...CONFIG_PADRAO, feriadosExtras: [{ data: '2026-01-25', nome: 'Aniversário de São Paulo' }] }
    expect(feriadoDoDia('2026-01-25', config)?.nome).toBe('Aniversário de São Paulo')
    expect(feriadoDoDia('2026-12-25', { ...config, feriadosNacionais: false })).toBeUndefined()
  })
})

describe('dia planejado', () => {
  const c = CONFIG_PADRAO
  it('segue a semana: seg A, ter esteira, qua B, qui intervalado, sex C', () => {
    expect(diaPlanejado('2026-12-07', MODELOS_SEED, c).modelo?.id).toBe('full-a')
    expect(diaPlanejado('2026-12-08', MODELOS_SEED, c).tipo).toBe('esteira')
    expect(diaPlanejado('2026-12-09', MODELOS_SEED, c).modelo?.id).toBe('full-b')
    expect(diaPlanejado('2026-12-10', MODELOS_SEED, c).modelo?.id).toBe('esteira-intervalado')
    expect(diaPlanejado('2026-12-11', MODELOS_SEED, c).modelo?.id).toBe('full-c')
  })

  it('fim de semana é descanso', () => {
    expect(diaPlanejado('2026-12-12', MODELOS_SEED, c)).toEqual({ tipo: 'descanso' })
    expect(diaPlanejado('2026-12-13', MODELOS_SEED, c)).toEqual({ tipo: 'descanso' })
  })

  it('feriado em dia útil vira descanso', () => {
    const natal = diaPlanejado('2026-12-25', MODELOS_SEED, c) // sexta
    expect(natal.tipo).toBe('descanso')
    expect(natal.feriado?.nome).toBe('Natal')
    expect(natal.modelo).toBeUndefined()
  })

  it('conta a semana do ciclo', () => {
    expect(semanaDoCiclo('2026-12-11', '2026-12-11')).toBe(1)
    expect(semanaDoCiclo('2026-12-11', '2026-12-17')).toBe(1)
    expect(semanaDoCiclo('2026-12-11', '2026-12-18')).toBe(2)
    expect(semanaDoCiclo('2026-12-11', '2027-02-04')).toBe(8)
  })
})
