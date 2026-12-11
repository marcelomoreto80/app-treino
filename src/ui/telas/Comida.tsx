import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { db } from '../../db/db'
import type { Refeicao } from '../../db/tipos'
import { apagarAtalho, salvarAtalho } from '../../domain/acoesRegistro'
import { horaDe, metasDoDia, NOME_REFEICAO, ORDEM_REFEICOES, totalCalorias } from '../../domain/alimentacao'
import { chaveData, formatarDiaLongo, somarDias } from '../../domain/datas'
import { formatarNumero, lerNumeroBR } from '../../domain/numeros'
import { Botao, CampoTexto, Cartao, Titulo } from '../componentes/base'
import { CartaoAgua, CartaoProteina } from '../componentes/Cartoes'
import type { DadosBase } from '../dados'
import { useRegistrosDoDia } from '../dia'

function Miniatura({ foto }: { foto: Blob }) {
  const url = useMemo(() => URL.createObjectURL(foto), [foto])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  return <img src={url} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
}

function LinhaRefeicao({ r, calorias }: { r: Refeicao; calorias: boolean }) {
  return (
    <Link to={`/comida/${r.id}`} className="flex items-center gap-3 rounded-2xl bg-zinc-800/60 p-3">
      {r.foto && <Miniatura foto={r.foto} />}
      <div className="min-w-0 flex-1">
        <p className="text-sm text-zinc-400">
          {horaDe(r.em)} · {NOME_REFEICAO[r.tipo]}
          {r.posTreino ? ' · pós-treino' : ''}
        </p>
        <p className="truncate font-semibold">{r.descricao || 'Sem descrição'}</p>
      </div>
      <div className="text-right">
        <p className="font-bold text-proteina">{formatarNumero(r.proteinaG)} g</p>
        {calorias && r.caloriasKcal !== undefined && <p className="text-xs text-zinc-400">{r.caloriasKcal} kcal</p>}
      </div>
      {r.dentroDoPlano !== undefined && <span className="text-xl">{r.dentroDoPlano ? '👍' : '👎'}</span>}
    </Link>
  )
}

function Atalhos() {
  const atalhos = useLiveQuery(() => db.atalhos.orderBy('nome').toArray()) ?? []
  const [nome, setNome] = useState('')
  const [proteina, setProteina] = useState('')
  const [erro, setErro] = useState<string>()

  async function adicionar() {
    setErro(undefined)
    try {
      await salvarAtalho(db, { nome, proteinaG: lerNumeroBR(proteina) ?? -1 })
      setNome('')
      setProteina('')
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  return (
    <Cartao>
      <Titulo>Meus atalhos</Titulo>
      <ul className="mb-4 space-y-1">
        {atalhos.map((a) => (
          <li key={a.id} className="flex items-center justify-between">
            <span>
              {a.nome} <span className="text-proteina">= {formatarNumero(a.proteinaG)} g</span>
            </span>
            <button type="button" onClick={() => void apagarAtalho(db, a.id!)} className="min-h-10 px-3 text-sm text-red-300">
              Apagar
            </button>
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-[2fr_1fr] gap-2">
        <CampoTexto rotulo="Alimento" tipo="text" valor={nome} onChange={setNome} placeholder="Iogurte grego" />
        <CampoTexto rotulo="Proteína" sufixo="g" valor={proteina} onChange={setProteina} placeholder="10" />
      </div>
      {erro && <p className="mt-2 text-red-300">{erro}</p>}
      <Botao variante="secundario" className="mt-3" onClick={() => void adicionar()}>
        Adicionar atalho
      </Botao>
    </Cartao>
  )
}

export function Comida({ dados }: { dados: DadosBase }) {
  const [params, setParams] = useSearchParams()
  const [hoje] = useState(() => chaveData(new Date()))
  const data = params.get('data') ?? hoje
  const reg = useRegistrosDoDia(data)
  const meta = metasDoDia(data, dados.modelos, dados.config, dados.metas)
  const irPara = (d: string) => setParams(d === hoje ? {} : { data: d })

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => irPara(somarDias(data, -1))} className="h-12 w-12 rounded-full bg-zinc-900 text-xl" aria-label="Dia anterior">
          ‹
        </button>
        <div className="text-center">
          <h1 className="text-2xl font-black">{data === hoje ? 'Hoje' : 'Comida'}</h1>
          <p className="text-sm capitalize text-zinc-400">{formatarDiaLongo(data)}</p>
        </div>
        <button
          type="button"
          onClick={() => irPara(somarDias(data, 1))}
          disabled={data >= hoje}
          className="h-12 w-12 rounded-full bg-zinc-900 text-xl disabled:opacity-30"
          aria-label="Próximo dia"
        >
          ›
        </button>
      </div>

      {reg && (
        <>
          <CartaoProteina refeicoes={reg.refeicoes} meta={meta} />
          <Cartao>
            <div className="mb-3 flex items-center justify-between">
              <Titulo>Refeições</Titulo>
              {dados.config.caloriasLigadas && (
                <span className="text-sm text-zinc-400">
                  {totalCalorias(reg.refeicoes)}
                  {meta.caloriasKcal ? ` / ${meta.caloriasKcal}` : ''} kcal
                </span>
              )}
            </div>
            <div className="space-y-2">
              {ORDEM_REFEICOES.flatMap((t) => reg.refeicoes.filter((r) => r.tipo === t)).map((r) => (
                <LinhaRefeicao key={r.id} r={r} calorias={dados.config.caloriasLigadas} />
              ))}
              {reg.refeicoes.length === 0 && <p className="text-zinc-500">Nada registrado ainda.</p>}
            </div>
            <Link
              to={`/comida/nova${data === hoje ? '' : `?data=${data}`}`}
              className="mt-4 grid min-h-14 place-items-center rounded-2xl bg-energia text-lg font-black text-zinc-950"
            >
              + Refeição
            </Link>
          </Cartao>
          <CartaoAgua dados={dados} agua={reg.agua} meta={meta} data={data} hoje={hoje} />
        </>
      )}
      <Atalhos />
    </div>
  )
}
