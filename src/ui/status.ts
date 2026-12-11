import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import type { DataChave } from '../db/tipos'
import { montarResumos, statusDoDia, type CorDia, type StatusDia } from '../domain/statusDia'
import type { DadosBase } from './dados'

/** Status (cor e pontos) de cada dia do período, atualizado ao vivo. */
export function useStatusPeriodo(dados: DadosBase, inicio: DataChave, fim: DataChave, hoje: DataChave): StatusDia[] | undefined {
  return useLiveQuery(async () => {
    const [sessoes, agua, refeicoes, pesos, medidas, justificados] = await Promise.all([
      db.sessoes.where('data').between(inicio, fim, true, true).toArray(),
      db.agua.where('data').between(inicio, fim, true, true).toArray(),
      db.refeicoes.where('data').between(inicio, fim, true, true).toArray(),
      db.pesos.where('data').between(inicio, fim, true, true).toArray(),
      db.medidas.where('data').between(inicio, fim, true, true).toArray(),
      db.justificados.where('data').between(inicio, fim, true, true).toArray(),
    ])
    return montarResumos(inicio, fim, { sessoes, agua, refeicoes, pesos, medidas, justificados }, dados.modelos, dados.config, dados.metas).map(
      (r) => statusDoDia(r, hoje, dados.config, dados.perfil.inicioPlano),
    )
  }, [inicio, fim, hoje, dados])
}

/** Classes de cor de cada status. */
export const COR_FUNDO: Record<CorDia, string> = {
  verde: 'bg-green-500 text-zinc-950',
  amarelo: 'bg-yellow-400 text-zinc-950',
  vermelho: 'bg-red-500 text-zinc-950',
  azul: 'bg-sky-500 text-zinc-950',
  cinza: 'bg-zinc-700 text-zinc-300',
  justificado: 'bg-violet-400/70 text-zinc-950',
  pendente: 'bg-zinc-800 text-zinc-200 ring-2 ring-inset ring-energia',
  futuro: 'bg-zinc-900 text-zinc-500',
}

export const NOME_COR: Record<CorDia, string> = {
  verde: 'Dia completo',
  amarelo: 'Dia parcial',
  vermelho: 'Dia perdido',
  azul: 'Descanso cumprido',
  cinza: 'Descanso',
  justificado: 'Justificado',
  pendente: 'Em andamento',
  futuro: 'Ainda não chegou',
}
