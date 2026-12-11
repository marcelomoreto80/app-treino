import type { BancoApp } from '../db/db'
import type { Exercicio, ItemTreino, TreinoModelo } from '../db/tipos'
import { nomeDiaSemana } from './datas'

/** Confere um treino do plano antes de salvar. Devolve a mensagem de erro ou undefined. */
export function validarModelo(m: TreinoModelo, todos: TreinoModelo[]): string | undefined {
  if (!m.nome.trim()) return 'Dê um nome ao treino.'
  if (!(m.diaSemana >= 0 && m.diaSemana <= 6)) return 'Escolha o dia da semana.'
  const outro = todos.find((o) => o.id !== m.id && o.diaSemana === m.diaSemana)
  if (outro) {
    const dia = nomeDiaSemana(m.diaSemana)
    return `${dia[0].toUpperCase()}${dia.slice(1)} já tem o treino ${outro.nome}. Mude o dia de um dos dois.`
  }
  if (m.tipo === 'musculacao') {
    if (m.itens.length === 0) return 'Coloque pelo menos um exercício.'
    if (new Set(m.itens.map((i) => i.exercicioId)).size !== m.itens.length) return 'Há um exercício repetido no treino.'
    for (const it of m.itens) {
      if (!(Number.isInteger(it.series) && it.series >= 1 && it.series <= 6)) return 'As séries vão de 1 a 6.'
      if (!(it.alvoMin >= 1 && it.alvoMax <= 300 && it.alvoMin <= it.alvoMax)) return 'Confira a faixa de repetições ou segundos (o mínimo não pode passar do máximo).'
      if (it.descansoSeg !== undefined && !(it.descansoSeg >= 15 && it.descansoSeg <= 300)) return 'O descanso vai de 15 a 300 segundos.'
    }
  } else {
    if (m.etapas.length === 0) return 'Coloque pelo menos uma etapa.'
    for (const e of m.etapas) {
      if (!e.nome.trim()) return 'Dê um nome a cada etapa.'
      if (!(e.segundos >= 30 && e.segundos <= 3600)) return 'Cada etapa vai de 0,5 a 60 minutos.'
    }
  }
  return undefined
}

/** Move um item da lista uma posição para cima (-1) ou para baixo (+1). */
export function moverItem<T>(lista: T[], i: number, direcao: -1 | 1): T[] {
  const j = i + direcao
  if (j < 0 || j >= lista.length) return lista
  const nova = [...lista]
  ;[nova[i], nova[j]] = [nova[j], nova[i]]
  return nova
}

/** Item novo com os valores padrão do plano. */
export function itemPadrao(ex: Pick<Exercicio, 'id' | 'medida'>): ItemTreino {
  return ex.medida === 'segundos'
    ? { exercicioId: ex.id, series: 2, alvoMin: 30, alvoMax: 30, prioritario: false }
    : { exercicioId: ex.id, series: 2, alvoMin: 10, alvoMax: 12, prioritario: false }
}

export async function salvarModelo(banco: BancoApp, m: TreinoModelo) {
  const todos = await banco.modelos.toArray()
  const erro = validarModelo(m, todos)
  if (erro) throw new Error(erro)
  await banco.modelos.put({ ...m, nome: m.nome.trim(), etapas: m.etapas.map((e) => ({ ...e, nome: e.nome.trim() })) })
}

function slug(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

/** Cadastra um exercício novo e devolve o registro. */
export async function novoExercicio(banco: BancoApp, dados: { nome: string; grupo: string; medida: Exercicio['medida'] }): Promise<Exercicio> {
  const nome = dados.nome.trim()
  if (!nome) throw new Error('Dê um nome ao exercício.')
  const existentes = await banco.exercicios.toArray()
  if (existentes.some((e) => e.nome.toLowerCase() === nome.toLowerCase())) throw new Error('Já existe um exercício com esse nome.')
  const base = slug(nome) || 'exercicio'
  let id = base
  for (let n = 2; existentes.some((e) => e.id === id); n++) id = `${base}-${n}`
  const ex: Exercicio = { id, nome, grupo: dados.grupo.trim() || 'Outros', medida: dados.medida, alternativas: [], incomoda: [] }
  await banco.exercicios.add(ex)
  return ex
}
