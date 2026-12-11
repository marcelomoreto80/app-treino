import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { db } from '../../db/db'
import { justificarDia, removerJustificativa } from '../../domain/acoesRegistro'
import { horaDe } from '../../domain/alimentacao'
import { chaveData, formatarDiaLongo, somarDias } from '../../domain/datas'
import { linhaDoTempo, type TipoEvento } from '../../domain/linhaDoTempo'
import { Botao, CampoTexto, Cartao, Titulo } from '../componentes/base'
import { QuadroDia } from '../componentes/QuadroDia'
import type { DadosBase } from '../dados'
import { useStatusPeriodo } from '../status'

const ICONE: Record<TipoEvento, string> = { treino: '🏋️', agua: '💧', refeicao: '🍽️', peso: '⚖️', medidas: '📏' }

function LinhaDoTempo({ dados, data }: { dados: DadosBase; data: string }) {
  const eventos = useLiveQuery(async () => {
    const [sessoes, agua, refeicoes, pesos, medidas] = await Promise.all([
      db.sessoes.where('data').equals(data).toArray(),
      db.agua.where('data').equals(data).toArray(),
      db.refeicoes.where('data').equals(data).toArray(),
      db.pesos.where('data').equals(data).toArray(),
      db.medidas.where('data').equals(data).toArray(),
    ])
    return linhaDoTempo({ sessoes, agua, refeicoes, pesos, medidas, modelos: dados.modelos })
  }, [data, dados.modelos])
  if (!eventos) return null
  return (
    <Cartao>
      <Titulo>Linha do tempo</Titulo>
      {eventos.length === 0 ? (
        <p className="text-zinc-500">Nada registrado neste dia.</p>
      ) : (
        <ol className="relative space-y-3 border-l-2 border-zinc-800 pl-5">
          {eventos.map((e, i) => {
            const conteudo = (
              <>
                <span className="absolute -left-[1.05rem] grid h-8 w-8 place-items-center rounded-full bg-zinc-900 text-base">{ICONE[e.tipo]}</span>
                <p className="text-sm text-zinc-400">{horaDe(e.em)}</p>
                <p className="font-semibold">{e.titulo}</p>
                {e.detalhe && <p className="text-sm text-zinc-400">{e.detalhe}</p>}
              </>
            )
            return (
              <li key={i} className="relative">
                {e.link ? (
                  <Link to={e.link} className="block">
                    {conteudo}
                  </Link>
                ) : (
                  conteudo
                )}
              </li>
            )
          })}
        </ol>
      )}
    </Cartao>
  )
}

function Justificar({ data, motivoAtual, hoje }: { data: string; motivoAtual?: string; hoje: string }) {
  const [aberto, setAberto] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState<string>()
  if (data > hoje) return null
  if (motivoAtual !== undefined) {
    return (
      <Botao variante="secundario" onClick={() => void removerJustificativa(db, data)}>
        Tirar a justificativa
      </Botao>
    )
  }
  if (!aberto) {
    return (
      <Botao variante="secundario" onClick={() => setAberto(true)}>
        Justificar este dia
      </Botao>
    )
  }
  return (
    <Cartao>
      <Titulo>Justificar o dia</Titulo>
      <p className="mb-3 text-sm text-zinc-400">Um dia justificado não quebra a sua sequência. Use para doença, viagem ou imprevisto.</p>
      <CampoTexto rotulo="Motivo" tipo="text" valor={motivo} onChange={setMotivo} placeholder="Gripe" />
      {erro && <p className="mt-2 text-red-300">{erro}</p>}
      <Botao
        className="mt-3"
        onClick={async () => {
          setErro(undefined)
          try {
            await justificarDia(db, data, motivo, hoje)
            setAberto(false)
          } catch (e) {
            setErro((e as Error).message)
          }
        }}
      >
        Salvar justificativa
      </Botao>
    </Cartao>
  )
}

export function Dia({ dados }: { dados: DadosBase }) {
  const { data = '' } = useParams()
  const navegar = useNavigate()
  const [hoje] = useState(() => chaveData(new Date()))
  const valida = /^\d{4}-\d{2}-\d{2}$/.test(data)
  const [status] = useStatusPeriodo(dados, valida ? data : hoje, valida ? data : hoje, hoje) ?? []
  if (!valida) return <p>Dia inválido.</p>

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => navegar(`/dia/${somarDias(data, -1)}`, { replace: true })} aria-label="Dia anterior" className="h-12 w-12 rounded-full bg-zinc-900 text-xl">
          ‹
        </button>
        <div className="text-center">
          <h1 className="text-2xl font-black capitalize">{data === hoje ? 'Hoje' : formatarDiaLongo(data).split(',')[0]}</h1>
          <p className="text-sm text-zinc-400">{formatarDiaLongo(data).split(', ')[1]}</p>
        </div>
        <button
          type="button"
          onClick={() => navegar(`/dia/${somarDias(data, 1)}`, { replace: true })}
          aria-label="Próximo dia"
          disabled={data >= hoje}
          className="h-12 w-12 rounded-full bg-zinc-900 text-xl disabled:opacity-30"
        >
          ›
        </button>
      </div>
      {status && <QuadroDia status={status} titulo="Nota do dia" />}
      <LinhaDoTempo dados={dados} data={data} />
      {data <= hoje && (
        <Link to={`/comida?data=${data}`} className="block text-center font-semibold text-energia">
          Registrar água ou refeição neste dia
        </Link>
      )}
      {status && <Justificar data={data} motivoAtual={status.resumo.justificado} hoje={hoje} />}
      <Link to="/calendario" className="block py-2 text-center text-sm text-zinc-400">
        Ver calendário
      </Link>
    </div>
  )
}
