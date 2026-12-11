import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect } from 'react'
import { db } from '../db/db'
import type { ConquistaObtida, DataChave } from '../db/tipos'
import { guardarConquistas } from '../domain/acoesMotivacao'
import {
  avaliarConquistas, conquistasNovas, maiorTroteContinuo, sequenciaDeSemanas, type ProgressoConquista,
} from '../domain/conquistas'
import { mediaMovel7 } from '../domain/evolucao'
import { historicoDoExercicio, recordePessoal } from '../domain/progressao'
import { montarResumos, statusDoDia, type StatusDia } from '../domain/statusDia'
import type { DadosBase } from './dados'

export interface Motivacao {
  dias: StatusDia[]
  progresso: ProgressoConquista[]
  obtidas: Map<string, ConquistaObtida>
  semanas: { atual: number; melhor: number }
}

/** Conquistas e sequência de semanas, do início do plano até hoje. Guarda as conquistas novas. */
export function useMotivacao(dados: DadosBase, hoje: DataChave): Motivacao | undefined {
  const inicio = dados.perfil.inicioPlano
  const resultado = useLiveQuery(async () => {
    const [sessoes, agua, refeicoes, pesos, medidas, justificados, etapas, series, obtidas] = await Promise.all([
      db.sessoes.where('data').between(inicio, hoje, true, true).toArray(),
      db.agua.where('data').between(inicio, hoje, true, true).toArray(),
      db.refeicoes.where('data').between(inicio, hoje, true, true).toArray(),
      db.pesos.toArray(),
      db.medidas.orderBy('em').toArray(),
      db.justificados.toArray(),
      db.etapasFeitas.toArray(),
      db.series.toArray(),
      db.conquistas.toArray(),
    ])
    const dias = montarResumos(inicio, hoje, { sessoes, agua, refeicoes, pesos, medidas, justificados }, dados.modelos, dados.config, dados.metas).map(
      (r) => statusDoDia(r, hoje, dados.config, inicio),
    )
    const concluidas = sessoes.filter((s) => s.status === 'concluida')
    const porId = new Map(concluidas.map((s) => [s.id!, s]))
    let maiorTroteSeg = 0
    for (const s of concluidas) {
      if (s.tipo !== 'esteira') continue
      const plano = dados.modelos.find((m) => m.id === s.modeloId)?.etapas ?? []
      maiorTroteSeg = Math.max(maiorTroteSeg, maiorTroteContinuo(etapas.filter((e) => e.sessaoId === s.id), plano))
    }
    let exerciciosComCargaNova = 0
    for (const id of new Set(series.map((s) => s.exercicioId))) {
      const r = recordePessoal(id, historicoDoExercicio(series.filter((s) => s.exercicioId === id), porId))
      if (r && r.cargaMax.valor > r.cargaInicial) exerciciosComCargaNova++
    }
    const cintura = medidas.filter((m) => m.cinturaCm !== undefined).at(-1)?.cinturaCm
    const progresso = avaliarConquistas({
      hoje,
      dias,
      inicioPlano: inicio,
      treinosConcluidos: concluidas.length,
      maiorTroteSeg,
      exerciciosComCargaNova,
      cinturaInicialCm: dados.perfil.cinturaInicialCm,
      cinturaAtualCm: cintura,
      pesoInicialKg: dados.perfil.pesoInicialKg,
      pesoMediaAtualKg: mediaMovel7(pesos).at(-1)?.media,
    })
    return {
      dias,
      progresso,
      obtidas: new Map(obtidas.map((o) => [o.id, o])),
      semanas: sequenciaDeSemanas(dias, hoje),
    }
  }, [inicio, hoje, dados])

  const novas = resultado ? conquistasNovas(resultado.progresso, new Set(resultado.obtidas.keys())).map((p) => p.def.id) : []
  const chave = novas.join(',')
  useEffect(() => {
    if (chave) void guardarConquistas(db, chave.split(','))
  }, [chave])

  return resultado
}
