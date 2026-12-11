import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { criarBanco, type BancoApp } from '../db/db'
import { justificarDia, removerJustificativa } from './acoesRegistro'
import { linhaDoTempo } from './linhaDoTempo'
import { MODELOS_SEED } from './seed'

const h = (hhmm: string) => {
  const [a, b] = hhmm.split(':').map(Number)
  return new Date(2026, 11, 11, a, b).getTime()
}
const data = '2026-12-11'

describe('linha do tempo do dia', () => {
  it('põe treino, água, refeições, peso e medidas em ordem de horário', () => {
    const eventos = linhaDoTempo({
      modelos: MODELOS_SEED,
      sessoes: [{ id: 1, data, em: h('05:02'), fimEm: h('05:34'), modeloId: 'full-c', tipo: 'musculacao', semanaCiclo: 1, status: 'concluida' }],
      agua: [
        { data, em: h('06:00'), ml: 250 },
        { data, em: h('06:20'), ml: 250 },
        { data, em: h('10:00'), ml: 500 },
      ],
      refeicoes: [{ id: 7, data, em: h('07:00'), tipo: 'cafe', descricao: 'Ovos', proteinaG: 30, posTreino: true, dentroDoPlano: true }],
      pesos: [{ data, em: h('04:50'), kg: 82.4 }],
      medidas: [{ data, em: h('04:52'), cinturaCm: 95 }],
    })
    expect(eventos.map((e) => e.titulo)).toEqual([
      'Peso 82,4 kg', 'Medidas', 'Full Body C', 'Água +500 ml', 'Café da manhã: Ovos', 'Água +500 ml',
    ])
    expect(eventos[2].detalhe).toBe('concluído em 32 min')
    expect(eventos[3].detalhe).toBe('2 registros')
    expect(eventos[4]).toMatchObject({ detalhe: '30 g de proteína · pós-treino · 👍', link: '/comida/7' })
    expect(eventos[1].detalhe).toBe('cintura 95 cm')
  })

  it('dia vazio não tem eventos', () => {
    expect(linhaDoTempo({ modelos: [], sessoes: [], agua: [], refeicoes: [], pesos: [], medidas: [] })).toEqual([])
  })
})

describe('justificar dia', () => {
  let banco: BancoApp
  beforeEach(() => {
    banco = criarBanco(`just-${Math.random()}`)
  })
  afterEach(async () => {
    await banco.delete()
  })

  it('salva e remove a justificativa', async () => {
    await justificarDia(banco, '2026-12-09', ' Gripe ', '2026-12-11')
    expect(await banco.justificados.get('2026-12-09')).toEqual({ data: '2026-12-09', motivo: 'Gripe' })
    await removerJustificativa(banco, '2026-12-09')
    expect(await banco.justificados.count()).toBe(0)
  })

  it('não justifica dia futuro nem sem motivo', async () => {
    await expect(justificarDia(banco, '2026-12-14', 'Viagem', '2026-12-11')).rejects.toThrow(/passados/)
    await expect(justificarDia(banco, '2026-12-10', '  ', '2026-12-11')).rejects.toThrow(/motivo/)
  })
})
