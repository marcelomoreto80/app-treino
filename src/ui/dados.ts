import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { CONFIG_PADRAO } from '../domain/metas'
import type { Configuracoes, Exercicio, MetasTipoDia, Perfil, TipoDia, TreinoModelo } from '../db/tipos'

export interface DadosBase {
  perfil: Perfil
  config: Configuracoes
  metas: Record<TipoDia, MetasTipoDia>
  modelos: TreinoModelo[]
  exercicios: Map<string, Exercicio>
}

/** undefined = carregando; null = primeiro acesso (sem perfil). */
export function useDadosBase(): DadosBase | null | undefined {
  return useLiveQuery(async () => {
    const perfil = await db.perfil.get('eu')
    if (!perfil) return null
    const [config, metas, modelos, exercicios] = await Promise.all([
      db.config.get('config'),
      db.metas.toArray(),
      db.modelos.orderBy('diaSemana').toArray(),
      db.exercicios.toArray(),
    ])
    if (!config) return null
    return {
      perfil,
      // campos novos ganham o valor padrão em bancos criados por versões anteriores
      config: { ...CONFIG_PADRAO, ...config },
      metas: Object.fromEntries(metas.map((m) => [m.tipo, m])) as Record<TipoDia, MetasTipoDia>,
      modelos,
      exercicios: new Map(exercicios.map((e) => [e.id, e])),
    }
  })
}
