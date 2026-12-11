import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { chaveData } from '../../domain/datas'
import { gradeDoMes, melhorSequencia, sequenciaAtual, treinosNoMes, type CorDia, type StatusDia } from '../../domain/statusDia'
import { Cartao, Chip, Titulo } from '../componentes/base'
import type { DadosBase } from '../dados'
import { COR_FUNDO, NOME_COR, useStatusPeriodo } from '../status'

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const SEMANA = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']
const LEGENDA: CorDia[] = ['verde', 'amarelo', 'vermelho', 'azul', 'cinza', 'justificado']

function Legenda() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-zinc-300">
      {LEGENDA.map((c) => (
        <span key={c} className="flex items-center gap-1.5">
          <span className={`inline-block h-3.5 w-3.5 rounded ${COR_FUNDO[c]}`} />
          {NOME_COR[c]}
        </span>
      ))}
    </div>
  )
}

function Mes({ ano, mes, status, hoje }: { ano: number; mes: number; status: Map<string, StatusDia>; hoje: string }) {
  return (
    <div>
      <div className="mb-1 grid grid-cols-7 gap-1.5 text-center text-xs text-zinc-500">
        {SEMANA.map((l, i) => (
          <span key={i}>{l}</span>
        ))}
      </div>
      <div className="space-y-1.5">
        {gradeDoMes(ano, mes).map((semana, i) => (
          <div key={i} className="grid grid-cols-7 gap-1.5">
            {semana.map((d, j) => {
              if (!d) return <span key={j} />
              const s = status.get(d)
              return (
                <Link
                  key={d}
                  to={`/dia/${d}`}
                  aria-label={`${Number(d.slice(8))} de ${MESES[mes - 1]}: ${s ? NOME_COR[s.cor] : ''}`}
                  className={`grid aspect-square place-items-center rounded-xl text-base font-bold ${COR_FUNDO[s?.cor ?? 'futuro']} ${d === hoje ? 'outline-2 outline-offset-2 outline-zinc-50' : ''}`}
                >
                  {Number(d.slice(8))}
                </Link>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

function MiniMes({ ano, mes, status, onAbrir }: { ano: number; mes: number; status: Map<string, StatusDia>; onAbrir: () => void }) {
  return (
    <button type="button" onClick={onAbrir} className="rounded-2xl bg-zinc-800/50 p-2 text-left active:bg-zinc-800">
      <p className="mb-1 text-xs font-semibold capitalize text-zinc-400">{MESES[mes - 1].slice(0, 3)}</p>
      <div className="space-y-0.5">
        {gradeDoMes(ano, mes).map((semana, i) => (
          <div key={i} className="grid grid-cols-7 gap-0.5">
            {semana.map((d, j) => (
              <span key={j} className={`aspect-square rounded-[3px] ${d ? COR_FUNDO[status.get(d)?.cor ?? 'futuro'] : ''}`} />
            ))}
          </div>
        ))}
      </div>
    </button>
  )
}

export function Calendario({ dados }: { dados: DadosBase }) {
  const [hoje] = useState(() => chaveData(new Date()))
  const [params, setParams] = useSearchParams()
  const navegar = useNavigate()
  const modo = params.get('ver') === 'ano' ? 'ano' : 'mes'
  const [anoHoje, mesHoje] = hoje.split('-').map(Number)
  const ano = Number(params.get('ano') ?? anoHoje)
  const mes = Number(params.get('mes') ?? mesHoje)
  // no ano corrente, carrega desde o início do plano para a sequência não zerar na virada do ano
  const inicio = ano === anoHoje && dados.perfil.inicioPlano < `${ano}-01-01` ? dados.perfil.inicioPlano : `${ano}-01-01`
  const todos = useStatusPeriodo(dados, inicio, `${ano}-12-31`, hoje) ?? []
  const dias = todos.filter((d) => d.data.startsWith(String(ano)))
  const mapa = new Map(dias.map((d) => [d.data, d]))
  const ateHoje = todos.filter((d) => d.data <= hoje)
  const doMes = treinosNoMes(dias, `${ano}-${String(mes).padStart(2, '0')}-01`, hoje)

  const ir = (a: number, m: number, ver = modo) => {
    if (m < 1) return ir(a - 1, 12, ver)
    if (m > 12) return ir(a + 1, 1, ver)
    setParams({ ver, ano: String(a), mes: String(m) }, { replace: true })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => navegar(-1)} className="h-12 rounded-full bg-zinc-900 px-4 text-sm font-semibold">
          ‹ Voltar
        </button>
        <div className="flex gap-2">
          <Chip ativo={modo === 'mes'} onClick={() => ir(ano, mes, 'mes')}>
            Mês
          </Chip>
          <Chip ativo={modo === 'ano'} onClick={() => ir(ano, mes, 'ano')}>
            Ano
          </Chip>
        </div>
      </div>

      <Cartao>
        <div className="mb-4 flex items-center justify-between">
          <button
            type="button"
            aria-label="Anterior"
            onClick={() => (modo === 'mes' ? ir(ano, mes - 1) : ir(ano - 1, mes))}
            className="h-12 w-12 rounded-full bg-zinc-800 text-xl"
          >
            ‹
          </button>
          <h1 className="text-xl font-black capitalize">{modo === 'mes' ? `${MESES[mes - 1]} ${ano}` : ano}</h1>
          <button
            type="button"
            aria-label="Próximo"
            onClick={() => (modo === 'mes' ? ir(ano, mes + 1) : ir(ano + 1, mes))}
            className="h-12 w-12 rounded-full bg-zinc-800 text-xl"
          >
            ›
          </button>
        </div>
        {modo === 'mes' ? (
          <Mes ano={ano} mes={mes} status={mapa} hoje={hoje} />
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {MESES.map((_, i) => (
              <MiniMes key={i} ano={ano} mes={i + 1} status={mapa} onAbrir={() => ir(ano, i + 1, 'mes')} />
            ))}
          </div>
        )}
      </Cartao>

      <Cartao>
        <Titulo>{modo === 'mes' ? 'No mês' : `Em ${ano}`}</Titulo>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div>
            <p className="text-3xl font-black text-energia">{modo === 'mes' ? `${doMes.feitos}/${doMes.planejados}` : dias.filter((d) => d.resumo.treinoConcluido).length}</p>
            <p className="text-xs text-zinc-400">treinos</p>
          </div>
          <div>
            <p className="text-3xl font-black">{ano === anoHoje ? sequenciaAtual(ateHoje) : '–'}</p>
            <p className="text-xs text-zinc-400">sequência atual</p>
          </div>
          <div>
            <p className="text-3xl font-black">{melhorSequencia(ateHoje)}</p>
            <p className="text-xs text-zinc-400">melhor sequência</p>
          </div>
        </div>
      </Cartao>

      <Cartao>
        <Titulo>Cores</Titulo>
        <Legenda />
        <p className="mt-3 text-sm text-zinc-400">
          Verde a partir de {dados.config.limitesCor.verde} pontos, amarelo a partir de {dados.config.limitesCor.amarelo}. Treino vale{' '}
          {dados.config.pesosPontuacao.treino}, água {dados.config.pesosPontuacao.agua} e alimentação {dados.config.pesosPontuacao.alimentacao}.
          Toque num dia para ver a linha do tempo ou justificar.
        </p>
      </Cartao>
    </div>
  )
}
