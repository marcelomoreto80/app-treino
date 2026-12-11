import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { criarBanco, type BancoApp } from '../db/db'
import { salvarOnboarding, type DadosOnboarding } from './onboarding'

const dados: DadosOnboarding = {
  pesoKg: 82.5, alturaCm: 178, cinturaCm: 96, nivel: 'caminha30',
  limitacoes: ['joelho'], horaTreino: '05:00', treinoEmJejum: true, horaCafe: '07:00',
}

let banco: BancoApp
beforeEach(() => { banco = criarBanco(`teste-${Math.random()}`) })
afterEach(async () => { await banco.delete() })

describe('onboarding', () => {
  it('salva perfil, metas, plano e o primeiro peso e cintura', async () => {
    await salvarOnboarding(banco, dados, new Date(2026, 11, 11, 9))
    const perfil = await banco.perfil.get('eu')
    expect(perfil?.inicioPlano).toBe('2026-12-11')
    expect(perfil?.treinoEmJejum).toBe(true)
    expect(await banco.metas.count()).toBe(3)
    expect(await banco.modelos.count()).toBe(5)
    expect(await banco.exercicios.count()).toBeGreaterThan(20)
    expect((await banco.pesos.toArray()).map((p) => p.kg)).toEqual([82.5])
    expect((await banco.medidas.toArray())[0].cinturaCm).toBe(96)
    expect((await banco.config.get('config'))?.caloriasLigadas).toBe(false)
  })

  it('refazer não duplica e não apaga o plano editado', async () => {
    await salvarOnboarding(banco, dados, new Date(2026, 11, 11, 9))
    await banco.modelos.update('full-a', { nome: 'Meu A' })
    await salvarOnboarding(banco, { ...dados, pesoKg: 83 }, new Date(2026, 11, 11, 10))
    expect((await banco.modelos.get('full-a'))?.nome).toBe('Meu A')
    expect(await banco.pesos.count()).toBe(1)
    expect((await banco.perfil.get('eu'))?.pesoInicialKg).toBe(83)
  })

  it('recusa dados impossíveis', async () => {
    await expect(salvarOnboarding(banco, { ...dados, pesoKg: 8 })).rejects.toThrow('peso')
    expect(await banco.perfil.count()).toBe(0)
  })
})
