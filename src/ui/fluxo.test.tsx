// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import App from '../App'
import { db } from '../db/db'

afterEach(async () => {
  cleanup()
  await Promise.all(db.tables.map((t) => t.clear()))
})

function preencher(rotulo: string, valor: string) {
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } })
}

describe('primeiro acesso', () => {
  it('passa pelo onboarding e chega na tela Hoje', async () => {
    render(<App />)
    await screen.findByText('Seu corpo')
    preencher('Peso', '82,5')
    preencher('Altura', '178')
    preencher('Cintura (na altura do umbigo)', '96')
    fireEvent.click(screen.getByText('Continuar'))

    await screen.findByText('Condicionamento')
    fireEvent.click(screen.getByText('Joelho'))
    fireEvent.click(screen.getByText('Continuar'))

    await screen.findByText('Sua manhã')
    fireEvent.click(screen.getByText('Continuar'))

    await screen.findByText('Metas')
    expect((screen.getAllByLabelText('Proteína', { exact: false })[0] as HTMLInputElement).value).toBe('130')
    fireEvent.click(screen.getByText(/Começar/))

    await waitFor(() => expect(screen.getByText('Treino de hoje')).toBeTruthy())
    expect(screen.getByText('Esta semana')).toBeTruthy()
    expect((await db.perfil.get('eu'))?.limitacoes).toEqual(['joelho'])
  })

  it('mostra erro quando o peso não faz sentido', async () => {
    render(<App />)
    await screen.findByText('Seu corpo')
    preencher('Peso', '8')
    fireEvent.click(screen.getByText('Continuar'))
    expect(await screen.findByText(/Confira o peso/)).toBeTruthy()
  })
})
