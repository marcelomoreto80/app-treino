import Dexie, { type EntityTable } from 'dexie'
import type {
  AtalhoAlimento,
  Bioimpedancia,
  ConquistaObtida,
  Configuracoes,
  DiaJustificado,
  EtapaFeita,
  Exercicio,
  FotoProgresso,
  MetasTipoDia,
  Perfil,
  Refeicao,
  RegistroAgua,
  RegistroMedidas,
  RegistroPeso,
  Serie,
  Sessao,
  TreinoModelo,
} from './tipos'

export type BancoApp = Dexie & {
  perfil: EntityTable<Perfil, 'id'>
  config: EntityTable<Configuracoes, 'id'>
  metas: EntityTable<MetasTipoDia, 'tipo'>
  exercicios: EntityTable<Exercicio, 'id'>
  modelos: EntityTable<TreinoModelo, 'id'>
  sessoes: EntityTable<Sessao, 'id'>
  series: EntityTable<Serie, 'id'>
  etapasFeitas: EntityTable<EtapaFeita, 'id'>
  refeicoes: EntityTable<Refeicao, 'id'>
  atalhos: EntityTable<AtalhoAlimento, 'id'>
  agua: EntityTable<RegistroAgua, 'id'>
  pesos: EntityTable<RegistroPeso, 'id'>
  medidas: EntityTable<RegistroMedidas, 'id'>
  bio: EntityTable<Bioimpedancia, 'id'>
  fotos: EntityTable<FotoProgresso, 'id'>
  justificados: EntityTable<DiaJustificado, 'data'>
  conquistas: EntityTable<ConquistaObtida, 'id'>
}

export function criarBanco(nome = 'app-treino'): BancoApp {
  const banco = new Dexie(nome) as BancoApp
  banco.version(1).stores({
    perfil: 'id',
    config: 'id',
    metas: 'tipo',
    exercicios: 'id',
    modelos: 'id, diaSemana',
    sessoes: '++id, data, modeloId, status',
    series: '++id, sessaoId, exercicioId, [exercicioId+em]',
    etapasFeitas: '++id, sessaoId',
    refeicoes: '++id, data, em',
    atalhos: '++id, nome',
    agua: '++id, data, em',
    pesos: '++id, data, em',
    medidas: '++id, data, em',
    bio: '++id, data',
    fotos: '++id, data',
    justificados: 'data',
    conquistas: 'id',
  })
  return banco
}

export const db = criarBanco()

/** Pede ao navegador para não apagar os dados quando faltar espaço. */
export async function pedirArmazenamentoPersistente(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false
  if (await navigator.storage.persisted()) return true
  return navigator.storage.persist()
}
