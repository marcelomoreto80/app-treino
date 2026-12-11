import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { criarBanco, type BancoApp } from '../db/db'
import {
  apagarAtalho, desfazerUltimaAgua, garantirAtalhos, registrarAgua, registrarMedidas, registrarPeso,
  salvarAtalho, salvarRefeicao,
} from './acoesRegistro'
import {
  alimentacaoOk, avisosRefeicao, bateuMetaAgora, ehPosTreino, metasDoDia, sugerirTipoRefeicao,
  totalAgua, totalCalorias, totalProteina,
} from './alimentacao'
import { CONFIG_PADRAO, metasSugeridas } from './metas'
import { MODELOS_SEED } from './seed'

const perfil = { horaTreino: '05:00', horaCafe: '07:00', treinoEmJejum: true }
const metas = Object.fromEntries(metasSugeridas(82).map((m) => [m.tipo, m])) as never

describe('metas do dia', () => {
  it('usa a meta do tipo de dia planejado', () => {
    expect(metasDoDia('2026-12-07', MODELOS_SEED, CONFIG_PADRAO, metas).aguaMl).toBe(3350) // segunda
    expect(metasDoDia('2026-12-12', MODELOS_SEED, CONFIG_PADRAO, metas).aguaMl).toBe(2850) // sábado
    expect(metasDoDia('2026-12-25', MODELOS_SEED, CONFIG_PADRAO, metas).tipo).toBe('descanso') // Natal
  })
})

describe('água', () => {
  it('soma e detecta quando bateu a meta', () => {
    expect(totalAgua([{ ml: 250 }, { ml: 500 }])).toBe(750)
    expect(bateuMetaAgora(2800, 3050, 3000)).toBe(true)
    expect(bateuMetaAgora(3050, 3300, 3000)).toBe(false)
    expect(bateuMetaAgora(2000, 2250, 3000)).toBe(false)
  })
})

describe('alimentação ok', () => {
  const meta = { proteinaG: 130 }
  const regra = { alimentacaoOkSemForaDoPlano: true }
  it('precisa da proteína batida e nenhuma refeição fora do plano', () => {
    expect(alimentacaoOk([], meta, regra)).toBe(false)
    expect(alimentacaoOk([{ proteinaG: 80 }, { proteinaG: 50, dentroDoPlano: true }], meta, regra)).toBe(true)
    expect(alimentacaoOk([{ proteinaG: 80 }, { proteinaG: 49 }], meta, regra)).toBe(false)
    expect(alimentacaoOk([{ proteinaG: 140 }, { proteinaG: 0, dentroDoPlano: false }], meta, regra)).toBe(false)
  })
  it('a regra do fora do plano pode ser desligada', () => {
    expect(alimentacaoOk([{ proteinaG: 140, dentroDoPlano: false }], meta, { alimentacaoOkSemForaDoPlano: false })).toBe(true)
  })
  it('soma proteína e calorias', () => {
    expect(totalProteina([{ proteinaG: 12 }, { proteinaG: 24 }])).toBe(36)
    expect(totalCalorias([{ caloriasKcal: 140 }, {}])).toBe(140)
  })
})

describe('tipo de refeição e pós-treino', () => {
  it('sugere o tipo pelo horário', () => {
    expect(sugerirTipoRefeicao('07:00', perfil)).toBe('cafe')
    expect(sugerirTipoRefeicao('09:45', perfil)).toBe('cafe')
    expect(sugerirTipoRefeicao('12:30', perfil)).toBe('almoco')
    expect(sugerirTipoRefeicao('16:00', perfil)).toBe('lanche')
    expect(sugerirTipoRefeicao('20:00', perfil)).toBe('jantar')
    expect(sugerirTipoRefeicao('23:30', perfil)).toBe('extra')
  })

  it('conta como pós-treino até 3 h depois do fim do treino', () => {
    const fim = new Date(2026, 11, 7, 5, 30).getTime()
    const sessoes = [{ status: 'concluida' as const, fimEm: fim }]
    expect(ehPosTreino(new Date(2026, 11, 7, 7).getTime(), sessoes)).toBe(true)
    expect(ehPosTreino(new Date(2026, 11, 7, 9).getTime(), sessoes)).toBe(false)
    expect(ehPosTreino(new Date(2026, 11, 7, 5).getTime(), sessoes)).toBe(false)
    expect(ehPosTreino(new Date(2026, 11, 7, 7).getTime(), [{ status: 'andamento' as const }])).toBe(false)
  })

  it('em jejum: sem pré-treino, pós-treino no café', () => {
    expect(avisosRefeicao('musculacao', perfil, CONFIG_PADRAO, [])).toEqual([
      { tipo: 'pos', hora: '07:00', proteinaG: 30, registrada: false },
    ])
    expect(avisosRefeicao('esteira', perfil, CONFIG_PADRAO, [{ posTreino: true }])[0]).toMatchObject({ registrada: true })
    expect(avisosRefeicao('descanso', perfil, CONFIG_PADRAO, [])).toEqual([])
  })

  it('sem jejum: pré-treino 1 h antes', () => {
    const avisos = avisosRefeicao('musculacao', { ...perfil, treinoEmJejum: false, horaTreino: '06:30' }, CONFIG_PADRAO, [])
    expect(avisos[0]).toEqual({ tipo: 'pre', hora: '05:30' })
    expect(avisos[1]).toMatchObject({ tipo: 'pos', hora: '07:15' })
  })
})

describe('registros no banco', () => {
  let banco: BancoApp
  beforeEach(() => { banco = criarBanco(`teste-${Math.random()}`) })
  afterEach(async () => { await banco.delete() })

  it('água: registra e desfaz o último', async () => {
    await registrarAgua(banco, 250, new Date(2026, 11, 7, 8))
    await registrarAgua(banco, 500, new Date(2026, 11, 7, 9))
    expect((await desfazerUltimaAgua(banco, '2026-12-07'))?.ml).toBe(500)
    expect(totalAgua(await banco.agua.toArray())).toBe(250)
    await expect(registrarAgua(banco, 0)).rejects.toThrow()
  })

  it('refeição depois do treino vira pós-treino', async () => {
    await banco.sessoes.add({
      data: '2026-12-07', em: new Date(2026, 11, 7, 5).getTime(), fimEm: new Date(2026, 11, 7, 5, 32).getTime(),
      modeloId: 'full-a', tipo: 'musculacao', semanaCiclo: 1, status: 'concluida',
    })
    await garantirAtalhos(banco)
    const [ovos] = await banco.atalhos.toArray()
    const id = await salvarRefeicao(
      banco,
      { em: new Date(2026, 11, 7, 7, 5).getTime(), tipo: 'cafe', descricao: '2 ovos', proteinaG: 12, dentroDoPlano: true },
      undefined,
      [ovos.id!],
    )
    expect(await banco.refeicoes.get(id)).toMatchObject({ data: '2026-12-07', posTreino: true })
    expect((await banco.atalhos.get(ovos.id!))?.usos).toBe(1)
    await expect(
      salvarRefeicao(banco, { em: Date.now(), tipo: 'extra', descricao: ' ', proteinaG: 0 }),
    ).rejects.toThrow('Descreva')
  })

  it('atalhos: semeia uma vez, cria e apaga', async () => {
    await garantirAtalhos(banco)
    await garantirAtalhos(banco)
    expect(await banco.atalhos.count()).toBe(3)
    const id = await salvarAtalho(banco, { nome: ' Iogurte grego ', proteinaG: 10 })
    expect((await banco.atalhos.get(id))?.nome).toBe('Iogurte grego')
    await apagarAtalho(banco, id as number)
    expect(await banco.atalhos.count()).toBe(3)
  })

  it('peso e medidas validam os valores', async () => {
    await registrarPeso(banco, 81.7)
    await expect(registrarPeso(banco, 8)).rejects.toThrow()
    await registrarMedidas(banco, { cinturaCm: 95 })
    await expect(registrarMedidas(banco, {})).rejects.toThrow()
    expect(await banco.medidas.count()).toBe(1)
  })
})
