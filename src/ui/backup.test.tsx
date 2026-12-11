import 'fake-indexeddb/auto'
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { db } from '../db/db'
import { lerBackup } from '../domain/backup'
import { salvarOnboarding } from '../domain/onboarding'

let baixados: { nome: string; blob: Blob }[] = []

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 11, 10, 0))
  baixados = []
  let ultimo: Blob | undefined
  URL.createObjectURL = vi.fn((b: Blob) => {
    ultimo = b
    return 'blob:x'
  }) as typeof URL.createObjectURL
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    baixados.push({ nome: this.download, blob: ultimo! })
  })
  await salvarOnboarding(db, {
    pesoKg: 82, alturaCm: 178, cinturaCm: 96, nivel: 'caminha30', limitacoes: [],
    horaTreino: '05:00', treinoEmJejum: true, horaCafe: '07:00',
  })
})
afterEach(async () => {
  cleanup()
  await Promise.all(db.tables.map((t) => t.clear()))
  window.location.hash = ''
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('backup na tela Mais', () => {
  it('baixa o backup e depois restaura num app com outros dados', async () => {
    await db.pesos.add({ data: '2026-12-10', em: new Date(2026, 11, 10, 6).getTime(), kg: 81.2 })
    window.location.hash = '#/mais'
    render(<App />)
    await screen.findByText('Você ainda não fez backup. Os dados ficam só neste celular: se limpar o navegador ou trocar de aparelho, eles se perdem.')
    fireEvent.click(screen.getByText('Baixar backup completo'))
    await screen.findByText(/Backup salvo como treino-backup-2026-12-11\.json/)
    await screen.findByText('Último backup em 11/12/2026.')
    const texto = await baixados[0].blob.text()
    expect(lerBackup(texto).contagem.find((c) => c.nome === 'pesos')?.qtd).toBe(2)

    // muda os dados e restaura
    await db.pesos.clear()
    await db.pesos.add({ data: '2026-12-11', em: 1, kg: 99 })
    const arquivo = new File([texto], 'treino-backup-2026-12-11.json', { type: 'application/json' })
    fireEvent.change(screen.getByLabelText('Arquivo de backup'), { target: { files: [arquivo] } })
    await screen.findByText('Backup de 11/12/2026')
    expect(screen.getByText('2 pesos')).toBeTruthy()
    fireEvent.click(screen.getByText('Restaurar agora'))
    await screen.findByText('Backup restaurado. Seus dados já estão no app.')
    const pesos = await db.pesos.toArray()
    expect(pesos.map((p) => p.kg).sort()).toEqual([81.2, 82])
  })

  it('avisa quando o arquivo não é backup', async () => {
    window.location.hash = '#/mais'
    render(<App />)
    const input = await screen.findByLabelText('Arquivo de backup')
    fireEvent.change(input, { target: { files: [new File(['olá'], 'nota.json')] } })
    await screen.findByText('Este arquivo não é um backup do app (não é um JSON válido).')
    expect(screen.queryByText('Restaurar agora')).toBeNull()
  })

  it('exporta o CSV do peso', async () => {
    window.location.hash = '#/mais'
    render(<App />)
    fireEvent.click(await screen.findByText('Peso'))
    await waitFor(() => expect(baixados).toHaveLength(1))
    expect(baixados[0].nome).toBe('peso-2026-12-11.csv')
    expect(await baixados[0].blob.text()).toContain('Data;Hora;Peso (kg)')
  })

  it('lembra do backup no painel depois da primeira semana', async () => {
    await db.perfil.update('eu', { inicioPlano: '2026-12-01' })
    window.location.hash = '#/'
    render(<App />)
    await screen.findByText(/Você ainda não fez backup/)
    cleanup()
    await db.config.update('config', { ultimoBackupEm: new Date(2026, 11, 5).getTime() })
    render(<App />)
    await screen.findByText('Seu dia')
    expect(screen.queryByText(/backup/i)).toBeNull()
  })
})

describe('editar o plano', () => {
  it('muda séries, ordem e exercícios e salva', async () => {
    window.location.hash = '#/treino/editar/full-a'
    render(<App />)
    const series = await screen.findByLabelText('Séries de Leg press')
    fireEvent.change(series, { target: { value: '3' } })
    fireEvent.click(screen.getByLabelText('Descer Leg press'))
    fireEvent.click(screen.getByLabelText('Tirar Prancha'))
    fireEvent.change(screen.getByLabelText('Exercício para adicionar'), { target: { value: 'rosca-direta' } })
    fireEvent.click(screen.getByText('Adicionar'))
    fireEvent.change(screen.getByLabelText('Nome do treino'), { target: { value: 'Full A' } })
    fireEvent.click(screen.getByText('Salvar treino'))
    await waitFor(async () => expect((await db.modelos.get('full-a'))?.nome).toBe('Full A'))
    const a = (await db.modelos.get('full-a'))!
    expect(a.itens[1]).toMatchObject({ exercicioId: 'leg-press', series: 3 })
    expect(a.itens.some((i) => i.exercicioId === 'prancha')).toBe(false)
    expect(a.itens.at(-1)).toMatchObject({ exercicioId: 'rosca-direta', series: 2, alvoMin: 10, alvoMax: 12 })
  })

  it('não deixa dois treinos no mesmo dia', async () => {
    window.location.hash = '#/treino/editar/full-a'
    render(<App />)
    fireEvent.click(await screen.findByLabelText('quarta'))
    fireEvent.click(screen.getByText('Salvar treino'))
    await screen.findByText('Quarta já tem o treino Full Body B. Mude o dia de um dos dois.')
    expect((await db.modelos.get('full-a'))?.diaSemana).toBe(1)
  })
})
