// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { db } from '../db/db'
import { salvarOnboarding } from '../domain/onboarding'

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
})

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 14, 5, 0)) // segunda: Full Body A
  await salvarOnboarding(db, {
    pesoKg: 82, alturaCm: 178, cinturaCm: 96, nivel: 'caminha30', limitacoes: [],
    horaTreino: '05:00', treinoEmJejum: true, horaCafe: '07:00',
  })
  // duas segundas anteriores: leg press 40 kg, 2 × 12, RIR 3 e 4
  for (const [dia, sessaoEm] of [[30, new Date(2026, 10, 30, 5).getTime()], [7, new Date(2026, 11, 7, 5).getTime()]] as const) {
    const data = dia === 30 ? '2026-11-30' : '2026-12-07'
    const id = (await db.sessoes.add({ data, em: sessaoEm, fimEm: sessaoEm + 30 * 60000, modeloId: 'full-a', tipo: 'musculacao', semanaCiclo: 1, status: 'concluida' })) as number
    await db.series.bulkAdd([
      { sessaoId: id, exercicioId: 'leg-press', ordem: 0, cargaKg: dia === 30 ? 37.5 : 40, reps: 12, rir: 3, em: sessaoEm + 60000 },
      { sessaoId: id, exercicioId: 'leg-press', ordem: 1, cargaKg: dia === 30 ? 37.5 : 40, reps: 12, rir: 4, em: sessaoEm + 120000 },
    ])
  }
})
afterEach(async () => {
  cleanup()
  await Promise.all(db.tables.map((t) => t.clear()))
  window.location.hash = ''
  vi.useRealTimers()
})

describe('progressão e histórico', () => {
  it('não sugere subir quando a carga mudou entre as duas últimas vezes', async () => {
    window.location.hash = '#/treino'
    render(<App />)
    fireEvent.click(await screen.findByText('Full Body A'))
    fireEvent.click(screen.getByText('Começar este treino'))
    await screen.findByText(/Última vez: 40 kg × 12/)
    expect(screen.queryByText(/Subir para/)).toBeNull()
  })

  it('sugere +2,5 kg no leg press e aplica nas séries', async () => {
    // a primeira segunda também foi com 40 kg
    await db.series.toCollection().modify({ cargaKg: 40 })
    window.location.hash = '#/treino'
    render(<App />)
    fireEvent.click(await screen.findByText('Full Body A'))
    fireEvent.click(screen.getByText('Começar este treino'))
    await screen.findByText('💡 Subir para 42,5 kg')
    fireEvent.click(screen.getByText('Usar a sugestão'))
    await waitFor(() => expect(screen.getAllByText('42,5')).toHaveLength(2))
    fireEvent.click(screen.getAllByText('✓ Feita')[0])
    await waitFor(async () => expect((await db.series.toArray()).find((s) => s.cargaKg === 42.5)).toMatchObject({ reps: 10 }))
  })

  it('mostra os recordes e o histórico do exercício', async () => {
    window.location.hash = '#/historico'
    render(<App />)
    fireEvent.click(await screen.findByText('Leg press'))
    await screen.findByText('Recordes')
    expect(screen.getByText('40 kg')).toBeTruthy()
    expect(screen.getByText('07/12/2026')).toBeTruthy()
    expect(screen.getByText('40 kg × 12 (RIR 3) · 40 kg × 12 (RIR 4)')).toBeTruthy()
  })

  it('lista os treinos concluídos', async () => {
    window.location.hash = '#/historico?aba=treinos'
    render(<App />)
    expect(await screen.findAllByText('Full Body A')).toHaveLength(2)
    expect(screen.getByText('07/12/2026 · 30 min')).toBeTruthy()
  })

  it('avisa quantos dias faltam para as tendências', async () => {
    window.location.hash = '#/evolucao'
    render(<App />)
    await screen.findByText('Tendências')
    expect(await screen.findByText(/As tendências aparecem com 14 dias registrados/)).toBeTruthy()
  })
})
