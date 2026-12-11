import { useState } from 'react'
import { Link } from 'react-router-dom'
import { db } from '../../db/db'
import type { DataChave, MetasTipoDia, Refeicao, RegistroAgua, TipoDia } from '../../db/tipos'
import { desfazerUltimaAgua, registrarAgua } from '../../domain/acoesRegistro'
import { avisosRefeicao, bateuMetaAgora, totalAgua, totalProteina } from '../../domain/alimentacao'
import { formatarLitros, formatarNumero } from '../../domain/numeros'
import type { DadosBase } from '../dados'
import { Cartao, Titulo } from './base'
import { Barra, Confete, Copo } from './visuais'

const RAPIDOS = [200, 250, 500]

/** Data/hora para registrar: agora, ou meio-dia de um dia passado. */
function momentoPara(data: DataChave, hoje: DataChave): Date {
  if (data === hoje) return new Date()
  const [a, m, d] = data.split('-').map(Number)
  return new Date(a, m - 1, d, 12)
}

export function CartaoAgua({
  dados, agua, meta, data, hoje,
}: { dados: DadosBase; agua: RegistroAgua[]; meta: MetasTipoDia; data: DataChave; hoje: DataChave }) {
  const total = totalAgua(agua)
  const [festa, setFesta] = useState(0)
  const botoes = [
    ...RAPIDOS.map((ml) => ({ rotulo: `+${ml}`, ml })),
    ...dados.config.coposPersonalizados.map((c) => ({ rotulo: `${c.nome} ${c.ml}`, ml: c.ml })),
  ]

  async function somar(ml: number) {
    await registrarAgua(db, ml, momentoPara(data, hoje))
    if (bateuMetaAgora(total, total + ml, meta.aguaMl)) setFesta(Date.now())
  }

  return (
    <Cartao>
      {festa > 0 && <Confete key={festa} />}
      <Titulo>Água</Titulo>
      <div className="flex items-center gap-4">
        <Copo fracao={total / meta.aguaMl} />
        <div className="flex-1">
          <p className="text-4xl font-black text-agua tabular-nums">{formatarLitros(total)} L</p>
          <p className="text-zinc-400">de {formatarLitros(meta.aguaMl)} L</p>
          {total >= meta.aguaMl ? (
            <p className="font-bold text-energia">Meta batida! 💧</p>
          ) : (
            <p className="text-sm text-zinc-400">faltam {formatarNumero(meta.aguaMl - total)} ml</p>
          )}
        </div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {botoes.map((b) => (
          <button
            key={b.rotulo}
            type="button"
            onClick={() => void somar(b.ml)}
            className="min-h-14 rounded-2xl bg-agua/15 text-lg font-bold text-agua active:bg-agua/30"
          >
            {b.rotulo}
          </button>
        ))}
        {agua.length > 0 && (
          <button
            type="button"
            onClick={() => void desfazerUltimaAgua(db, data)}
            className="min-h-14 rounded-2xl bg-zinc-800 font-semibold text-zinc-300"
          >
            Desfazer
          </button>
        )}
      </div>
    </Cartao>
  )
}

export function CartaoProteina({ refeicoes, meta }: { refeicoes: Refeicao[]; meta: MetasTipoDia }) {
  const total = totalProteina(refeicoes)
  const fora = refeicoes.filter((r) => r.dentroDoPlano === false).length
  return (
    <Cartao>
      <Titulo>Proteína</Titulo>
      <div className="mb-2 flex items-baseline justify-between">
        <p className="text-4xl font-black text-proteina tabular-nums">{formatarNumero(total)} g</p>
        <p className="text-zinc-400">de {meta.proteinaG} g</p>
      </div>
      <Barra fracao={total / meta.proteinaG} cor="bg-proteina" />
      <p className="mt-2 text-sm text-zinc-400">
        {total >= meta.proteinaG ? 'Meta batida! 💪' : `Faltam ${formatarNumero(meta.proteinaG - total)} g`}
        {fora > 0 ? ` · ${fora} refeição${fora > 1 ? 'ões' : ''} fora do plano` : ''}
      </p>
    </Cartao>
  )
}

/** Lembrete de pré e pós-treino em dia de treino. */
export function CartaoPosTreino({
  dados, tipo, refeicoes, treinoConcluido,
}: { dados: DadosBase; tipo: TipoDia; refeicoes: Refeicao[]; treinoConcluido: boolean }) {
  const avisos = avisosRefeicao(tipo, dados.perfil, dados.config, refeicoes)
  if (avisos.length === 0) return null
  const pos = avisos.find((a) => a.tipo === 'pos')
  const pre = avisos.find((a) => a.tipo === 'pre')
  if (pos?.tipo === 'pos' && pos.registrada) return null
  return (
    <Cartao className="ring-proteina/30">
      <Titulo>{treinoConcluido ? 'Agora: pós-treino' : 'Refeições do treino'}</Titulo>
      {pre && !treinoConcluido && (
        <p className="text-lg">
          <b>{pre.hora}</b> pré-treino, algo leve
        </p>
      )}
      {pos?.tipo === 'pos' && (
        <p className="text-lg">
          <b>{pos.hora}</b> {dados.perfil.treinoEmJejum ? 'café da manhã, ' : ''}pós-treino com uns{' '}
          <b className="text-proteina">{pos.proteinaG} g de proteína</b>
        </p>
      )}
      {treinoConcluido && (
        <Link to="/comida/nova" className="mt-3 grid min-h-14 place-items-center rounded-2xl bg-proteina text-lg font-black text-zinc-950">
          Registrar o pós-treino
        </Link>
      )}
    </Cartao>
  )
}
