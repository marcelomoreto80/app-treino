import type { BancoApp } from '../db/db'
import type { AtalhoAlimento, Bioimpedancia, DataChave, FotoProgresso, Refeicao, RegistroMedidas } from '../db/tipos'
import { ATALHOS_SEED, ehPosTreino } from './alimentacao'
import { chaveData } from './datas'
import { validarBio } from './evolucao'

// ---------- Água ----------

export async function registrarAgua(banco: BancoApp, ml: number, agora = new Date()) {
  if (!(ml > 0 && ml <= 3000)) throw new Error('Quantidade de água inválida.')
  return banco.agua.add({ data: chaveData(agora), em: agora.getTime(), ml })
}

/** Desfaz o último registro de água do dia. */
export async function desfazerUltimaAgua(banco: BancoApp, data: DataChave) {
  const registros = await banco.agua.where('data').equals(data).sortBy('em')
  const ultimo = registros[registros.length - 1]
  if (ultimo?.id) await banco.agua.delete(ultimo.id)
  return ultimo
}

// ---------- Refeições ----------

export type NovaRefeicao = Omit<Refeicao, 'id' | 'data' | 'posTreino'>

/** Salva a refeição; marca como pós-treino se vier até 3 h depois de um treino concluído no dia. */
export async function salvarRefeicao(banco: BancoApp, refeicao: NovaRefeicao, id?: number, atalhosUsados: number[] = []) {
  if (refeicao.proteinaG < 0 || refeicao.proteinaG > 300) throw new Error('Confira a proteína (0 a 300 g).')
  if (!refeicao.descricao.trim() && refeicao.proteinaG === 0 && !refeicao.foto)
    throw new Error('Descreva a refeição, informe a proteína ou tire uma foto.')
  const data = chaveData(new Date(refeicao.em))
  return banco.transaction('rw', [banco.refeicoes, banco.sessoes, banco.atalhos], async () => {
    const sessoes = await banco.sessoes.where('data').equals(data).toArray()
    const completa: Refeicao = {
      ...refeicao,
      descricao: refeicao.descricao.trim(),
      data,
      posTreino: ehPosTreino(refeicao.em, sessoes),
    }
    for (const a of atalhosUsados) {
      const atalho = await banco.atalhos.get(a)
      if (atalho) await banco.atalhos.update(a, { usos: atalho.usos + 1 })
    }
    if (id) {
      await banco.refeicoes.put({ ...completa, id })
      return id
    }
    return (await banco.refeicoes.add(completa)) as number
  })
}

export async function apagarRefeicao(banco: BancoApp, id: number) {
  await banco.refeicoes.delete(id)
}

// ---------- Atalhos ----------

export async function garantirAtalhos(banco: BancoApp) {
  if ((await banco.atalhos.count()) === 0) await banco.atalhos.bulkAdd(ATALHOS_SEED)
}

export async function salvarAtalho(banco: BancoApp, atalho: Omit<AtalhoAlimento, 'id' | 'usos'>) {
  const nome = atalho.nome.trim()
  if (!nome) throw new Error('Dê um nome ao atalho.')
  if (!(atalho.proteinaG >= 0 && atalho.proteinaG <= 200)) throw new Error('Confira a proteína (0 a 200 g).')
  return banco.atalhos.add({ ...atalho, nome, usos: 0 })
}

export async function apagarAtalho(banco: BancoApp, id: number) {
  await banco.atalhos.delete(id)
}

// ---------- Peso e medidas ----------

export async function registrarPeso(banco: BancoApp, kg: number, agora = new Date()) {
  if (!(kg >= 35 && kg <= 250)) throw new Error('Confira o peso (35 a 250 kg).')
  return banco.pesos.add({ data: chaveData(agora), em: agora.getTime(), kg })
}

export async function registrarMedidas(
  banco: BancoApp,
  medidas: Omit<RegistroMedidas, 'id' | 'data' | 'em'>,
  agora = new Date(),
) {
  const valores = Object.values(medidas).filter((v) => v !== undefined) as number[]
  if (valores.length === 0) throw new Error('Informe ao menos uma medida.')
  if (valores.some((v) => !(v >= 10 && v <= 250))) throw new Error('Confira as medidas (10 a 250 cm).')
  return banco.medidas.add({ ...medidas, data: chaveData(agora), em: agora.getTime() })
}

// ---------- Dia justificado ----------

/** Marca um dia (até hoje) como justificado: não quebra a sequência. */
export async function justificarDia(banco: BancoApp, data: DataChave, motivo: string, hoje: DataChave) {
  if (data > hoje) throw new Error('Só dá para justificar hoje ou dias passados.')
  const texto = motivo.trim()
  if (!texto) throw new Error('Escreva o motivo, por exemplo "gripe" ou "viagem".')
  await banco.justificados.put({ data, motivo: texto })
}

export async function removerJustificativa(banco: BancoApp, data: DataChave) {
  await banco.justificados.delete(data)
}

// ---------- Evolução corporal ----------

export async function apagarPeso(banco: BancoApp, id: number) {
  await banco.pesos.delete(id)
}

export async function apagarMedidas(banco: BancoApp, id: number) {
  await banco.medidas.delete(id)
}

export async function registrarBio(
  banco: BancoApp,
  bio: Omit<Bioimpedancia, 'id' | 'data' | 'em'>,
  agora = new Date(),
) {
  const erro = validarBio(bio)
  if (erro) throw new Error(erro)
  return banco.bio.add({ ...bio, data: chaveData(agora), em: agora.getTime() })
}

export async function apagarBio(banco: BancoApp, id: number) {
  await banco.bio.delete(id)
}

/** A foto fica só no aparelho, dentro do banco local do app. */
export async function salvarFoto(banco: BancoApp, pose: FotoProgresso['pose'], imagem: Blob, agora = new Date()) {
  if (imagem.size === 0) throw new Error('A foto veio vazia. Tente de novo.')
  return banco.fotos.add({ data: chaveData(agora), em: agora.getTime(), pose, imagem })
}

export async function apagarFoto(banco: BancoApp, id: number) {
  await banco.fotos.delete(id)
}
