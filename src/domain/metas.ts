import type { Configuracoes, MetasTipoDia, TipoDia } from '../db/tipos'
import { LEMBRETES_PADRAO } from './lembretes'

export const PROTEINA_G_POR_KG = 1.6
export const AGUA_ML_POR_KG = 35
export const AGUA_EXTRA_TREINO_ML = 500

const arredondar = (valor: number, passo: number) => Math.round(valor / passo) * passo

/**
 * Metas sugeridas a partir do peso. Tudo é editável depois nas Configurações.
 * - Proteína: 1,6 g/kg, igual em todos os dias.
 * - Água: 35 ml/kg no descanso e +500 ml nos dias de treino (musculação e esteira).
 */
export function metasSugeridas(pesoKg: number): MetasTipoDia[] {
  const proteinaG = arredondar(pesoKg * PROTEINA_G_POR_KG, 5)
  const aguaBase = arredondar(pesoKg * AGUA_ML_POR_KG, 50)
  return [
    { tipo: 'musculacao', proteinaG, aguaMl: aguaBase + AGUA_EXTRA_TREINO_ML },
    { tipo: 'esteira', proteinaG, aguaMl: aguaBase + AGUA_EXTRA_TREINO_ML },
    { tipo: 'descanso', proteinaG, aguaMl: aguaBase },
  ]
}

export const CONFIG_PADRAO: Configuracoes = {
  id: 'config',
  caloriasLigadas: false,
  pesosPontuacao: { treino: 60, agua: 20, alimentacao: 20 },
  limitesCor: { verde: 90, amarelo: 30 },
  azulNoDescanso: true,
  feriadosNacionais: true,
  feriadosFacultativos: true,
  feriadosExtras: [],
  descansoEntreSeriesSeg: 45,
  duracaoSessaoMin: 30,
  coposPersonalizados: [{ nome: 'Garrafa', ml: 750 }],
  proteinaPosTreinoG: 30,
  alimentacaoOkSemForaDoPlano: true,
  lembretes: LEMBRETES_PADRAO,
}

export const NOME_TIPO_DIA: Record<TipoDia, string> = {
  musculacao: 'Musculação',
  esteira: 'Esteira',
  descanso: 'Descanso',
}

/** Valida as metas digitadas; devolve a mensagem de erro ou undefined. */
export function validarMetas(m: MetasTipoDia): string | undefined {
  if (!(m.proteinaG > 0 && m.proteinaG <= 400)) return 'Proteína deve ficar entre 1 e 400 g.'
  if (!(m.aguaMl >= 500 && m.aguaMl <= 8000)) return 'Água deve ficar entre 500 e 8.000 ml.'
  if (m.caloriasKcal !== undefined && !(m.caloriasKcal >= 800 && m.caloriasKcal <= 6000))
    return 'Calorias devem ficar entre 800 e 6.000 kcal.'
  return undefined
}
