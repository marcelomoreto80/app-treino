// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { db } from '../db/db'
import { salvarOnboarding } from '../domain/onboarding'

beforeAll(() => {
  // o jsdom não tem estas APIs do navegador
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
  URL.createObjectURL = vi.fn(() => 'blob:foto')
  URL.revokeObjectURL = vi.fn()
})

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 11, 10, 0))
  await salvarOnboarding(db, {
    pesoKg: 84, alturaCm: 178, cinturaCm: 96, nivel: 'caminha30', limitacoes: [],
    horaTreino: '05:00', treinoEmJejum: true, horaCafe: '07:00',
  })
  // pesagens dos 10 dias anteriores, caindo 0,2 kg por dia
  for (let i = 10; i >= 1; i--) {
    const d = new Date(2026, 11, 11 - i, 6)
    await db.pesos.add({ data: `2026-12-${String(11 - i).padStart(2, '0')}`, em: d.getTime(), kg: 84 - (10 - i) * 0.2 })
  }
  window.location.hash = '#/evolucao'
})
afterEach(async () => {
  cleanup()
  await Promise.all(db.tables.map((t) => t.clear()))
  window.location.hash = ''
  vi.useRealTimers()
})

describe('evolução', () => {
  it('mostra a média de 7 dias e registra o peso de hoje', async () => {
    render(<App />)
    await screen.findByText('Média de 7 dias')
    // com a pesagem do onboarding (84 hoje): média de 05 a 11 de dezembro
    fireEvent.change(screen.getByLabelText('Peso de hoje'), { target: { value: '82,0' } })
    fireEvent.click(screen.getByText('Salvar'))
    await waitFor(async () => expect((await db.pesos.toArray()).some((p) => p.kg === 82)).toBe(true))
    // a última pesagem do dia (82) entra na média: 05..10 (83,2 a 82,2) + 82 = 82,6
    await waitFor(() => expect(screen.getByText('Média de 7 dias').nextSibling?.textContent).toBe('82,6 kg'))
    expect(screen.getByText('Esta semana')).toBeTruthy()
  })

  it('salva medidas e mostra quanto a cintura mudou', async () => {
    render(<App />)
    fireEvent.click(await screen.findByText('Medidas'))
    fireEvent.change(screen.getByLabelText('Cintura'), { target: { value: '94,5' } })
    fireEvent.change(screen.getByLabelText('Braço'), { target: { value: '35' } })
    fireEvent.click(screen.getByText('Salvar medidas'))
    await screen.findByText('-1,5 cm')
    expect(screen.getByText('94,5 cm')).toBeTruthy()
  })

  it('recusa bioimpedância fora da faixa e salva a válida', async () => {
    render(<App />)
    fireEvent.click(await screen.findByText('Bio'))
    fireEvent.change(screen.getByLabelText('Gordura'), { target: { value: '95' } })
    fireEvent.click(screen.getByText('Salvar bioimpedância'))
    await screen.findByText(/Confira gordura/)
    fireEvent.change(screen.getByLabelText('Gordura'), { target: { value: '24,3' } })
    fireEvent.click(screen.getByText('Salvar bioimpedância'))
    await screen.findByText('Última, em 11/12/2026')
    expect((await db.bio.toArray())[0].gorduraPct).toBe(24.3)
  })

  it('guarda a foto só no aparelho', async () => {
    render(<App />)
    fireEvent.click(await screen.findByText('Fotos'))
    const arquivo = new File(['abc'], 'eu.jpg', { type: 'image/jpeg' })
    fireEvent.change(screen.getByLabelText('Foto de progresso'), { target: { files: [arquivo] } })
    await screen.findByAltText('Foto de 11/12/2026')
    expect(await db.fotos.count()).toBe(1)
    fireEvent.click(screen.getByLabelText('Apagar foto de 11/12/2026'))
    await waitFor(async () => expect(await db.fotos.count()).toBe(0))
  })
})
