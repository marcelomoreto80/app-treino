// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../App'
import { db } from '../db/db'
import { salvarOnboarding } from '../domain/onboarding'

beforeEach(async () => {
  await salvarOnboarding(db, {
    pesoKg: 82, alturaCm: 178, cinturaCm: 96, nivel: 'caminha30', limitacoes: ['joelho'],
    horaTreino: '05:00', treinoEmJejum: true, horaCafe: '07:00',
  })
  window.location.hash = '#/treino'
})
afterEach(async () => {
  cleanup()
  await Promise.all(db.tables.map((t) => t.clear()))
  window.location.hash = ''
})

describe('treino em andamento', () => {
  it('começa o Full Body A, marca uma série, descansa e encerra com resumo', async () => {
    render(<App />)
    fireEvent.click(await screen.findByText('Full Body A'))
    fireEvent.click(screen.getByText('Começar este treino'))

    await screen.findByText('Encerrar treino')
    // o primeiro exercício abre sozinho, com carga 0 e 12 reps (sem histórico)
    expect(screen.getByText('Leg press')).toBeTruthy()
    expect(screen.getByText(/Pode incomodar: joelho/)).toBeTruthy()
    fireEvent.click((await screen.findAllByText('+'))[0]) // +2,5 kg
    fireEvent.click(screen.getAllByText('✓ Feita')[0])

    await screen.findByText('Descanso')
    const serie = await waitFor(async () => {
      const s = await db.series.toArray()
      expect(s).toHaveLength(1)
      return s[0]
    })
    expect(serie).toMatchObject({ exercicioId: 'leg-press', cargaKg: 2.5, reps: 12, ordem: 0 })
    expect((await db.sessoes.toArray())[0].descansoAte).toBeGreaterThan(Date.now() + 50_000) // 60 s no leg press

    fireEvent.click(screen.getByRole('button', { name: /Pular\s*descanso/ }))
    await waitFor(() => expect(screen.queryByText('Descanso')).toBeNull())
    fireEvent.click(screen.getByText('Encerrar treino'))
    fireEvent.click(await screen.findByText('Encerrar'))
    await screen.findByText('Treino registrado')
    expect(screen.getByText('1/12')).toBeTruthy()
    expect((await db.sessoes.toArray())[0].status).toBe('concluida')
  })

  it('troca um exercício por uma alternativa', async () => {
    render(<App />)
    fireEvent.click(await screen.findByText('Full Body A'))
    fireEvent.click(screen.getByText('Começar este treino'))
    await screen.findByText('Encerrar treino')
    fireEvent.click(screen.getByText('Trocar exercício'))
    fireEvent.click(screen.getByText('Agachamento goblet'))
    await screen.findByText(/no lugar de Leg press/)
    expect((await db.sessoes.toArray())[0].trocas).toEqual({ 'leg-press': 'agachamento-goblet' })
  })

  it('guia a esteira por etapas', async () => {
    render(<App />)
    fireEvent.click(await screen.findByText('Esteira: aeróbico contínuo'))
    fireEvent.click(screen.getByText('Começar este treino'))
    await screen.findByText('Etapa 1 de 3')
    fireEvent.click(screen.getByText('▶ Começar'))
    await screen.findByText('⏸ Pausar')
    fireEvent.click(screen.getByText('Próxima ⏭'))
    await screen.findByText('Etapa 2 de 3')
    expect(screen.getAllByText('Caminhada rápida').length).toBeGreaterThan(0)
    fireEvent.click(screen.getAllByText('+')[0]) // velocidade
    await waitFor(async () => expect((await db.sessoes.toArray())[0].ajustesEtapas?.[1]?.velocidadeKmh).toBe(5.5))
  })
})
