import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { criarBanco } from '../db/db'
import { gerarBackup, lerBackup, nomeArquivoBackup, restaurarBackup } from './backup'
import { csvMedidas, csvPeso, csvTreinos } from './csv'
import { salvarOnboarding } from './onboarding'
import { itemPadrao, moverItem, novoExercicio, salvarModelo, validarModelo } from './plano'

const ONBOARDING = {
  pesoKg: 82, alturaCm: 178, cinturaCm: 96, nivel: 'caminha30' as const, limitacoes: [],
  horaTreino: '05:00', treinoEmJejum: true, horaCafe: '07:00',
}

describe('backup', () => {
  it('guarda tudo, inclusive as fotos, e restaura igual em outro aparelho', async () => {
    const origem = criarBanco('backup-origem')
    await salvarOnboarding(origem, ONBOARDING)
    const sessaoId = (await origem.sessoes.add({ data: '2026-12-07', em: 1, modeloId: 'full-a', tipo: 'musculacao', semanaCiclo: 1, status: 'concluida' })) as number
    await origem.series.add({ sessaoId, exercicioId: 'leg-press', ordem: 0, cargaKg: 80, reps: 12, rir: 3, em: 2 })
    await origem.pesos.add({ data: '2026-12-07', em: 3, kg: 81.6 })
    const bytes = new Uint8Array([255, 216, 255, 1, 2, 3, 250])
    await origem.fotos.add({ data: '2026-12-07', em: 4, pose: 'frente', imagem: new Blob([bytes], { type: 'image/jpeg' }) })
    await origem.conquistas.add({ id: 'treinos-1', em: 5, vista: true })

    const texto = await gerarBackup(origem, new Date('2026-12-11T12:00:00Z'))
    const lido = lerBackup(texto)
    expect(lido.criadoEm.toISOString()).toBe('2026-12-11T12:00:00.000Z')
    expect(lido.contagem.find((c) => c.nome === 'fotos')?.qtd).toBe(1)
    expect(lido.contagem.find((c) => c.nome === 'treinos feitos')?.qtd).toBe(1)

    const destino = criarBanco('backup-destino')
    await destino.pesos.add({ data: '2020-01-01', em: 9, kg: 100 }) // dado antigo some
    await restaurarBackup(destino, lido)
    expect(await destino.pesos.toArray()).toEqual(await origem.pesos.toArray())
    expect((await destino.pesos.toArray()).some((p) => p.kg === 100)).toBe(false)
    expect((await destino.series.toArray())[0]).toMatchObject({ sessaoId, cargaKg: 80, rir: 3 })
    expect((await destino.perfil.get('eu'))?.cinturaInicialCm).toBe(96)
    expect(await destino.modelos.count()).toBe(5)
    const foto = (await destino.fotos.toArray())[0]
    expect(foto.imagem.type).toBe('image/jpeg')
    expect(new Uint8Array(await foto.imagem.arrayBuffer())).toEqual(bytes)
    origem.close()
    destino.close()
  })

  it('recusa arquivos que não são backup', () => {
    expect(() => lerBackup('oi')).toThrow('não é um JSON válido')
    expect(() => lerBackup('{"a":1}')).toThrow('não é um backup do app')
    expect(() => lerBackup(JSON.stringify({ formato: 'app-treino-backup', versao: 99, tabelas: {} }))).toThrow('versão mais nova')
    expect(() => lerBackup(JSON.stringify({ formato: 'app-treino-backup', versao: 1, tabelas: { perfil: [] } }))).toThrow('não tem o perfil')
  })

  it('nome do arquivo com a data', () => {
    expect(nomeArquivoBackup(new Date(2026, 11, 11, 20))).toBe('treino-backup-2026-12-11.json')
  })
})

describe('csv', () => {
  it('treinos com vírgula decimal, ponto e vírgula e BOM', () => {
    const csv = csvTreinos(
      [
        { id: 1, data: '2026-12-07', em: 1, modeloId: 'full-a', tipo: 'musculacao', semanaCiclo: 1, status: 'concluida' },
        { id: 2, data: '2026-12-08', em: 2, modeloId: 'full-a', tipo: 'musculacao', semanaCiclo: 1, status: 'abandonada' },
      ],
      [
        { sessaoId: 1, exercicioId: 'supino', ordem: 0, cargaKg: 22.5, reps: 10, rir: 3, em: 1 },
        { sessaoId: 1, exercicioId: 'prancha', ordem: 0, cargaKg: 0, reps: 30, em: 2 },
        { sessaoId: 2, exercicioId: 'supino', ordem: 0, cargaKg: 25, reps: 8, em: 3 },
      ],
      new Map([['full-a', { nome: 'Full Body A' } as never]]),
      new Map([
        ['supino', { nome: 'Supino; máquina', medida: 'reps' } as never],
        ['prancha', { nome: 'Prancha', medida: 'segundos' } as never],
      ]),
    )
    const linhas = csv.split('\r\n')
    expect(linhas[0]).toBe('﻿Data;Treino;Exercício;Série;Carga (kg);Reps;Tempo (s);RIR')
    expect(linhas).toContain('07/12/2026;Full Body A;"Supino; máquina";1;22,5;10;;3')
    expect(linhas).toContain('07/12/2026;Full Body A;Prancha;1;;;30;')
    expect(linhas.filter(Boolean)).toHaveLength(3)
  })

  it('peso e medidas', () => {
    const em = new Date(2026, 11, 7, 6, 5).getTime()
    expect(csvPeso([{ data: '2026-12-07', em, kg: 81.6 }]).split('\r\n')[1]).toBe('07/12/2026;06:05;81,6')
    expect(csvMedidas([{ data: '2026-12-07', em, cinturaCm: 95.5, bracoCm: 35 }]).split('\r\n')[1]).toBe('07/12/2026;95,5;;;;35;')
  })
})

describe('plano editável', () => {
  const modelo = {
    id: 'full-a', nome: 'Full Body A', tipo: 'musculacao' as const, diaSemana: 1, aquecimentoMin: 4, desaceleracaoMin: 3,
    itens: [itemPadrao({ id: 'leg-press', medida: 'reps' }), itemPadrao({ id: 'prancha', medida: 'segundos' })], etapas: [],
  }

  it('confere dia repetido, séries e faixa', () => {
    const outro = { ...modelo, id: 'full-b', nome: 'Full Body B', diaSemana: 3 }
    expect(validarModelo(modelo, [modelo, outro])).toBeUndefined()
    expect(validarModelo({ ...modelo, diaSemana: 3 }, [modelo, outro])).toBe('Quarta já tem o treino Full Body B. Mude o dia de um dos dois.')
    expect(validarModelo({ ...modelo, itens: [{ ...modelo.itens[0], series: 0 }] }, [])).toBe('As séries vão de 1 a 6.')
    expect(validarModelo({ ...modelo, itens: [{ ...modelo.itens[0], alvoMin: 14, alvoMax: 12 }] }, [])).toMatch('faixa')
    expect(validarModelo({ ...modelo, itens: [] }, [])).toBe('Coloque pelo menos um exercício.')
    expect(modelo.itens[1]).toMatchObject({ alvoMin: 30, alvoMax: 30 })
  })

  it('esteira precisa de etapas válidas', () => {
    const esteira = { ...modelo, tipo: 'esteira' as const, itens: [], etapas: [{ nome: 'Trote', segundos: 10, intensidade: 'trote' as const }] }
    expect(validarModelo(esteira, [])).toBe('Cada etapa vai de 0,5 a 60 minutos.')
  })

  it('move itens', () => {
    expect(moverItem(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b'])
    expect(moverItem(['a', 'b'], 0, -1)).toEqual(['a', 'b'])
  })

  it('salva o treino editado e cadastra exercício novo', async () => {
    const banco = criarBanco('plano-teste')
    await salvarOnboarding(banco, ONBOARDING)
    const ex = await novoExercicio(banco, { nome: 'Remada curvada', grupo: 'Costas', medida: 'reps' })
    expect(ex.id).toBe('remada-curvada')
    await expect(novoExercicio(banco, { nome: 'remada curvada', grupo: '', medida: 'reps' })).rejects.toThrow('Já existe')
    const a = (await banco.modelos.get('full-a'))!
    await salvarModelo(banco, { ...a, nome: ' Full A ', itens: [...a.itens, itemPadrao(ex)] })
    const salvo = await banco.modelos.get('full-a')
    expect(salvo?.nome).toBe('Full A')
    expect(salvo?.itens.at(-1)).toMatchObject({ exercicioId: 'remada-curvada', series: 2 })
    await expect(salvarModelo(banco, { ...a, diaSemana: 3 })).rejects.toThrow('já tem o treino')
    banco.close()
  })
})
