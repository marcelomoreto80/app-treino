import type {
  AtalhoAlimento, Configuracoes, DataChave, MetasTipoDia, Perfil, Refeicao, RegistroAgua, Sessao, TipoDia,
  TipoRefeicao, TreinoModelo,
} from '../db/tipos'
import { diaPlanejado } from './datas'

export const NOME_REFEICAO: Record<TipoRefeicao, string> = {
  cafe: 'Café da manhã',
  almoco: 'Almoço',
  lanche: 'Lanche',
  jantar: 'Jantar',
  extra: 'Extra',
}

export const ORDEM_REFEICOES: TipoRefeicao[] = ['cafe', 'almoco', 'lanche', 'jantar', 'extra']

/** Atalhos iniciais (editáveis). */
export const ATALHOS_SEED: Omit<AtalhoAlimento, 'id'>[] = [
  { nome: '2 ovos', proteinaG: 12, caloriasKcal: 140, usos: 0 },
  { nome: 'Whey 1 scoop', proteinaG: 24, caloriasKcal: 120, usos: 0 },
  { nome: 'Frango 150 g', proteinaG: 45, caloriasKcal: 250, usos: 0 },
]

// ---------- Metas do dia ----------

/** Metas do dia conforme o tipo planejado (musculação, esteira ou descanso). */
export function metasDoDia(
  chave: DataChave,
  modelos: TreinoModelo[],
  config: Configuracoes,
  metas: Record<TipoDia, MetasTipoDia>,
): MetasTipoDia {
  return metas[diaPlanejado(chave, modelos, config).tipo]
}

// ---------- Água ----------

export function totalAgua(registros: Pick<RegistroAgua, 'ml'>[]): number {
  return registros.reduce((s, r) => s + r.ml, 0)
}

/** true quando este registro fez o total passar da meta (hora do confete). */
export function bateuMetaAgora(antes: number, depois: number, meta: number): boolean {
  return antes < meta && depois >= meta
}

// ---------- Proteína e calorias ----------

export function totalProteina(refeicoes: Pick<Refeicao, 'proteinaG'>[]): number {
  return refeicoes.reduce((s, r) => s + (r.proteinaG || 0), 0)
}

export function totalCalorias(refeicoes: Pick<Refeicao, 'caloriasKcal'>[]): number {
  return refeicoes.reduce((s, r) => s + (r.caloriasKcal ?? 0), 0)
}

/**
 * "Alimentação ok" do dia: meta de proteína batida e, se a regra estiver ligada,
 * nenhuma refeição marcada como fora do plano. Sem refeições registradas, não está ok.
 */
export function alimentacaoOk(
  refeicoes: Pick<Refeicao, 'proteinaG' | 'dentroDoPlano'>[],
  meta: Pick<MetasTipoDia, 'proteinaG'>,
  config: Pick<Configuracoes, 'alimentacaoOkSemForaDoPlano'>,
): boolean {
  if (refeicoes.length === 0) return false
  if (totalProteina(refeicoes) < meta.proteinaG) return false
  if (config.alimentacaoOkSemForaDoPlano && refeicoes.some((r) => r.dentroDoPlano === false)) return false
  return true
}

// ---------- Tipo de refeição e pós-treino ----------

const minutos = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export function horaDe(em: number): string {
  const d = new Date(em)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Sugere o tipo de refeição pelo horário, usando o seu horário de café. */
export function sugerirTipoRefeicao(hora: string, perfil: Pick<Perfil, 'horaCafe'>): TipoRefeicao {
  const m = minutos(hora)
  const cafe = minutos(perfil.horaCafe)
  if (m >= cafe - 90 && m < Math.max(cafe + 180, 10 * 60 + 30)) return 'cafe'
  if (m >= 11 * 60 && m < 15 * 60) return 'almoco'
  if (m >= 15 * 60 && m < 18 * 60 + 30) return 'lanche'
  if (m >= 18 * 60 + 30 && m < 23 * 60) return 'jantar'
  return 'extra'
}

/** Janela em que uma refeição conta como pós-treino: até 3 h depois do fim do treino. */
export const JANELA_POS_TREINO_MIN = 180

export function ehPosTreino(refeicaoEm: number, sessoesDoDia: Pick<Sessao, 'status' | 'fimEm'>[]): boolean {
  return sessoesDoDia.some(
    (s) =>
      s.status === 'concluida' &&
      s.fimEm !== undefined &&
      refeicaoEm >= s.fimEm &&
      refeicaoEm - s.fimEm <= JANELA_POS_TREINO_MIN * 60_000,
  )
}

export type AvisoRefeicao =
  | { tipo: 'pre'; hora: string }
  | { tipo: 'pos'; hora: string; proteinaG: number; registrada: boolean }

/**
 * Aviso de pré e pós-treino do dia.
 * - Treino em jejum: sem pré-treino; o pós-treino é o café no seu horário.
 * - Sem jejum: sugere comer 60 min antes do treino.
 * Em dia de descanso não há aviso.
 */
export function avisosRefeicao(
  tipoDia: TipoDia,
  perfil: Pick<Perfil, 'horaTreino' | 'horaCafe' | 'treinoEmJejum'>,
  config: Pick<Configuracoes, 'proteinaPosTreinoG'>,
  refeicoesDoDia: Pick<Refeicao, 'posTreino'>[],
): AvisoRefeicao[] {
  if (tipoDia === 'descanso') return []
  const avisos: AvisoRefeicao[] = []
  const treino = minutos(perfil.horaTreino)
  if (!perfil.treinoEmJejum) {
    const pre = Math.max(0, treino - 60)
    avisos.push({ tipo: 'pre', hora: `${String(Math.floor(pre / 60)).padStart(2, '0')}:${String(pre % 60).padStart(2, '0')}` })
  }
  const posHora = perfil.treinoEmJejum ? perfil.horaCafe : horaSomada(perfil.horaTreino, 45)
  avisos.push({
    tipo: 'pos',
    hora: posHora,
    proteinaG: config.proteinaPosTreinoG,
    registrada: refeicoesDoDia.some((r) => r.posTreino),
  })
  return avisos
}

function horaSomada(hhmm: string, mais: number): string {
  const t = (minutos(hhmm) + mais) % (24 * 60)
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}
