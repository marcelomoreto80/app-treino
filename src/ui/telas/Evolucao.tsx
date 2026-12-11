import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { db } from '../../db/db'
import type { FotoProgresso } from '../../db/tipos'
import {
  apagarBio, apagarFoto, apagarMedidas, apagarPeso, registrarBio, registrarMedidas, registrarPeso, salvarFoto,
} from '../../domain/acoesRegistro'
import { chaveData, formatarDataBR, somarDias } from '../../domain/datas'
import {
  CAMPOS_BIO, CAMPOS_MEDIDAS, mediaMovel7, resumoMedidas, resumoSemanal, variacaoBio, variacaoMedia,
  type CampoBio, type CampoMedida,
} from '../../domain/evolucao'
import { formatarLitros, formatarNumero, lerNumeroBR } from '../../domain/numeros'
import { inicioDaSemana } from '../../domain/statusDia'
import { tendencias } from '../../domain/tendencias'
import { Botao, CampoTexto, Cartao, Chip, Titulo } from '../componentes/base'
import { GraficoLinha } from '../componentes/Graficos'
import { Barra, ImagemBlob } from '../componentes/visuais'
import type { DadosBase } from '../dados'
import { comprimirFoto } from '../dia'
import { useStatusPeriodo } from '../status'

type Aba = 'peso' | 'medidas' | 'bio' | 'fotos'
const ABAS: [Aba, string][] = [['peso', 'Peso'], ['medidas', 'Medidas'], ['bio', 'Bio'], ['fotos', 'Fotos']]

/** "−1,2 kg" em verde quando cai (para peso, cintura e gordura, cair é bom). */
function Variacao({ valor, unidade, bomSubir = false }: { valor?: number; unidade: string; bomSubir?: boolean }) {
  if (valor === undefined) return <span className="text-zinc-500">–</span>
  const bom = valor === 0 ? undefined : bomSubir ? valor > 0 : valor < 0
  const cor = bom === undefined ? 'text-zinc-300' : bom ? 'text-energia' : 'text-orange-400'
  return (
    <span className={`font-bold tabular-nums ${cor}`}>
      {valor > 0 ? '+' : ''}
      {formatarNumero(valor)} {unidade}
    </span>
  )
}

function Erro({ texto }: { texto?: string }) {
  return texto ? <p className="mt-2 font-semibold text-red-300">{texto}</p> : null
}

// ---------- Resumo da semana ----------

function ResumoDaSemana({ dados, hoje }: { dados: DadosBase; hoje: string }) {
  const [inicio, setInicio] = useState(() => inicioDaSemana(hoje))
  const fim = somarDias(inicio, 6)
  const dias = useStatusPeriodo(dados, inicio, fim, hoje)
  const pesos = useLiveQuery(() => db.pesos.where('data').between(somarDias(inicio, -7), fim, true, true).toArray(), [inicio, fim])
  const medidas = useLiveQuery(() => db.medidas.toArray())
  if (!dias || !pesos || !medidas) return null
  const r = resumoSemanal(inicio, dias, pesos, medidas, hoje)
  const atual = inicio === inicioDaSemana(hoje)

  return (
    <Cartao>
      <div className="mb-3 flex items-center justify-between">
        <button type="button" aria-label="Semana anterior" onClick={() => setInicio(somarDias(inicio, -7))} className="h-10 w-10 rounded-full bg-zinc-800">
          ‹
        </button>
        <div className="text-center">
          <Titulo>{atual ? 'Esta semana' : 'Resumo da semana'}</Titulo>
          <p className="-mt-2 text-xs text-zinc-500">
            {formatarDataBR(inicio).slice(0, 5)} a {formatarDataBR(fim).slice(0, 5)}
          </p>
        </div>
        <button
          type="button"
          aria-label="Próxima semana"
          disabled={atual}
          onClick={() => setInicio(somarDias(inicio, 7))}
          className="h-10 w-10 rounded-full bg-zinc-800 disabled:opacity-30"
        >
          ›
        </button>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        <div>
          <dt className="text-xs text-zinc-400">Treinos</dt>
          <dd className="text-2xl font-black text-energia">
            {r.treinos.feitos}/{r.treinos.planejados}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-400">Dias completos</dt>
          <dd className="text-2xl font-black">{r.diasVerdes}</dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-400">Água por dia</dt>
          <dd className="text-2xl font-black text-agua">{r.diasComDados ? `${formatarLitros(r.aguaMediaMl)} L` : '–'}</dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-400">Proteína na meta</dt>
          <dd className="text-2xl font-black text-proteina">
            {r.diasProteinaOk} {r.diasProteinaOk === 1 ? 'dia' : 'dias'}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-400">Peso médio</dt>
          <dd className="text-lg">
            <b className="text-2xl font-black">{r.pesoMedio !== undefined ? `${formatarNumero(r.pesoMedio)} kg` : '–'}</b>{' '}
            {r.variacaoPeso !== undefined && <Variacao valor={r.variacaoPeso} unidade="kg" />}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-400">Cintura</dt>
          <dd className="text-lg">
            <Variacao valor={r.variacaoCintura} unidade="cm" />
          </dd>
        </div>
      </dl>
    </Cartao>
  )
}

// ---------- Tendências ----------

function Tendencias({ dados, hoje }: { dados: DadosBase; hoje: string }) {
  const dias = useStatusPeriodo(dados, dados.perfil.inicioPlano, hoje, hoje)
  const pesos = useLiveQuery(() => db.pesos.toArray())
  if (!dias || !pesos) return null
  const r = tendencias(dias, pesos, hoje)
  return (
    <Cartao>
      <Titulo>Tendências</Titulo>
      {r.diasComDados < r.minimoDias ? (
        <>
          <p className="text-zinc-300">
            As tendências aparecem com {r.minimoDias} dias registrados. Você tem {r.diasComDados}.
          </p>
          <div className="mt-3">
            <Barra fracao={r.diasComDados / r.minimoDias} cor="bg-energia" />
          </div>
        </>
      ) : r.itens.length === 0 ? (
        <p className="text-zinc-300">Ainda nenhuma diferença clara nos seus registros. Elas aparecem aqui quando surgirem.</p>
      ) : (
        <ul className="space-y-3">
          {r.itens.map((t) => (
            <li key={t.id}>
              <p className="font-semibold">{t.texto}</p>
              <p className="text-xs text-zinc-500">Com base em {t.base}.</p>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-zinc-500">São tendências nos seus registros, não causa e efeito.</p>
    </Cartao>
  )
}

// ---------- Peso ----------

function AbaPeso({ dados, hoje }: { dados: DadosBase; hoje: string }) {
  const pesos = useLiveQuery(() => db.pesos.orderBy('em').toArray()) ?? []
  const [periodo, setPeriodo] = useState<30 | 90 | 0>(90)
  const [kg, setKg] = useState('')
  const [erro, setErro] = useState<string>()
  const serie = mediaMovel7(pesos)
  const visivel = periodo ? serie.filter((p) => p.data >= somarDias(hoje, -periodo)) : serie
  const ultimo = serie.at(-1)

  async function salvar() {
    setErro(undefined)
    try {
      await registrarPeso(db, lerNumeroBR(kg) ?? 0)
      setKg('')
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  return (
    <div className="space-y-4">
      <Cartao>
        <div className="grid grid-cols-[1fr_auto] items-end gap-2">
          <CampoTexto rotulo="Peso de hoje" sufixo="kg" valor={kg} onChange={setKg} placeholder="82,5" />
          <Botao className="w-auto" onClick={() => void salvar()}>
            Salvar
          </Botao>
        </div>
        <Erro texto={erro} />
        <p className="mt-2 text-sm text-zinc-400">Pese ao acordar, depois do banheiro. O peso oscila de um dia para o outro; a média de 7 dias mostra a tendência.</p>
      </Cartao>

      <Cartao>
        <div className="mb-3 flex items-end justify-between">
          <div>
            <Titulo>Média de 7 dias</Titulo>
            <p className="-mt-2 text-4xl font-black tabular-nums">{ultimo ? `${formatarNumero(ultimo.media)} kg` : '–'}</p>
          </div>
          <div className="text-right text-sm">
            <p>
              7 dias: <Variacao valor={variacaoMedia(serie, 7)} unidade="kg" />
            </p>
            <p>
              30 dias: <Variacao valor={variacaoMedia(serie, 30)} unidade="kg" />
            </p>
            <p>
              Início:{' '}
              <Variacao valor={ultimo ? Math.round((ultimo.media - dados.perfil.pesoInicialKg) * 10) / 10 : undefined} unidade="kg" />
            </p>
          </div>
        </div>
        <div className="mb-2 flex gap-2">
          {([[30, '30 dias'], [90, '90 dias'], [0, 'Tudo']] as const).map(([v, r]) => (
            <Chip key={v} ativo={periodo === v} onClick={() => setPeriodo(v)}>
              {r}
            </Chip>
          ))}
        </div>
        <GraficoLinha
          dados={visivel}
          unidade="kg"
          series={[
            { chave: 'kg', nome: 'Pesagem', cor: '#a1a1aa', soPontos: true },
            { chave: 'media', nome: 'Média 7 dias', cor: '#a3e635' },
          ]}
        />
      </Cartao>

      <Cartao>
        <Titulo>Pesagens</Titulo>
        <ul className="divide-y divide-zinc-800">
          {[...pesos].reverse().slice(0, 15).map((p) => (
            <li key={p.id} className="flex items-center justify-between py-2">
              <span>
                {formatarDataBR(p.data)} <b className="ml-2">{formatarNumero(p.kg)} kg</b>
              </span>
              <button type="button" onClick={() => void apagarPeso(db, p.id!)} className="min-h-10 px-3 text-sm text-red-300">
                Apagar
              </button>
            </li>
          ))}
        </ul>
      </Cartao>
    </div>
  )
}

// ---------- Medidas ----------

function AbaMedidas() {
  const medidas = useLiveQuery(() => db.medidas.orderBy('em').toArray()) ?? []
  const [valores, setValores] = useState<Record<string, string>>({})
  const [erro, setErro] = useState<string>()
  const [campo, setCampo] = useState<CampoMedida>('cinturaCm')
  const resumo = resumoMedidas(medidas)

  async function salvar() {
    setErro(undefined)
    const preenchidas = Object.fromEntries(
      CAMPOS_MEDIDAS.map(([k]) => [k, lerNumeroBR(valores[k] ?? '')]).filter(([, v]) => v !== undefined),
    )
    try {
      await registrarMedidas(db, preenchidas)
      setValores({})
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  const serie = medidas.filter((m) => m[campo] !== undefined).map((m) => ({ data: m.data, valor: m[campo] }))

  return (
    <div className="space-y-4">
      {resumo.length > 0 && (
        <Cartao>
          <Titulo>Agora</Titulo>
          <div className="grid grid-cols-2 gap-3">
            {resumo.map((r) => (
              <div key={r.campo} className="rounded-2xl bg-zinc-800/60 p-3">
                <p className="text-sm text-zinc-400">{r.nome}</p>
                <p className="text-2xl font-black">{formatarNumero(r.atual)} cm</p>
                <p className="text-sm">
                  <Variacao valor={r.variacao} unidade="cm" bomSubir={r.campo === 'bracoCm' || r.campo === 'peitoCm'} />
                </p>
              </div>
            ))}
          </div>
        </Cartao>
      )}

      <Cartao>
        <Titulo>Nova medição</Titulo>
        <div className="grid grid-cols-2 gap-2">
          {CAMPOS_MEDIDAS.map(([k, nome]) => (
            <CampoTexto key={k} rotulo={nome} sufixo="cm" valor={valores[k] ?? ''} onChange={(v) => setValores((x) => ({ ...x, [k]: v }))} />
          ))}
        </div>
        <Erro texto={erro} />
        <Botao className="mt-3" onClick={() => void salvar()}>
          Salvar medidas
        </Botao>
        <p className="mt-2 text-sm text-zinc-400">Preencha só o que mediu. Meça sempre no mesmo lugar, de manhã. Cintura na altura do umbigo.</p>
      </Cartao>

      <Cartao>
        <Titulo>Gráfico</Titulo>
        <div className="mb-2 flex flex-wrap gap-2">
          {CAMPOS_MEDIDAS.map(([k, nome]) => (
            <Chip key={k} ativo={campo === k} onClick={() => setCampo(k)}>
              {nome}
            </Chip>
          ))}
        </div>
        <GraficoLinha dados={serie} unidade="cm" series={[{ chave: 'valor', nome: 'Medida', cor: '#f472b6' }]} />
      </Cartao>

      {medidas.length > 0 && (
        <Cartao>
          <Titulo>Histórico</Titulo>
          <ul className="divide-y divide-zinc-800">
            {[...medidas].reverse().map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2 py-2">
                <span className="text-sm">
                  <b>{formatarDataBR(m.data)}</b>{' '}
                  {CAMPOS_MEDIDAS.filter(([k]) => m[k] !== undefined)
                    .map(([k, nome]) => `${nome.toLowerCase()} ${formatarNumero(m[k] as number)}`)
                    .join(', ')}
                </span>
                <button type="button" onClick={() => void apagarMedidas(db, m.id!)} className="min-h-10 shrink-0 px-3 text-sm text-red-300">
                  Apagar
                </button>
              </li>
            ))}
          </ul>
        </Cartao>
      )}
    </div>
  )
}

// ---------- Bioimpedância ----------

function AbaBio() {
  const registros = useLiveQuery(() => db.bio.orderBy('data').toArray()) ?? []
  const [valores, setValores] = useState<Record<string, string>>({})
  const [erro, setErro] = useState<string>()
  const [campo, setCampo] = useState<CampoBio>('gorduraPct')
  const variacao = variacaoBio(registros)
  const ultimo = registros.at(-1)
  const unidadeDe = (c: CampoBio) => CAMPOS_BIO.find(([k]) => k === c)?.[2] ?? ''

  async function salvar() {
    setErro(undefined)
    const preenchidos = Object.fromEntries(
      CAMPOS_BIO.map(([k]) => [k, lerNumeroBR(valores[k] ?? '')]).filter(([, v]) => v !== undefined),
    )
    try {
      await registrarBio(db, preenchidos)
      setValores({})
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  return (
    <div className="space-y-4">
      {ultimo && (
        <Cartao>
          <Titulo>Última, em {formatarDataBR(ultimo.data)}</Titulo>
          <div className="grid grid-cols-2 gap-3">
            {CAMPOS_BIO.filter(([k]) => ultimo[k] !== undefined).map(([k, nome, un]) => (
              <div key={k} className="rounded-2xl bg-zinc-800/60 p-3">
                <p className="text-sm text-zinc-400">{nome}</p>
                <p className="text-2xl font-black">
                  {formatarNumero(ultimo[k] as number)} {un}
                </p>
                <p className="text-sm">
                  <Variacao valor={variacao[k]} unidade={un} bomSubir={k === 'massaMuscularKg' || k === 'massaMagraKg' || k === 'aguaPct'} />
                </p>
              </div>
            ))}
          </div>
        </Cartao>
      )}

      <Cartao>
        <Titulo>Nova bioimpedância</Titulo>
        <div className="grid grid-cols-2 gap-2">
          {CAMPOS_BIO.map(([k, nome, un]) => (
            <CampoTexto key={k} rotulo={nome} sufixo={un || undefined} valor={valores[k] ?? ''} onChange={(v) => setValores((x) => ({ ...x, [k]: v }))} />
          ))}
        </div>
        <Erro texto={erro} />
        <Botao className="mt-3" onClick={() => void salvar()}>
          Salvar bioimpedância
        </Botao>
        <p className="mt-2 text-sm text-zinc-400">Balanças de bioimpedância variam com a hidratação. Compare sempre no mesmo horário, em jejum.</p>
      </Cartao>

      <Cartao>
        <Titulo>Gráfico</Titulo>
        <div className="mb-2 flex flex-wrap gap-2">
          {CAMPOS_BIO.map(([k, nome]) => (
            <Chip key={k} ativo={campo === k} onClick={() => setCampo(k)}>
              {nome}
            </Chip>
          ))}
        </div>
        <GraficoLinha
          dados={registros.filter((r) => r[campo] !== undefined).map((r) => ({ data: r.data, valor: r[campo] }))}
          unidade={unidadeDe(campo)}
          series={[{ chave: 'valor', nome: 'Valor', cor: '#38bdf8' }]}
        />
      </Cartao>

      {registros.length > 0 && (
        <Cartao>
          <Titulo>Histórico</Titulo>
          <ul className="divide-y divide-zinc-800">
            {[...registros].reverse().map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 py-2">
                <span className="text-sm">
                  <b>{formatarDataBR(r.data)}</b>{' '}
                  {CAMPOS_BIO.filter(([k]) => r[k] !== undefined)
                    .map(([k, nome, un]) => `${nome.toLowerCase()} ${formatarNumero(r[k] as number)}${un ? ` ${un}` : ''}`)
                    .join(', ')}
                </span>
                <button type="button" onClick={() => void apagarBio(db, r.id!)} className="min-h-10 shrink-0 px-3 text-sm text-red-300">
                  Apagar
                </button>
              </li>
            ))}
          </ul>
        </Cartao>
      )}
    </div>
  )
}

// ---------- Fotos ----------

const POSES: [FotoProgresso['pose'], string][] = [['frente', 'Frente'], ['lado', 'Lado'], ['costas', 'Costas']]

function AbaFotos() {
  const fotos = useLiveQuery(() => db.fotos.orderBy('data').toArray()) ?? []
  const [pose, setPose] = useState<FotoProgresso['pose']>('frente')
  const [erro, setErro] = useState<string>()
  const [antes, setAntes] = useState<string>()
  const [depois, setDepois] = useState<string>()
  const daPose = fotos.filter((f) => f.pose === pose)
  const datas = [...new Set(daPose.map((f) => f.data))]
  const dataAntes = antes && datas.includes(antes) ? antes : datas[0]
  const dataDepois = depois && datas.includes(depois) ? depois : datas.at(-1)
  const fotoDe = (d?: string) => daPose.filter((f) => f.data === d).at(-1)

  async function escolher(arquivo?: File) {
    setErro(undefined)
    if (!arquivo) return
    try {
      await salvarFoto(db, pose, await comprimirFoto(arquivo))
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  return (
    <div className="space-y-4">
      <Cartao>
        <div className="mb-3 flex gap-2">
          {POSES.map(([p, nome]) => (
            <Chip key={p} ativo={pose === p} onClick={() => setPose(p)}>
              {nome}
            </Chip>
          ))}
        </div>
        <label className="grid min-h-16 cursor-pointer place-items-center rounded-2xl bg-energia text-lg font-black text-zinc-950">
          📷 Tirar foto de {POSES.find(([p]) => p === pose)?.[1].toLowerCase()}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            aria-label="Foto de progresso"
            className="hidden"
            onChange={(e) => void escolher(e.target.files?.[0])}
          />
        </label>
        <Erro texto={erro} />
        <p className="mt-2 text-sm text-zinc-400">
          As fotos ficam só neste celular, nunca saem dele. Mesma luz, mesma roupa e mesma distância deixam a comparação justa.
        </p>
      </Cartao>

      {datas.length >= 2 && (
        <Cartao>
          <Titulo>Comparar</Titulo>
          <div className="grid grid-cols-2 gap-2">
            {[
              ['Antes', dataAntes, setAntes],
              ['Depois', dataDepois, setDepois],
            ].map(([rotulo, valor, mudar]) => (
              <div key={rotulo as string}>
                <select
                  aria-label={rotulo as string}
                  value={valor as string}
                  onChange={(e) => (mudar as (v: string) => void)(e.target.value)}
                  className="mb-2 min-h-12 w-full rounded-xl bg-zinc-800 px-3"
                >
                  {datas.map((d) => (
                    <option key={d} value={d}>
                      {formatarDataBR(d)}
                    </option>
                  ))}
                </select>
                {fotoDe(valor as string) && (
                  <ImagemBlob blob={fotoDe(valor as string)!.imagem} alt={`${rotulo} ${formatarDataBR(valor as string)}`} className="aspect-[3/4] w-full rounded-2xl object-cover" />
                )}
              </div>
            ))}
          </div>
        </Cartao>
      )}

      <Cartao>
        <Titulo>Todas de {POSES.find(([p]) => p === pose)?.[1].toLowerCase()}</Titulo>
        {daPose.length === 0 ? (
          <p className="text-zinc-500">Nenhuma foto ainda.</p>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {[...daPose].reverse().map((f) => (
              <div key={f.id} className="relative">
                <ImagemBlob blob={f.imagem} alt={`Foto de ${formatarDataBR(f.data)}`} className="aspect-[3/4] w-full rounded-xl object-cover" />
                <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 text-xs">{formatarDataBR(f.data).slice(0, 5)}</span>
                <button
                  type="button"
                  aria-label={`Apagar foto de ${formatarDataBR(f.data)}`}
                  onClick={() => void apagarFoto(db, f.id!)}
                  className="absolute right-1 top-1 h-8 w-8 rounded-full bg-black/70 text-sm"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
      </Cartao>
    </div>
  )
}

export function Evolucao({ dados }: { dados: DadosBase }) {
  const [hoje] = useState(() => chaveData(new Date()))
  const [params, setParams] = useSearchParams()
  const aba = (ABAS.find(([a]) => a === params.get('aba'))?.[0] ?? 'peso') as Aba

  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-black">Evolução</h1>
      <ResumoDaSemana dados={dados} hoje={hoje} />
      <Tendencias dados={dados} hoje={hoje} />
      <div className="grid grid-cols-4 gap-2">
        {ABAS.map(([a, nome]) => (
          <Chip key={a} ativo={aba === a} onClick={() => setParams({ aba: a }, { replace: true })}>
            {nome}
          </Chip>
        ))}
      </div>
      {aba === 'peso' && <AbaPeso dados={dados} hoje={hoje} />}
      {aba === 'medidas' && <AbaMedidas />}
      {aba === 'bio' && <AbaBio />}
      {aba === 'fotos' && <AbaFotos />}
    </div>
  )
}
