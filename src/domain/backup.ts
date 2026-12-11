import type { BancoApp } from '../db/db'

/**
 * Backup completo em JSON, com as fotos dentro (em base64). Serve para trocar de
 * celular, para guardar fora do aparelho e para restaurar depois de limpar o navegador.
 */

export const FORMATO_BACKUP = 'app-treino-backup'
export const VERSAO_BACKUP = 1

/** Tabelas guardadas no backup, na ordem em que são restauradas. */
export const TABELAS = [
  'perfil', 'config', 'metas', 'exercicios', 'modelos', 'sessoes', 'series', 'etapasFeitas', 'refeicoes',
  'atalhos', 'agua', 'pesos', 'medidas', 'bio', 'fotos', 'justificados', 'conquistas',
] as const
export type NomeTabela = (typeof TABELAS)[number]

const NOMES: Record<NomeTabela, string> = {
  perfil: 'perfil', config: 'configurações', metas: 'metas', exercicios: 'exercícios', modelos: 'treinos do plano',
  sessoes: 'treinos feitos', series: 'séries', etapasFeitas: 'etapas de esteira', refeicoes: 'refeições',
  atalhos: 'atalhos de comida', agua: 'registros de água', pesos: 'pesos', medidas: 'medidas', bio: 'bioimpedâncias',
  fotos: 'fotos', justificados: 'dias justificados', conquistas: 'conquistas',
}

interface BlobCodificado {
  __blob: true
  tipo: string
  base64: string
}

export interface ArquivoBackup {
  formato: typeof FORMATO_BACKUP
  versao: number
  criadoEm: string
  tabelas: Record<NomeTabela, unknown[]>
}

async function blobParaBase64(blob: Blob): Promise<BlobCodificado> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binario = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return { __blob: true, tipo: blob.type, base64: btoa(binario) }
}

function base64ParaBlob(c: BlobCodificado): Blob {
  const binario = atob(c.base64)
  const bytes = new Uint8Array(binario.length)
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i)
  return new Blob([bytes], { type: c.tipo })
}

const ehBlobCodificado = (v: unknown): v is BlobCodificado =>
  typeof v === 'object' && v !== null && (v as BlobCodificado).__blob === true && typeof (v as BlobCodificado).base64 === 'string'

async function codificar(registro: Record<string, unknown>): Promise<Record<string, unknown>> {
  const saida: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(registro)) saida[k] = v instanceof Blob ? await blobParaBase64(v) : v
  return saida
}

function decodificar(registro: Record<string, unknown>): Record<string, unknown> {
  const saida: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(registro)) saida[k] = ehBlobCodificado(v) ? base64ParaBlob(v) : v
  return saida
}

/** Monta o backup completo (texto JSON). */
export async function gerarBackup(banco: BancoApp, agora = new Date()): Promise<string> {
  const tabelas = {} as Record<NomeTabela, unknown[]>
  for (const nome of TABELAS) {
    const registros = (await banco.table(nome).toArray()) as Record<string, unknown>[]
    tabelas[nome] = await Promise.all(registros.map(codificar))
  }
  const arquivo: ArquivoBackup = { formato: FORMATO_BACKUP, versao: VERSAO_BACKUP, criadoEm: agora.toISOString(), tabelas }
  return JSON.stringify(arquivo)
}

export interface BackupLido {
  arquivo: ArquivoBackup
  criadoEm: Date
  /** Quantos registros de cada tipo, para mostrar antes de restaurar. */
  contagem: { nome: string; qtd: number }[]
}

/** Lê e confere o arquivo de backup. Lança erro com mensagem clara se não servir. */
export function lerBackup(texto: string): BackupLido {
  let dados: unknown
  try {
    dados = JSON.parse(texto)
  } catch {
    throw new Error('Este arquivo não é um backup do app (não é um JSON válido).')
  }
  const a = dados as Partial<ArquivoBackup>
  if (a?.formato !== FORMATO_BACKUP || typeof a.tabelas !== 'object' || a.tabelas === null)
    throw new Error('Este arquivo não é um backup do app.')
  if (typeof a.versao !== 'number' || a.versao > VERSAO_BACKUP)
    throw new Error('Este backup foi feito por uma versão mais nova do app. Atualize o app e tente de novo.')
  for (const nome of TABELAS) {
    const lista = (a.tabelas as Record<string, unknown>)[nome]
    if (lista !== undefined && !Array.isArray(lista)) throw new Error(`O backup está com defeito (${NOMES[nome]}).`)
  }
  const perfil = (a.tabelas as Record<string, unknown[]>).perfil
  if (!perfil?.length) throw new Error('O backup não tem o perfil. Não dá para restaurar com ele.')
  const tabelas = Object.fromEntries(TABELAS.map((n) => [n, (a.tabelas as Record<string, unknown[]>)[n] ?? []])) as Record<NomeTabela, unknown[]>
  return {
    arquivo: { formato: FORMATO_BACKUP, versao: a.versao, criadoEm: a.criadoEm ?? '', tabelas },
    criadoEm: new Date(a.criadoEm ?? 0),
    contagem: (['sessoes', 'refeicoes', 'agua', 'pesos', 'medidas', 'bio', 'fotos', 'conquistas'] as NomeTabela[]).map((n) => ({
      nome: NOMES[n],
      qtd: tabelas[n].length,
    })),
  }
}

/** Troca todos os dados do app pelos do backup, de uma vez (ou nada muda, se der erro). */
export async function restaurarBackup(banco: BancoApp, backup: BackupLido) {
  await banco.transaction('rw', TABELAS.map((n) => banco.table(n)), async () => {
    for (const nome of TABELAS) {
      const tabela = banco.table(nome)
      await tabela.clear()
      const registros = (backup.arquivo.tabelas[nome] as Record<string, unknown>[]).map(decodificar)
      if (registros.length) await tabela.bulkAdd(registros)
    }
  })
}

/** Nome do arquivo de backup, com a data. */
export function nomeArquivoBackup(agora = new Date()): string {
  const d = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`
  return `treino-backup-${d}.json`
}
