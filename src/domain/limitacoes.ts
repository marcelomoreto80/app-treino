import type { Exercicio, Limitacao } from '../db/tipos'

export const NOME_LIMITACAO: Record<Limitacao, string> = {
  joelho: 'joelho',
  coluna: 'coluna',
  outra: 'outra',
}

export interface AvisoLimitacao {
  limitacoes: Limitacao[]
  /** Primeira alternativa cadastrada que não incomoda nenhuma das suas limitações. */
  alternativa?: Exercicio
}

/** Diz se o exercício pode incomodar alguma limitação marcada e qual alternativa usar. */
export function avisoDeLimitacao(
  exercicio: Exercicio,
  minhas: Limitacao[],
  todos: Map<string, Exercicio>,
): AvisoLimitacao | undefined {
  const conflitos = exercicio.incomoda.filter((l) => minhas.includes(l))
  if (conflitos.length === 0) return undefined
  const alternativa = exercicio.alternativas
    .map((id) => todos.get(id))
    .find((alt) => alt && !alt.incomoda.some((l) => minhas.includes(l)))
  return { limitacoes: conflitos, alternativa }
}
