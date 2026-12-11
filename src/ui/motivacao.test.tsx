import 'fake-indexeddb/auto'
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { db } from '../db/db'
import { somarDias } from '../domain/datas'
import { salvarOnboarding } from '../domain/onboarding'

const h = (data: string, hh: number, mm = 0) => {
  const [a, m, d] = data.split('-').map(Number)
  return new Date(a, m - 1, d, hh, mm).getTime()
}

async function treino(data: string, modeloId = 'full-a') {
  await db.sessoes.add({ data, em: h(data, 5), fimEm: h(data, 5, 30), modeloId, tipo: 'musculacao', semanaCiclo: 1, status: 'concluida' })
}

function iniciar(hh: number, mm = 0) {
  // sexta, 11/12/2026
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 11, hh, mm))
}

beforeEach(async () => {
  iniciar(10)
  await salvarOnboarding(db, {
    pesoKg: 82, alturaCm: 178, cinturaCm: 96, nivel: 'caminha30', limitacoes: [],
    horaTreino: '05:00', treinoEmJejum: true, horaCafe: '07:00',
  })
  await db.perfil.update('eu', { inicioPlano: '2026-11-16' })
})
afterEach(async () => {
  cleanup()
  await Promise.all(db.tables.map((t) => t.clear()))
  window.location.hash = ''
  vi.useRealTimers()
})

describe('conquistas', () => {
  it('comemora a conquista nova no painel e lista as próximas', async () => {
    for (let i = 0; i < 10; i++) await treino(somarDias('2026-11-16', i))
    window.location.hash = '#/'
    render(<App />)
    await screen.findByText(/conquistas novas!/)
    expect(screen.getByText(/10 treinos/)).toBeTruthy()
    expect((await db.conquistas.get('treinos-10'))?.vista).toBe(false)

    fireEvent.click(screen.getByText('Valeu!'))
    await waitFor(() => expect(screen.queryByText('Valeu!')).toBeNull())
    expect((await db.conquistas.get('treinos-10'))?.vista).toBe(true)

    window.location.hash = '#/conquistas'
    await screen.findByText('Próximas')
    const feitas = screen.getByLabelText('Conquistadas')
    expect(feitas.textContent).toContain('10 treinos')
    expect(feitas.textContent).toContain('Primeiro treino')
    expect(screen.getByLabelText('Próximas conquistas').textContent).toContain('10/25 treinos')
  })
})

describe('lembretes', () => {
  it('monta os links do Google Agenda e muda a hora do treino', async () => {
    window.location.hash = '#/mais'
    render(<App />)
    const link = await screen.findByText('Treino às 04:45')
    expect(link.getAttribute('href')).toContain('https://calendar.google.com/calendar/render?')
    expect(screen.getByText('Água às 20:00')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Hora do aviso de treino'), { target: { value: '04:30' } })
    fireEvent.change(screen.getByLabelText('A cada'), { target: { value: '3' } })
    fireEvent.click(screen.getByText('Salvar horários'))
    await screen.findByText('Treino às 04:30')
    expect(screen.queryByText('Água às 10:00')).toBeNull()
    expect(screen.getByText('Água às 11:00')).toBeTruthy()
    expect((await db.config.get('config'))?.lembretes).toMatchObject({ treinoHora: '04:30', aguaACadaH: 3 })
  })

  it('avisa no painel quando passou do intervalo sem água', async () => {
    cleanup()
    iniciar(13, 30)
    await db.agua.add({ data: '2026-12-11', em: h('2026-12-11', 10, 0), ml: 500 })
    window.location.hash = '#/'
    render(<App />)
    await screen.findByText(/Faz mais de 3 horas desde o último copo de água/)
  })
})

describe('fim do ciclo', () => {
  it('depois de 8 semanas oferece um novo ciclo com 3 séries nos prioritários', async () => {
    await db.perfil.update('eu', { inicioPlano: '2026-10-05' })
    window.location.hash = '#/'
    render(<App />)
    await screen.findByText('Você completou as 8 semanas!')
    fireEvent.click(screen.getByText('Começar novo ciclo'))
    await screen.findByText('Ciclo 2 · Semana 1 de 8')
    expect(screen.queryByText('Você completou as 8 semanas!')).toBeNull()
    const a = await db.modelos.get('full-a')
    expect(a?.itens.filter((i) => i.prioritario).map((i) => i.series)).toEqual([3, 3, 3, 3])
  })
})
