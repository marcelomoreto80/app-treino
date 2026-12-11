import type { Exercicio, RegistroMedidas, RegistroPeso, Serie, Sessao, TreinoModelo } from '../db/tipos'
import { formatarDataBR } from './datas'

/**
 * CSV no jeito do Excel em português: separador ";" e vírgula decimal.
 * O arquivo começa com BOM para os acentos abrirem certo.
 */

const BOM = '﻿'

function celula(v: string | number | undefined): string {
  if (v === undefined) return ''
  const texto = typeof v === 'number' ? String(v).replace('.', ',') : v
  return /[;"\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto
}

function montar(cabecalho: string[], linhas: (string | number | undefined)[][]): string {
  return BOM + [cabecalho, ...linhas].map((l) => l.map(celula).join(';')).join('\r\n') + '\r\n'
}

const hora = (em: number) => {
  const d = new Date(em)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Uma linha por série dos treinos concluídos. */
export function csvTreinos(
  sessoes: Sessao[],
  series: Serie[],
  modelos: Map<string, TreinoModelo>,
  exercicios: Map<string, Exercicio>,
): string {
  const concluidas = new Map(sessoes.filter((s) => s.status === 'concluida').map((s) => [s.id!, s]))
  const linhas = series
    .filter((s) => concluidas.has(s.sessaoId))
    .sort((a, b) => concluidas.get(a.sessaoId)!.em - concluidas.get(b.sessaoId)!.em || a.exercicioId.localeCompare(b.exercicioId) || a.ordem - b.ordem)
    .map((s) => {
      const ses = concluidas.get(s.sessaoId)!
      const ex = exercicios.get(s.exercicioId)
      return [
        formatarDataBR(ses.data),
        modelos.get(ses.modeloId)?.nome ?? ses.modeloId,
        ex?.nome ?? s.exercicioId,
        s.ordem + 1,
        ex?.medida === 'segundos' ? undefined : s.cargaKg,
        ex?.medida === 'segundos' ? undefined : s.reps,
        ex?.medida === 'segundos' ? s.reps : undefined,
        s.rir,
      ]
    })
  return montar(['Data', 'Treino', 'Exercício', 'Série', 'Carga (kg)', 'Reps', 'Tempo (s)', 'RIR'], linhas)
}

export function csvPeso(pesos: RegistroPeso[]): string {
  const linhas = [...pesos].sort((a, b) => a.em - b.em).map((p) => [formatarDataBR(p.data), hora(p.em), p.kg])
  return montar(['Data', 'Hora', 'Peso (kg)'], linhas)
}

export function csvMedidas(medidas: RegistroMedidas[]): string {
  const linhas = [...medidas]
    .sort((a, b) => a.em - b.em)
    .map((m) => [formatarDataBR(m.data), m.cinturaCm, m.abdomenCm, m.quadrilCm, m.peitoCm, m.bracoCm, m.coxaCm])
  return montar(['Data', 'Cintura (cm)', 'Abdômen (cm)', 'Quadril (cm)', 'Peito (cm)', 'Braço (cm)', 'Coxa (cm)'], linhas)
}
