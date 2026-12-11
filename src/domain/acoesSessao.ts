import Dexie from 'dexie'
import type { BancoApp } from '../db/db'
import type { Perfil, Serie, Sessao, TreinoModelo } from '../db/tipos'
import { chaveData, inicioDoCiclo, semanaDoCiclo } from './datas'
import {
  inicioDaEtapa, pausarEsteira, posicaoEsteira, recordesDaSessao, retomarEsteira, seriesDaUltimaVez,
  tempoEsteiraSeg, type Recorde, type ValorSerie,
} from './sessao'

/** Começa o treino do modelo; se já houver um em andamento hoje, continua nele. */
export async function iniciarSessao(
  banco: BancoApp,
  modelo: TreinoModelo,
  perfil: Perfil,
  agora = new Date(),
): Promise<number> {
  const data = chaveData(agora)
  const aberta = await banco.sessoes
    .where('data')
    .equals(data)
    .filter((s) => s.status === 'andamento' && s.modeloId === modelo.id)
    .first()
  if (aberta?.id) return aberta.id
  const sessao: Sessao = {
    data,
    em: agora.getTime(),
    modeloId: modelo.id,
    tipo: modelo.tipo,
    semanaCiclo: semanaDoCiclo(inicioDoCiclo(perfil), data),
    status: 'andamento',
    pulados: [],
    trocas: {},
  }
  if (modelo.tipo === 'esteira') sessao.esteira = { acumuladoSeg: 0 }
  return (await banco.sessoes.add(sessao)) as number
}

/** Sessão em andamento mais recente (para retomar se o app foi fechado). */
export async function sessaoEmAndamento(banco: BancoApp): Promise<Sessao | undefined> {
  const abertas = await banco.sessoes.where('status').equals('andamento').toArray()
  return abertas.sort((a, b) => b.em - a.em)[0]
}

/** Séries da última vez que o exercício foi feito, fora desta sessão. */
export async function ultimaVez(banco: BancoApp, exercicioId: string, sessaoAtual: number): Promise<Serie[]> {
  const historico = await banco.series
    .where('[exercicioId+em]')
    .between([exercicioId, Dexie.minKey], [exercicioId, Dexie.maxKey])
    .toArray()
  const ids = [...new Set(historico.map((s) => s.sessaoId))].filter((id) => id !== sessaoAtual)
  const sessoes = await banco.sessoes.bulkGet(ids)
  const encerradas = new Set(sessoes.filter((s) => s?.status === 'concluida').map((s) => s!.id!))
  return seriesDaUltimaVez(historico, encerradas)
}

/** Séries das últimas `n` vezes (treinos concluídos) em que o exercício foi feito, da mais recente para a mais antiga. */
export async function ultimasVezes(banco: BancoApp, exercicioId: string, sessaoAtual: number, n = 2): Promise<Serie[][]> {
  const historico = await banco.series
    .where('[exercicioId+em]')
    .between([exercicioId, Dexie.minKey], [exercicioId, Dexie.maxKey])
    .toArray()
  const ids = [...new Set(historico.map((s) => s.sessaoId))].filter((id) => id !== sessaoAtual)
  const sessoes = (await banco.sessoes.bulkGet(ids)).filter((s) => s?.status === 'concluida') as Sessao[]
  return sessoes
    .sort((a, b) => b.em - a.em)
    .slice(0, n)
    .map((s) => historico.filter((x) => x.sessaoId === s.id).sort((a, b) => a.ordem - b.ordem))
}

/** Marca a série como feita e começa o descanso. */
export async function registrarSerie(
  banco: BancoApp,
  sessaoId: number,
  exercicioId: string,
  ordem: number,
  valor: ValorSerie,
  descansoSeg: number,
  agora = Date.now(),
): Promise<number> {
  return banco.transaction('rw', banco.series, banco.sessoes, async () => {
    const existente = await banco.series
      .where('sessaoId')
      .equals(sessaoId)
      .filter((s) => s.exercicioId === exercicioId && s.ordem === ordem)
      .first()
    if (existente?.id) await banco.series.delete(existente.id)
    const id = (await banco.series.add({ sessaoId, exercicioId, ordem, ...valor, em: agora })) as number
    await banco.sessoes.update(sessaoId, { descansoAte: descansoSeg > 0 ? agora + descansoSeg * 1000 : undefined })
    return id
  })
}

export async function desfazerSerie(banco: BancoApp, serieId: number): Promise<void> {
  await banco.series.delete(serieId)
}

export async function mudarDescanso(banco: BancoApp, sessaoId: number, ate: number | undefined) {
  await banco.sessoes.update(sessaoId, { descansoAte: ate })
}

export async function alternarPulo(banco: BancoApp, sessao: Sessao, exercicioId: string) {
  const pulados = sessao.pulados ?? []
  await banco.sessoes.update(sessao.id!, {
    pulados: pulados.includes(exercicioId) ? pulados.filter((x) => x !== exercicioId) : [...pulados, exercicioId],
  })
}

/** Troca o exercício do plano por uma alternativa (ou volta ao original com alternativa = original). */
export async function trocarExercicio(banco: BancoApp, sessao: Sessao, original: string, alternativa: string) {
  const trocas = { ...(sessao.trocas ?? {}) }
  if (alternativa === original) delete trocas[original]
  else trocas[original] = alternativa
  await banco.sessoes.update(sessao.id!, { trocas })
}

// ---------- Esteira ----------

export async function alternarEsteira(banco: BancoApp, sessao: Sessao, agora = Date.now()) {
  const rodando = sessao.esteira?.rodandoDesde !== undefined
  await banco.sessoes.update(sessao.id!, {
    esteira: rodando ? pausarEsteira(sessao.esteira, agora) : retomarEsteira(sessao.esteira, agora),
  })
}

/** Pula para o início da próxima etapa, mantendo o timer rodando ou parado. */
export async function proximaEtapa(banco: BancoApp, sessao: Sessao, modelo: TreinoModelo, agora = Date.now()) {
  const decorrido = tempoEsteiraSeg(sessao.esteira, agora)
  const { indice } = posicaoEsteira(modelo.etapas, decorrido)
  const alvo = inicioDaEtapa(modelo.etapas, Math.min(indice + 1, modelo.etapas.length))
  const rodando = sessao.esteira?.rodandoDesde !== undefined
  await banco.sessoes.update(sessao.id!, {
    esteira: rodando ? { acumuladoSeg: alvo, rodandoDesde: agora } : { acumuladoSeg: alvo },
  })
}

export async function ajustarEtapa(
  banco: BancoApp,
  sessao: Sessao,
  indice: number,
  ajuste: { velocidadeKmh?: number; inclinacao?: number },
) {
  const ajustes = [...(sessao.ajustesEtapas ?? [])]
  ajustes[indice] = { ...ajustes[indice], ...ajuste }
  await banco.sessoes.update(sessao.id!, { ajustesEtapas: ajustes })
}

// ---------- Fim ----------

export interface ResumoSessao {
  sessao: Sessao
  duracaoSeg: number
  series: Serie[]
  recordes: Recorde[]
}

/** Encerra o treino, grava as etapas de esteira e calcula os recordes. */
export async function encerrarSessao(
  banco: BancoApp,
  sessaoId: number,
  modelo: TreinoModelo,
  extras: { distanciaKm?: number; caloriasKcal?: number } = {},
  agora = Date.now(),
): Promise<ResumoSessao> {
  return banco.transaction('rw', [banco.sessoes, banco.series, banco.etapasFeitas, banco.exercicios], async () => {
    const sessao = await banco.sessoes.get(sessaoId)
    if (!sessao) throw new Error('Treino não encontrado.')
    const mudancas: Partial<Sessao> = { status: 'concluida', fimEm: agora, descansoAte: undefined, ...extras }

    if (modelo.tipo === 'esteira') {
      const esteira = pausarEsteira(sessao.esteira, agora)
      mudancas.esteira = esteira
      let inicio = 0
      await banco.etapasFeitas.where('sessaoId').equals(sessaoId).delete()
      for (const [ordem, etapa] of modelo.etapas.entries()) {
        const feito = Math.max(0, Math.min(etapa.segundos, esteira.acumuladoSeg - inicio))
        inicio += etapa.segundos
        if (feito <= 0) break
        await banco.etapasFeitas.add({ sessaoId, ordem, segundos: Math.round(feito), ...sessao.ajustesEtapas?.[ordem] })
      }
    }
    await banco.sessoes.update(sessaoId, mudancas)

    const series = await banco.series.where('sessaoId').equals(sessaoId).toArray()
    const ids = [...new Set(series.map((s) => s.exercicioId))]
    const anteriores = (await banco.series.where('exercicioId').anyOf(ids).toArray()).filter((s) => s.sessaoId !== sessaoId)
    const concluidas = new Set(
      (await banco.sessoes.bulkGet([...new Set(anteriores.map((s) => s.sessaoId))]))
        .filter((s) => s?.status === 'concluida')
        .map((s) => s!.id!),
    )
    const exercicios = new Map((await banco.exercicios.toArray()).map((e) => [e.id, e]))
    const recordes = recordesDaSessao(series, anteriores.filter((s) => concluidas.has(s.sessaoId)), exercicios)
    const final = { ...sessao, ...mudancas }
    const duracaoSeg = modelo.tipo === 'esteira' ? final.esteira!.acumuladoSeg : (agora - sessao.em) / 1000
    return { sessao: final, duracaoSeg: Math.round(duracaoSeg), series, recordes }
  })
}

/** Apaga o treino em andamento e tudo o que foi registrado nele. */
export async function descartarSessao(banco: BancoApp, sessaoId: number) {
  await banco.transaction('rw', [banco.sessoes, banco.series, banco.etapasFeitas], async () => {
    await banco.series.where('sessaoId').equals(sessaoId).delete()
    await banco.etapasFeitas.where('sessaoId').equals(sessaoId).delete()
    await banco.sessoes.delete(sessaoId)
  })
}
