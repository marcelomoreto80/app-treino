import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { db } from '../../db/db'
import type { Refeicao, TipoRefeicao } from '../../db/tipos'
import { apagarRefeicao, salvarRefeicao } from '../../domain/acoesRegistro'
import { horaDe, NOME_REFEICAO, ORDEM_REFEICOES, sugerirTipoRefeicao } from '../../domain/alimentacao'
import { chaveData, dataDaChave, formatarDiaLongo } from '../../domain/datas'
import { formatarNumero, lerNumeroBR } from '../../domain/numeros'
import { Botao, CampoTexto, Cartao, Chip, Titulo } from '../componentes/base'
import type { DadosBase } from '../dados'
import { comprimirFoto } from '../dia'

function Previa({ foto, onRemover }: { foto: Blob; onRemover: () => void }) {
  const url = useMemo(() => URL.createObjectURL(foto), [foto])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  return (
    <div className="relative">
      <img src={url} alt="Foto da refeição" className="max-h-60 w-full rounded-2xl object-cover" />
      <button type="button" onClick={onRemover} className="absolute right-2 top-2 h-10 rounded-full bg-black/70 px-3 text-sm">
        Remover foto
      </button>
    </div>
  )
}

function Formulario({ dados, existente, dataInicial }: { dados: DadosBase; existente?: Refeicao; dataInicial: string }) {
  const navegar = useNavigate()
  const atalhos = useLiveQuery(() => db.atalhos.toArray().then((l) => l.sort((a, b) => b.usos - a.usos || a.nome.localeCompare(b.nome)))) ?? []
  const [agora] = useState(() => new Date())
  const ehHoje = dataInicial === chaveData(agora)
  const [hora, setHora] = useState(existente ? horaDe(existente.em) : ehHoje ? horaDe(agora.getTime()) : '12:00')
  const [tipo, setTipo] = useState<TipoRefeicao>(existente?.tipo ?? sugerirTipoRefeicao(hora, dados.perfil))
  const [descricao, setDescricao] = useState(existente?.descricao ?? '')
  const [proteina, setProteina] = useState(existente ? String(existente.proteinaG) : '')
  const [calorias, setCalorias] = useState(existente?.caloriasKcal !== undefined ? String(existente.caloriasKcal) : '')
  const [noPlano, setNoPlano] = useState<boolean | undefined>(existente?.dentroDoPlano)
  const [foto, setFoto] = useState<Blob | undefined>(existente?.foto)
  const [usados, setUsados] = useState<number[]>([])
  const [erro, setErro] = useState<string>()

  function usarAtalho(id: number) {
    const a = atalhos.find((x) => x.id === id)
    if (!a) return
    setUsados((u) => [...u, id])
    setProteina(String((lerNumeroBR(proteina) ?? 0) + a.proteinaG))
    if (a.caloriasKcal !== undefined) setCalorias(String((lerNumeroBR(calorias) ?? 0) + a.caloriasKcal))
    setDescricao((d) => (d.trim() ? `${d.trim()}, ${a.nome}` : a.nome))
  }

  async function salvar() {
    setErro(undefined)
    const [h, m] = hora.split(':').map(Number)
    const dia = dataDaChave(existente?.data ?? dataInicial)
    dia.setHours(h, m, 0, 0)
    try {
      await salvarRefeicao(
        db,
        {
          em: dia.getTime(),
          tipo,
          descricao,
          proteinaG: lerNumeroBR(proteina) ?? 0,
          caloriasKcal: dados.config.caloriasLigadas ? lerNumeroBR(calorias) : existente?.caloriasKcal,
          dentroDoPlano: noPlano,
          foto,
        },
        existente?.id,
        usados,
      )
      navegar(-1)
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-3xl font-black">{existente ? 'Editar refeição' : 'Nova refeição'}</h1>
        <p className="text-sm capitalize text-zinc-400">{formatarDiaLongo(existente?.data ?? dataInicial)}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {ORDEM_REFEICOES.map((t) => (
          <Chip key={t} ativo={tipo === t} onClick={() => setTipo(t)}>
            {NOME_REFEICAO[t]}
          </Chip>
        ))}
      </div>

      {atalhos.length > 0 && (
        <Cartao>
          <Titulo>Atalhos (toque para somar)</Titulo>
          <div className="flex flex-wrap gap-2">
            {atalhos.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => usarAtalho(a.id!)}
                className="min-h-12 rounded-2xl bg-proteina/15 px-4 font-semibold text-proteina active:bg-proteina/30"
              >
                {a.nome} · {formatarNumero(a.proteinaG)} g
              </button>
            ))}
          </div>
        </Cartao>
      )}

      <div className="grid grid-cols-2 gap-3">
        <CampoTexto rotulo="Proteína" sufixo="g" valor={proteina} onChange={setProteina} placeholder="0" />
        <CampoTexto rotulo="Hora" tipo="time" valor={hora} onChange={setHora} />
      </div>
      {dados.config.caloriasLigadas && (
        <CampoTexto rotulo="Calorias" sufixo="kcal" tipo="numeric" valor={calorias} onChange={setCalorias} />
      )}
      <CampoTexto rotulo="O que comeu" tipo="text" valor={descricao} onChange={setDescricao} placeholder="Ovos mexidos e pão" />

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setNoPlano(noPlano === true ? undefined : true)}
          className={`min-h-16 rounded-2xl text-lg font-bold ${noPlano === true ? 'bg-energia text-zinc-950' : 'bg-zinc-800'}`}
        >
          👍 No plano
        </button>
        <button
          type="button"
          onClick={() => setNoPlano(noPlano === false ? undefined : false)}
          className={`min-h-16 rounded-2xl text-lg font-bold ${noPlano === false ? 'bg-orange-500 text-zinc-950' : 'bg-zinc-800'}`}
        >
          👎 Fora do plano
        </button>
      </div>

      {foto ? (
        <Previa foto={foto} onRemover={() => setFoto(undefined)} />
      ) : (
        <label className="grid min-h-14 cursor-pointer place-items-center rounded-2xl bg-zinc-800 font-semibold">
          📷 Foto (opcional)
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (f) setFoto(await comprimirFoto(f))
            }}
          />
        </label>
      )}

      {erro && <p className="rounded-2xl bg-red-500/15 p-3 font-semibold text-red-300">{erro}</p>}
      <Botao onClick={() => void salvar()}>Salvar</Botao>
      {existente && (
        <button
          type="button"
          onClick={async () => {
            await apagarRefeicao(db, existente.id!)
            navegar(-1)
          }}
          className="min-h-12 w-full text-red-300"
        >
          Apagar refeição
        </button>
      )}
    </div>
  )
}

export function FormRefeicao({ dados }: { dados: DadosBase }) {
  const { id } = useParams()
  const [params] = useSearchParams()
  const [hoje] = useState(() => chaveData(new Date()))
  const existente = useLiveQuery(async () => (id ? ((await db.refeicoes.get(Number(id))) ?? null) : null), [id])
  if (id && existente === undefined) return <p className="text-zinc-500">Carregando…</p>
  if (id && existente === null) return <p>Refeição não encontrada.</p>
  return <Formulario dados={dados} existente={existente ?? undefined} dataInicial={params.get('data') ?? hoje} />
}
