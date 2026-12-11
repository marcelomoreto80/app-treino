import type { StatusDia } from '../../domain/statusDia'
import { formatarLitros, formatarNumero } from '../../domain/numeros'
import { COR_FUNDO, NOME_COR } from '../status'
import { Cartao, Titulo } from './base'
import { Barra } from './visuais'

function Linha({ rotulo, valor, fracao, pontos, cor }: { rotulo: string; valor: string; fracao: number; pontos: string; cor: string }) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-sm">
        <span className="font-semibold">{rotulo}</span>
        <span className="text-zinc-400">
          {valor} · <b className="text-zinc-200">{pontos}</b>
        </span>
      </div>
      <Barra fracao={fracao} cor={cor} />
    </div>
  )
}

/** A nota única do dia: treino, água e alimentação somados numa cor. */
export function QuadroDia({ status, titulo = 'Seu dia' }: { status: StatusDia; titulo?: string }) {
  const { resumo: r, partes, pesos } = status
  const total = pesos.treino + pesos.agua + pesos.alimentacao
  const pts = (parte: number, peso: number) => `${Math.round(((parte * peso) / (total || 1)) * 100)}/${Math.round((peso / (total || 1)) * 100)}`
  return (
    <Cartao>
      <div className="mb-4 flex items-center justify-between">
        <Titulo>{titulo}</Titulo>
        <span className={`rounded-full px-3 py-1 text-sm font-bold ${COR_FUNDO[status.cor]}`}>{NOME_COR[status.cor]}</span>
      </div>
      <div className="flex items-center gap-5">
        <div className={`grid h-24 w-24 shrink-0 place-items-center rounded-full ${COR_FUNDO[status.cor]}`}>
          <span className="text-center leading-none">
            <span className="block text-4xl font-black tabular-nums">{status.pontos}</span>
            <span className="text-xs font-semibold">pontos</span>
          </span>
        </div>
        <div className="flex-1 space-y-3">
          {pesos.treino > 0 && (
            <Linha
              rotulo="Treino"
              valor={r.treinoConcluido ? 'feito' : 'falta'}
              fracao={partes.treino}
              pontos={pts(partes.treino, pesos.treino)}
              cor="bg-energia"
            />
          )}
          <Linha
            rotulo="Água"
            valor={`${formatarLitros(r.aguaMl)} de ${formatarLitros(r.meta.aguaMl)} L`}
            fracao={partes.agua}
            pontos={pts(partes.agua, pesos.agua)}
            cor="bg-agua"
          />
          <Linha
            rotulo="Alimentação"
            valor={`${formatarNumero(r.proteinaG)} de ${r.meta.proteinaG} g${r.alimentacaoOk ? ' ✓' : ''}`}
            fracao={r.alimentacaoOk ? 1 : Math.min(0.95, r.proteinaG / (r.meta.proteinaG || 1))}
            pontos={pts(partes.alimentacao, pesos.alimentacao)}
            cor="bg-proteina"
          />
        </div>
      </div>
      {pesos.treino === 0 && <p className="mt-3 text-sm text-zinc-400">Dia de descanso: só água e alimentação contam.</p>}
      {r.justificado !== undefined && <p className="mt-3 text-sm text-violet-300">Justificado: {r.justificado}</p>}
    </Cartao>
  )
}
