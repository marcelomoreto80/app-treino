import type { Refeicao, RegistroAgua, RegistroMedidas, RegistroPeso, Sessao, TreinoModelo } from '../db/tipos'
import { NOME_REFEICAO } from './alimentacao'
import { formatarNumero } from './numeros'

export type TipoEvento = 'treino' | 'agua' | 'refeicao' | 'peso' | 'medidas'

export interface EventoDia {
  em: number
  tipo: TipoEvento
  titulo: string
  detalhe?: string
  /** Rota para abrir o registro, quando houver. */
  link?: string
}

const NOME_MEDIDA: Record<string, string> = {
  cinturaCm: 'cintura', abdomenCm: 'abdômen', quadrilCm: 'quadril', peitoCm: 'peito', bracoCm: 'braço', coxaCm: 'coxa',
}

/**
 * Uma linha do tempo só para o dia: treino, água, refeições, peso e medidas em ordem de horário.
 * Copos de água seguidos (até 30 min) viram um evento só, para a lista não ficar enorme.
 */
export function linhaDoTempo(dados: {
  sessoes: Sessao[]
  agua: RegistroAgua[]
  refeicoes: Refeicao[]
  pesos: RegistroPeso[]
  medidas: RegistroMedidas[]
  modelos: TreinoModelo[]
}): EventoDia[] {
  const eventos: EventoDia[] = []

  for (const s of dados.sessoes) {
    const nome = dados.modelos.find((m) => m.id === s.modeloId)?.nome ?? 'Treino'
    const min = s.fimEm ? Math.round((s.fimEm - s.em) / 60_000) : undefined
    const situacao =
      s.status === 'concluida' ? `concluído${min !== undefined ? ` em ${min} min` : ''}`
        : s.status === 'andamento' ? 'em andamento'
          : 'descartado'
    eventos.push({ em: s.em, tipo: 'treino', titulo: nome, detalhe: situacao, link: s.status === 'andamento' ? `/sessao/${s.id}` : undefined })
  }

  const agua = [...dados.agua].sort((a, b) => a.em - b.em)
  let grupo: { em: number; ultimo: number; ml: number; copos: number } | undefined
  const fecharGrupo = () => {
    if (!grupo) return
    eventos.push({
      em: grupo.em,
      tipo: 'agua',
      titulo: `Água +${formatarNumero(grupo.ml)} ml`,
      detalhe: grupo.copos > 1 ? `${grupo.copos} registros` : undefined,
    })
    grupo = undefined
  }
  for (const a of agua) {
    if (grupo && a.em - grupo.ultimo <= 30 * 60_000) {
      grupo.ml += a.ml
      grupo.copos++
      grupo.ultimo = a.em
    } else {
      fecharGrupo()
      grupo = { em: a.em, ultimo: a.em, ml: a.ml, copos: 1 }
    }
  }
  fecharGrupo()

  for (const r of dados.refeicoes) {
    const marcas = [
      `${formatarNumero(r.proteinaG)} g de proteína`,
      r.posTreino ? 'pós-treino' : '',
      r.dentroDoPlano === true ? '👍' : r.dentroDoPlano === false ? '👎' : '',
    ].filter(Boolean)
    eventos.push({
      em: r.em,
      tipo: 'refeicao',
      titulo: `${NOME_REFEICAO[r.tipo]}${r.descricao ? `: ${r.descricao}` : ''}`,
      detalhe: marcas.join(' · '),
      link: `/comida/${r.id}`,
    })
  }

  for (const p of dados.pesos) eventos.push({ em: p.em, tipo: 'peso', titulo: `Peso ${formatarNumero(p.kg)} kg` })

  for (const m of dados.medidas) {
    const partes = Object.entries(NOME_MEDIDA)
      .filter(([k]) => m[k as keyof RegistroMedidas] !== undefined)
      .map(([k, nome]) => `${nome} ${formatarNumero(m[k as keyof RegistroMedidas] as number)} cm`)
    eventos.push({ em: m.em, tipo: 'medidas', titulo: 'Medidas', detalhe: partes.join(', ') })
  }

  return eventos.sort((a, b) => a.em - b.em)
}
