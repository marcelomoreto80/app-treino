// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../App'
import { db } from '../db/db'
import { salvarOnboarding } from '../domain/onboarding'

beforeEach(async () => {
  await salvarOnboarding(db, {
    pesoKg: 82, alturaCm: 178, cinturaCm: 96, nivel: 'caminha30', limitacoes: [],
    horaTreino: '05:00', treinoEmJejum: true, horaCafe: '07:00',
  })
  window.location.hash = '#/comida'
})
afterEach(async () => {
  cleanup()
  await Promise.all(db.tables.map((t) => t.clear()))
  window.location.hash = ''
})

describe('água e alimentação', () => {
  it('soma 250 ml de água e desfaz', async () => {
    render(<App />)
    fireEvent.click(await screen.findByText('+250'))
    await screen.findByText('0,25 L')
    expect((await db.agua.toArray()).map((a) => a.ml)).toEqual([250])
    fireEvent.click(screen.getByText('Desfazer'))
    await waitFor(async () => expect(await db.agua.count()).toBe(0))
  })

  it('registra uma refeição somando dois atalhos', async () => {
    render(<App />)
    fireEvent.click(await screen.findByText('+ Refeição'))
    fireEvent.click(await screen.findByText(/Whey 1 scoop/))
    fireEvent.click(screen.getByText(/Frango 150 g/))
    expect((screen.getByLabelText('Proteína') as HTMLInputElement).value).toBe('69')
    fireEvent.click(screen.getByText('👍 No plano'))
    fireEvent.click(screen.getByText('Salvar'))

    await screen.findByText('Whey 1 scoop, Frango 150 g')
    const [r] = await db.refeicoes.toArray()
    expect(r).toMatchObject({ proteinaG: 69, dentroDoPlano: true, descricao: 'Whey 1 scoop, Frango 150 g' })
    const whey = await db.atalhos.where('nome').equals('Whey 1 scoop').first()
    expect(whey?.usos).toBe(1)
  })

  it('não salva refeição vazia', async () => {
    render(<App />)
    fireEvent.click(await screen.findByText('+ Refeição'))
    fireEvent.click(await screen.findByText('Salvar'))
    await screen.findByText(/Descreva a refeição/)
    expect(await db.refeicoes.count()).toBe(0)
  })

  it('o botão + registra o peso', async () => {
    render(<App />)
    fireEvent.click(await screen.findByLabelText('Registrar'))
    fireEvent.click(screen.getByText('Peso'))
    fireEvent.change(screen.getByLabelText('Peso de hoje'), { target: { value: '81,4' } })
    fireEvent.click(screen.getByText('Salvar peso'))
    await waitFor(async () => expect((await db.pesos.toArray()).map((p) => p.kg)).toContain(81.4))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})
