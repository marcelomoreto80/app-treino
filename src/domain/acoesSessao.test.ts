import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { criarBanco, type BancoApp } from '../db/db'
import type { Perfil } from '../db/tipos'
import {
  alternarEsteira, descartarSessao, encerrarSessao, iniciarSessao, proximaEtapa, registrarSerie,
  sessaoEmAndamento, ultimaVez,
} from './acoesSessao'
import { salvarOnboarding } from './onboarding'
import { MODELOS_SEED } from './seed'

const fullA = MODELOS_SEED.find((m) => m.id === 'full-a')!
const continuo = MODELOS_SEED.find((m) => m.id === 'esteira-continuo')!
let banco: BancoApp
let perfil: Perfil

beforeEach(async () => {
  banco = criarBanco(`teste-${Math.random()}`)
  await salvarOnboarding(banco, {
    pesoKg: 82, alturaCm: 178, cinturaCm: 96, nivel: 'caminha30', limitacoes: [],
    horaTreino: '05:00', treinoEmJejum: true, horaCafe: '07:00',
  }, new Date(2026, 11, 7, 6))
  perfil = (await banco.perfil.get('eu'))!
})
afterEach(async () => { await banco.delete() })

describe('treino de musculação', () => {
  it('inicia, continua o mesmo treino e registra séries com descanso', async () => {
    const seg = new Date(2026, 11, 7, 5)
    const id = await iniciarSessao(banco, fullA, perfil, seg)
    expect(await iniciarSessao(banco, fullA, perfil, new Date(2026, 11, 7, 5, 10))).toBe(id)
    expect((await sessaoEmAndamento(banco))?.id).toBe(id)

    await registrarSerie(banco, id, 'leg-press', 0, { cargaKg: 50, reps: 12, rir: 3 }, 60, 1_000)
    expect((await banco.sessoes.get(id))?.descansoAte).toBe(61_000)
    // marcar de novo a mesma série substitui, não duplica
    await registrarSerie(banco, id, 'leg-press', 0, { cargaKg: 52.5, reps: 12 }, 45, 2_000)
    expect(await banco.series.where('sessaoId').equals(id).count()).toBe(1)
  })

  it('pré-preenche com a última sessão encerrada e acha recordes no fim', async () => {
    const s1 = await iniciarSessao(banco, fullA, perfil, new Date(2026, 11, 7, 5))
    await registrarSerie(banco, s1, 'leg-press', 0, { cargaKg: 50, reps: 12 }, 0, 1)
    await registrarSerie(banco, s1, 'leg-press', 1, { cargaKg: 50, reps: 10 }, 0, 2)
    const r1 = await encerrarSessao(banco, s1, fullA, {}, 1_800_000 + new Date(2026, 11, 7, 5).getTime())
    expect(r1.recordes).toEqual([])
    expect(r1.sessao.status).toBe('concluida')

    const s2 = await iniciarSessao(banco, fullA, perfil, new Date(2026, 11, 14, 5))
    expect((await ultimaVez(banco, 'leg-press', s2)).map((s) => s.cargaKg)).toEqual([50, 50])
    await registrarSerie(banco, s2, 'leg-press', 0, { cargaKg: 55, reps: 12 }, 0, 10)
    const r2 = await encerrarSessao(banco, s2, fullA)
    expect(r2.recordes.map((r) => r.tipo)).toEqual(['carga']) // volume 660 < 1100 da última vez
    expect(await sessaoEmAndamento(banco)).toBeUndefined()
  })

  it('descartar apaga a sessão e as séries', async () => {
    const id = await iniciarSessao(banco, fullA, perfil)
    await registrarSerie(banco, id, 'leg-press', 0, { cargaKg: 50, reps: 12 }, 0)
    await descartarSessao(banco, id)
    expect(await banco.sessoes.count()).toBe(0)
    expect(await banco.series.count()).toBe(0)
  })
})

describe('esteira', () => {
  it('roda, pausa, pula etapa e grava o que foi feito', async () => {
    const id = await iniciarSessao(banco, continuo, perfil, new Date(2026, 11, 8, 5))
    let s = (await banco.sessoes.get(id))!
    await alternarEsteira(banco, s, 0) // começa
    s = (await banco.sessoes.get(id))!
    await alternarEsteira(banco, s, 200_000) // pausa com 200 s
    s = (await banco.sessoes.get(id))!
    expect(s.esteira).toEqual({ acumuladoSeg: 200 })
    await proximaEtapa(banco, s, continuo) // pula para 300 s (fim do aquecimento)
    s = (await banco.sessoes.get(id))!
    expect(s.esteira?.acumuladoSeg).toBe(300)

    const resumo = await encerrarSessao(banco, id, continuo, { distanciaKm: 0.4 })
    const etapas = await banco.etapasFeitas.where('sessaoId').equals(id).toArray()
    expect(etapas.map((e) => e.segundos)).toEqual([300])
    expect(resumo.duracaoSeg).toBe(300)
    expect(resumo.sessao.distanciaKm).toBe(0.4)
  })
})
