import { describe, expect, it } from 'vitest'
import type { MetasTipoDia, TipoDia } from '../db/tipos'
import { CONFIG_PADRAO, metasSugeridas } from './metas'
import { MODELOS_SEED } from './seed'
import {
  gradeDoMes, inicioDaSemana, melhorSequencia, montarResumos, sequenciaAtual, statusDoDia, treinosNoMes,
  type CorDia, type ResumoDia,
} from './statusDia'

const metas = Object.fromEntries(metasSugeridas(82).map((m) => [m.tipo, m])) as Record<TipoDia, MetasTipoDia>
const HOJE = '2026-12-11' // sexta

function dia(p: Partial<ResumoDia> & { data: string }): ResumoDia {
  const tipo = p.tipo ?? 'musculacao'
  return {
    tipo,
    treinoConcluido: false,
    aguaMl: 0,
    proteinaG: 0,
    alimentacaoOk: false,
    qtdRefeicoes: 0,
    temRegistro: false,
    meta: metas[tipo],
    ...p,
  }
}

const cor = (r: ResumoDia, hoje = HOJE) => statusDoDia(r, hoje, CONFIG_PADRAO).cor

describe('pontuação e cor do dia', () => {
  it('dia de treino completo é verde com 100 pontos', () => {
    const s = statusDoDia(dia({ data: '2026-12-07', treinoConcluido: true, aguaMl: 3350, alimentacaoOk: true }), HOJE, CONFIG_PADRAO)
    expect(s).toMatchObject({ cor: 'verde', pontos: 100 })
  })

  it('treino e metade da água dá 70: amarelo', () => {
    const s = statusDoDia(dia({ data: '2026-12-07', treinoConcluido: true, aguaMl: 1675 }), HOJE, CONFIG_PADRAO)
    expect(s.pontos).toBe(70)
    expect(s.cor).toBe('amarelo')
  })

  it('só treino (60) é amarelo; só água e comida (40) também', () => {
    expect(cor(dia({ data: '2026-12-07', treinoConcluido: true }))).toBe('amarelo')
    expect(cor(dia({ data: '2026-12-07', aguaMl: 5000, alimentacaoOk: true }))).toBe('amarelo')
  })

  it('treino, comida ok e 50% da água = 90: verde no limite', () => {
    const s = statusDoDia(dia({ data: '2026-12-07', treinoConcluido: true, alimentacaoOk: true, aguaMl: 1675 }), HOJE, CONFIG_PADRAO)
    expect(s.pontos).toBe(90)
    expect(s.cor).toBe('verde')
  })

  it('dia de treino passado sem nada é vermelho; hoje fica pendente', () => {
    expect(cor(dia({ data: '2026-12-09' }))).toBe('vermelho')
    expect(cor(dia({ data: HOJE }))).toBe('pendente')
  })

  it('dia futuro é cinza de futuro', () => {
    expect(cor(dia({ data: '2026-12-14' }))).toBe('futuro')
  })

  it('dias antes do início do plano, sem registro, não contam', () => {
    expect(statusDoDia(dia({ data: '2026-12-01' }), HOJE, CONFIG_PADRAO, '2026-12-07').cor).toBe('futuro')
  })

  it('descanso sem registro é cinza; descanso cumprido é azul (ou verde se o azul estiver desligado)', () => {
    expect(cor(dia({ data: '2026-12-06', tipo: 'descanso' }))).toBe('cinza')
    const cumprido = dia({ data: '2026-12-06', tipo: 'descanso', aguaMl: 2850, alimentacaoOk: true, temRegistro: true })
    expect(cor(cumprido)).toBe('azul')
    expect(statusDoDia(cumprido, HOJE, { ...CONFIG_PADRAO, azulNoDescanso: false }).cor).toBe('verde')
  })

  it('descanso incompleto fica cinza, nunca vermelho', () => {
    expect(cor(dia({ data: '2026-12-06', tipo: 'descanso', aguaMl: 500, temRegistro: true }))).toBe('cinza')
  })

  it('no descanso só água e comida contam: 100 pontos com as duas', () => {
    const s = statusDoDia(dia({ data: '2026-12-06', tipo: 'descanso', aguaMl: 2850, alimentacaoOk: true }), HOJE, CONFIG_PADRAO)
    expect(s.pontos).toBe(100)
    expect(s.pesos.treino).toBe(0)
  })

  it('treinou no descanso: conta como dia de treino', () => {
    expect(cor(dia({ data: '2026-12-06', tipo: 'descanso', treinoConcluido: true, aguaMl: 2850, alimentacaoOk: true }))).toBe('verde')
  })

  it('dia justificado fica marcado como justificado', () => {
    expect(cor(dia({ data: '2026-12-09', justificado: 'Gripe' }))).toBe('justificado')
  })

  it('respeita os limites e pesos editados', () => {
    const config = { ...CONFIG_PADRAO, pesosPontuacao: { treino: 50, agua: 25, alimentacao: 25 }, limitesCor: { verde: 75, amarelo: 50 } }
    const s = statusDoDia(dia({ data: '2026-12-07', treinoConcluido: true, aguaMl: 3350 }), HOJE, config)
    expect(s.pontos).toBe(75)
    expect(s.cor).toBe('verde')
  })
})

describe('sequência', () => {
  const seq = (...cores: CorDia[]) => sequenciaAtual(cores.map((c) => ({ cor: c })))

  it('conta dias verdes e amarelos seguidos até hoje', () => {
    expect(seq('vermelho', 'verde', 'amarelo', 'verde')).toBe(3)
  })

  it('vermelho quebra a sequência', () => {
    expect(seq('verde', 'verde', 'vermelho', 'verde')).toBe(1)
  })

  it('descanso cinza e dia justificado não quebram nem somam', () => {
    expect(seq('verde', 'cinza', 'cinza', 'verde', 'justificado', 'verde')).toBe(3)
  })

  it('descanso cumprido (azul) soma', () => {
    expect(seq('verde', 'azul', 'verde')).toBe(3)
  })

  it('hoje ainda pendente não zera a sequência', () => {
    expect(seq('verde', 'verde', 'pendente')).toBe(2)
  })

  it('melhor sequência do período', () => {
    const cores: CorDia[] = ['verde', 'verde', 'cinza', 'verde', 'vermelho', 'verde', 'amarelo']
    expect(melhorSequencia(cores.map((c) => ({ cor: c })))).toBe(3)
  })
})

describe('montar os dias a partir dos registros', () => {
  it('junta treino, água e comida de cada dia', () => {
    const dias = montarResumos(
      '2026-12-07',
      '2026-12-13',
      {
        sessoes: [{ data: '2026-12-07', status: 'concluida' }, { data: '2026-12-09', status: 'abandonada' }],
        agua: [{ data: '2026-12-07', ml: 2000 }, { data: '2026-12-07', ml: 1500 }],
        refeicoes: [{ data: '2026-12-07', proteinaG: 130, dentroDoPlano: true }],
        pesos: [{ data: '2026-12-12' }],
        medidas: [],
        justificados: [{ data: '2026-12-10', motivo: 'Viagem' }],
      },
      MODELOS_SEED,
      CONFIG_PADRAO,
      metas,
    )
    expect(dias).toHaveLength(7)
    expect(dias[0]).toMatchObject({ tipo: 'musculacao', treinoConcluido: true, aguaMl: 3500, proteinaG: 130, alimentacaoOk: true })
    expect(dias[2]).toMatchObject({ treinoConcluido: false, temRegistro: true })
    expect(dias[3].justificado).toBe('Viagem')
    expect(dias[5]).toMatchObject({ tipo: 'descanso', temRegistro: true })

    const status = dias.map((d) => statusDoDia(d, HOJE, CONFIG_PADRAO))
    expect(status.map((s) => s.cor)).toEqual(['verde', 'vermelho', 'vermelho', 'justificado', 'pendente', 'futuro', 'futuro'])
    expect(treinosNoMes(status, HOJE, HOJE)).toEqual({ feitos: 1, planejados: 4 })
  })
})

describe('calendário', () => {
  it('semana começa na segunda', () => {
    expect(inicioDaSemana('2026-12-11')).toBe('2026-12-07')
    expect(inicioDaSemana('2026-12-13')).toBe('2026-12-07') // domingo
    expect(inicioDaSemana('2026-12-07')).toBe('2026-12-07')
  })

  it('grade de dezembro de 2026: começa numa terça e tem 5 semanas', () => {
    const grade = gradeDoMes(2026, 12)
    expect(grade).toHaveLength(5)
    expect(grade[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'])
    expect(grade[4].filter(Boolean)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'])
  })

  it('fevereiro de 2027 começa na segunda e cabe em 4 semanas', () => {
    expect(gradeDoMes(2027, 2)).toHaveLength(4)
  })
})
