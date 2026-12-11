import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { criarBanco } from '../db/db'
import type { CorDia, StatusDia } from './statusDia'
import { somarDias } from './datas'
import {
  avaliarConquistas, conquistasNovas, fraseDoDia, maiorTroteContinuo, sequenciaDeSemanas, situacaoDaSemana,
  type ContextoConquistas, type ContextoFrase,
} from './conquistas'
import { guardarConquistas, marcarConquistasVistas, novoCiclo } from './acoesMotivacao'
import { salvarOnboarding } from './onboarding'

const META = { tipo: 'musculacao' as const, proteinaG: 130, aguaMl: 3000 }

/** Dia de teste. Dom e sáb são descanso; seg a sex são treino. */
function dia(data: string, cor: CorDia, extra: Partial<StatusDia['resumo']> = {}): StatusDia {
  const semana = new Date(`${data}T12:00`).getDay()
  const tipo = semana === 0 || semana === 6 ? 'descanso' : 'musculacao'
  return {
    data,
    cor,
    pontos: 0,
    partes: { treino: 0, agua: 0, alimentacao: 0 },
    pesos: { treino: 60, agua: 20, alimentacao: 20 },
    resumo: {
      data, tipo, treinoConcluido: tipo !== 'descanso' && (cor === 'verde' || cor === 'amarelo'),
      aguaMl: 0, proteinaG: 0, alimentacaoOk: false, qtdRefeicoes: 0, temRegistro: true, meta: META, ...extra,
    },
  }
}

/** Uma semana de segunda (data) a domingo com as cores dadas. */
function semana(segunda: string, cores: CorDia[]): StatusDia[] {
  return cores.map((c, i) => dia(somarDias(segunda, i), c))
}

const VERDE: CorDia[] = ['verde', 'verde', 'verde', 'verde', 'verde', 'azul', 'azul']
const PARCIAL: CorDia[] = ['verde', 'amarelo', 'verde', 'verde', 'verde', 'cinza', 'cinza']

describe('semanas completas', () => {
  it('semana completa: todos os treinos feitos e nada vermelho', () => {
    expect(situacaoDaSemana(semana('2026-11-02', PARCIAL))).toBe('completa')
    const faltou = semana('2026-11-02', ['verde', 'vermelho', 'verde', 'verde', 'verde', 'cinza', 'cinza'])
    expect(situacaoDaSemana(faltou)).toBe('incompleta')
  })

  it('férias justificadas não contam nem quebram', () => {
    const ferias = semana('2026-11-02', ['justificado', 'justificado', 'justificado', 'justificado', 'justificado', 'cinza', 'cinza'])
    expect(situacaoDaSemana(ferias)).toBe('neutra')
  })

  it('conta semanas seguidas e ignora a semana que ainda não acabou', () => {
    const dias = [
      ...semana('2026-11-02', PARCIAL),
      ...semana('2026-11-09', ['vermelho', 'verde', 'verde', 'verde', 'verde', 'cinza', 'cinza']),
      ...semana('2026-11-16', PARCIAL),
      ...semana('2026-11-23', ['justificado', 'justificado', 'justificado', 'justificado', 'justificado', 'cinza', 'cinza']),
      ...semana('2026-11-30', VERDE),
      ...semana('2026-12-07', ['vermelho', 'vermelho', 'pendente', 'futuro', 'futuro', 'futuro', 'futuro']),
    ]
    expect(sequenciaDeSemanas(dias, '2026-12-09')).toEqual({ atual: 2, melhor: 2 })
  })
})

describe('trote sem parar', () => {
  const plano = [
    { nome: 'Caminhada', segundos: 300, intensidade: 'leve' as const },
    { nome: 'Trote', segundos: 180, intensidade: 'trote' as const },
    { nome: 'Trote', segundos: 180, intensidade: 'trote' as const },
    { nome: 'Caminhada', segundos: 120, intensidade: 'leve' as const },
    { nome: 'Trote', segundos: 240, intensidade: 'trote' as const },
  ]
  it('emenda etapas de trote seguidas', () => {
    const feitas = [{ ordem: 0, segundos: 300 }, { ordem: 1, segundos: 180 }, { ordem: 2, segundos: 180 }, { ordem: 3, segundos: 120 }, { ordem: 4, segundos: 240 }]
    expect(maiorTroteContinuo(feitas, plano)).toBe(360)
  })
  it('etapa interrompida não emenda com a próxima', () => {
    const feitas = [{ ordem: 1, segundos: 100 }, { ordem: 2, segundos: 180 }]
    expect(maiorTroteContinuo(feitas, plano)).toBe(180)
  })
})

function contexto(extra: Partial<ContextoConquistas> = {}): ContextoConquistas {
  return {
    hoje: '2026-12-09',
    inicioPlano: '2026-11-02',
    dias: [],
    treinosConcluidos: 0,
    maiorTroteSeg: 0,
    exerciciosComCargaNova: 0,
    ...extra,
  }
}

describe('conquistas', () => {
  const feita = (ctx: ContextoConquistas, id: string) => avaliarConquistas(ctx).find((p) => p.def.id === id)!

  it('treinos, trote, cintura e peso', () => {
    const ctx = contexto({
      treinosConcluidos: 12, maiorTroteSeg: 310, exerciciosComCargaNova: 1,
      cinturaInicialCm: 96, cinturaAtualCm: 94.5, pesoInicialKg: 82, pesoMediaAtualKg: 79.8,
    })
    expect(feita(ctx, 'treinos-10').feita).toBe(true)
    expect(feita(ctx, 'treinos-25')).toMatchObject({ feita: false, atual: 12 })
    expect(feita(ctx, 'trote-5').feita).toBe(true)
    expect(feita(ctx, 'carga-nova').feita).toBe(true)
    expect(feita(ctx, 'cintura-2')).toMatchObject({ feita: false, atual: 1.5 })
    expect(feita(ctx, 'peso-2').feita).toBe(true)
  })

  it('semana 100% exige os 7 dias, descanso cumprido incluído', () => {
    const quase = contexto({ dias: semana('2026-11-02', ['verde', 'verde', 'verde', 'verde', 'verde', 'azul', 'cinza']) })
    expect(feita(quase, 'semana-verde')).toMatchObject({ feita: false, atual: 6 })
    const cheia = contexto({ dias: semana('2026-11-02', VERDE) })
    expect(feita(cheia, 'semana-verde').feita).toBe(true)
  })

  it('água 7 dias seguidos; um dia abaixo zera a contagem', () => {
    const dias = Array.from({ length: 9 }, (_, i) => dia(somarDias('2026-11-23', i), 'verde', { aguaMl: i === 3 ? 1000 : 3200 }))
    expect(feita(contexto({ dias }), 'agua-7')).toMatchObject({ feita: false, atual: 5 })
  })

  it('ciclo de 8 semanas depois de 56 dias', () => {
    expect(feita(contexto({ inicioPlano: '2026-10-14', hoje: '2026-12-08' }), 'ciclo-8').feita).toBe(true)
    expect(feita(contexto({ inicioPlano: '2026-10-15', hoje: '2026-12-08' }), 'ciclo-8').atual).toBe(7)
  })

  it('só as novas, e guardadas uma vez', async () => {
    const banco = criarBanco('conquistas-teste')
    const ctx = contexto({ treinosConcluidos: 10 })
    const novas = conquistasNovas(avaliarConquistas(ctx), new Set(['treinos-1']))
    expect(novas.map((n) => n.def.id)).toEqual(['treinos-10'])
    await guardarConquistas(banco, ['treinos-10'], 1000)
    await guardarConquistas(banco, ['treinos-10'], 2000)
    expect(await banco.conquistas.toArray()).toEqual([{ id: 'treinos-10', em: 1000, vista: false }])
    await marcarConquistasVistas(banco, ['treinos-10'])
    expect((await banco.conquistas.get('treinos-10'))?.vista).toBe(true)
    banco.close()
  })
})

describe('frase do dia', () => {
  const base: ContextoFrase = {
    hoje: '2026-12-09', tipoHoje: 'musculacao', treinoFeitoHoje: false, sequencia: 1, melhorSequencia: 5, semanasCompletas: 0,
  }
  it('depois de um dia perdido, fala em voltar sem culpa', () => {
    expect(fraseDoDia({ ...base, corOntem: 'vermelho' })).toMatch(/Ontem|dia ruim|voltar/)
  })
  it('sequência recorde mostra o número', () => {
    expect(fraseDoDia({ ...base, sequencia: 6, melhorSequencia: 6 })).toContain('6')
  })
  it('muda de um dia para o outro', () => {
    const a = fraseDoDia(base)
    const b = fraseDoDia({ ...base, hoje: '2026-12-10' })
    expect(a).not.toBe(b)
  })
  it('treino feito e dia verde: comemora o dia fechado', () => {
    for (const hoje of ['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']) {
      expect(fraseDoDia({ ...base, hoje, treinoFeitoHoje: true, corHoje: 'verde' })).toMatch(/fechado|verde|completo|Feito/)
    }
  })
})

describe('novo ciclo', () => {
  it('começa na segunda desta semana e pode subir os prioritários para 3 séries', async () => {
    const banco = criarBanco('ciclo-teste')
    await salvarOnboarding(banco, {
      pesoKg: 82, alturaCm: 178, cinturaCm: 96, nivel: 'caminha30', limitacoes: [],
      horaTreino: '05:00', treinoEmJejum: true, horaCafe: '07:00',
    })
    await novoCiclo(banco, '2027-02-04', { terceiraSerie: true })
    const perfil = await banco.perfil.get('eu')
    expect(perfil).toMatchObject({ inicioCiclo: '2027-02-01', ciclo: 2 })
    const a = await banco.modelos.get('full-a')
    expect(a?.itens.filter((i) => i.prioritario).every((i) => i.series === 3)).toBe(true)
    expect(a?.itens.filter((i) => !i.prioritario).every((i) => i.series === 2)).toBe(true)
    banco.close()
  })
})
