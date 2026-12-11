// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { db } from '../db/db'
import { salvarOnboarding } from '../domain/onboarding'

const h = (dia: number, hh: number, mm = 0) => new Date(2026, 11, dia, hh, mm).getTime()

beforeEach(async () => {
  // sexta, 11/12/2026, 10:00: dia de Full Body C
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 11, 10, 0))
  await salvarOnboarding(db, {
    pesoKg: 82, alturaCm: 178, cinturaCm: 96, nivel: 'caminha30', limitacoes: [],
    horaTreino: '05:00', treinoEmJejum: true, horaCafe: '07:00',
  })
  // o plano começou na segunda
  await db.perfil.update('eu', { inicioPlano: '2026-12-07' })
})
afterEach(async () => {
  cleanup()
  await Promise.all(db.tables.map((t) => t.clear()))
  window.location.hash = ''
  vi.useRealTimers()
})

async function diaCompleto(dia: number, modeloId: string) {
  const data = `2026-12-${String(dia).padStart(2, '0')}`
  await db.sessoes.add({ data, em: h(dia, 5), fimEm: h(dia, 5, 32), modeloId, tipo: 'musculacao', semanaCiclo: 1, status: 'concluida' })
  await db.agua.add({ data, em: h(dia, 9), ml: 3350 })
  await db.refeicoes.add({ data, em: h(dia, 7), tipo: 'cafe', descricao: 'Ovos e whey', proteinaG: 130, dentroDoPlano: true })
}

describe('painel do dia', () => {
  it('soma treino, água e comida numa nota única e conta a sequência', async () => {
    await diaCompleto(9, 'full-b') // quarta verde
    await diaCompleto(11, 'full-c') // hoje verde
    // quinta (10) ficou vazia: dia de esteira perdido
    window.location.hash = '#/'
    render(<App />)
    await screen.findByText('Seu dia')
    await screen.findByText('100')
    expect(screen.getAllByText('Dia completo').length).toBeGreaterThan(0)
    expect(screen.getByText('melhor: 1')).toBeTruthy()
    expect(screen.getByText('feitos até hoje')).toBeTruthy()
  })

  it('justifica um dia perdido e a sequência continua', async () => {
    await diaCompleto(9, 'full-b')
    await diaCompleto(11, 'full-c')
    window.location.hash = '#/dia/2026-12-10'
    render(<App />)
    await screen.findByText('Dia perdido')
    expect(screen.getByText('Nada registrado neste dia.')).toBeTruthy()
    fireEvent.click(screen.getByText('Justificar este dia'))
    fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: 'Gripe' } })
    fireEvent.click(screen.getByText('Salvar justificativa'))
    await screen.findByText('Justificado: Gripe')
    expect(await db.justificados.get('2026-12-10')).toEqual({ data: '2026-12-10', motivo: 'Gripe' })

    fireEvent.click(screen.getByText('Ver calendário'))
    await screen.findByText('dezembro 2026')
    await screen.findByLabelText('10 de dezembro: Justificado')
    expect(screen.getByLabelText('9 de dezembro: Dia completo')).toBeTruthy()
    expect(screen.getByLabelText('8 de dezembro: Dia perdido')).toBeTruthy()
    expect(screen.getByLabelText('12 de dezembro: Ainda não chegou')).toBeTruthy()
    // sequência: 9 (verde) + 10 (justificado, neutro) + 11 (verde) = 2
    await waitFor(() => expect(screen.getByText('sequência atual').previousSibling?.textContent).toBe('2'))
  })

  it('mostra a linha do tempo de hoje em ordem', async () => {
    await diaCompleto(11, 'full-c')
    window.location.hash = '#/dia/2026-12-11'
    render(<App />)
    await screen.findByText('Linha do tempo')
    const titulos = await screen.findAllByText(/Full Body C|Café da manhã: Ovos e whey|Água \+3\.350 ml/)
    expect(titulos.map((t) => t.textContent)).toEqual(['Full Body C', 'Café da manhã: Ovos e whey', 'Água +3.350 ml'])
  })
})
