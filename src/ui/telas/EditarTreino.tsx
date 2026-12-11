import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { db } from '../../db/db'
import type { EtapaEsteira, Exercicio, IntensidadeEsteira, TreinoModelo } from '../../db/tipos'
import { nomeDiaSemana } from '../../domain/datas'
import { lerNumeroBR } from '../../domain/numeros'
import { itemPadrao, moverItem, novoExercicio, salvarModelo } from '../../domain/plano'
import { Botao, CampoTexto, Cartao, Chip, Titulo } from '../componentes/base'
import type { DadosBase } from '../dados'

const LETRAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const INTENSIDADES: [IntensidadeEsteira, string][] = [['leve', 'Leve'], ['rapida', 'Rápida'], ['trote', 'Trote']]

interface ItemEdicao {
  exercicioId: string
  series: string
  alvoMin: string
  alvoMax: string
  descanso: string
  prioritario: boolean
  porLado?: boolean
}

interface EtapaEdicao {
  nome: string
  minutos: string
  intensidade: IntensidadeEsteira
}

const txt = (n: number) => String(n).replace('.', ',')

function Mover({ onCima, onBaixo, onTirar, nome }: { onCima: () => void; onBaixo: () => void; onTirar: () => void; nome: string }) {
  const estilo = 'h-11 w-11 rounded-xl bg-zinc-800 text-lg'
  return (
    <div className="flex gap-1">
      <button type="button" className={estilo} onClick={onCima} aria-label={`Subir ${nome}`}>↑</button>
      <button type="button" className={estilo} onClick={onBaixo} aria-label={`Descer ${nome}`}>↓</button>
      <button type="button" className={`${estilo} text-red-300`} onClick={onTirar} aria-label={`Tirar ${nome}`}>✕</button>
    </div>
  )
}

function NovoExercicio({ aoCriar }: { aoCriar: (ex: Exercicio) => void }) {
  const [aberto, setAberto] = useState(false)
  const [nome, setNome] = useState('')
  const [grupo, setGrupo] = useState('')
  const [medida, setMedida] = useState<Exercicio['medida']>('reps')
  const [erro, setErro] = useState<string>()
  if (!aberto)
    return (
      <button type="button" onClick={() => setAberto(true)} className="mt-2 text-sm font-semibold text-energia">
        + Cadastrar exercício novo
      </button>
    )
  async function criar() {
    try {
      aoCriar(await novoExercicio(db, { nome, grupo, medida }))
      setAberto(false)
      setNome('')
      setGrupo('')
    } catch (e) {
      setErro((e as Error).message)
    }
  }
  return (
    <div className="mt-3 space-y-2 rounded-2xl bg-zinc-800/60 p-3">
      <CampoTexto rotulo="Nome do exercício" tipo="text" valor={nome} onChange={setNome} />
      <CampoTexto rotulo="Grupo muscular" tipo="text" valor={grupo} onChange={setGrupo} placeholder="Ex.: Costas" />
      <div className="flex gap-2">
        <Chip ativo={medida === 'reps'} onClick={() => setMedida('reps')}>Repetições</Chip>
        <Chip ativo={medida === 'segundos'} onClick={() => setMedida('segundos')}>Tempo</Chip>
      </div>
      {erro && <p className="text-red-300">{erro}</p>}
      <Botao variante="secundario" onClick={() => void criar()}>Cadastrar e pôr no treino</Botao>
    </div>
  )
}

export function EditarTreino({ dados }: { dados: DadosBase }) {
  const { id } = useParams()
  const navegar = useNavigate()
  const modelo = dados.modelos.find((m) => m.id === id)
  const [nome, setNome] = useState(modelo?.nome ?? '')
  const [dia, setDia] = useState(modelo?.diaSemana ?? 1)
  const [itens, setItens] = useState<ItemEdicao[]>(
    () =>
      modelo?.itens.map((it) => ({
        exercicioId: it.exercicioId,
        series: String(it.series),
        alvoMin: String(it.alvoMin),
        alvoMax: String(it.alvoMax),
        descanso: it.descansoSeg ? String(it.descansoSeg) : '',
        prioritario: it.prioritario,
        porLado: it.porLado,
      })) ?? [],
  )
  const [etapas, setEtapas] = useState<EtapaEdicao[]>(
    () => modelo?.etapas.map((e) => ({ nome: e.nome, minutos: txt(e.segundos / 60), intensidade: e.intensidade })) ?? [],
  )
  const [extras, setExtras] = useState<Exercicio[]>([])
  const [escolhido, setEscolhido] = useState('')
  const [erro, setErro] = useState<string>()

  if (!modelo) return <p className="text-zinc-400">Treino não encontrado.</p>
  const exercicios = new Map([...dados.exercicios, ...extras.map((e) => [e.id, e] as const)])
  const disponiveis = [...exercicios.values()]
    .filter((e) => !itens.some((i) => i.exercicioId === e.id))
    .sort((a, b) => a.grupo.localeCompare(b.grupo) || a.nome.localeCompare(b.nome))

  const mudarItem = (i: number, mudanca: Partial<ItemEdicao>) => setItens(itens.map((it, j) => (j === i ? { ...it, ...mudanca } : it)))
  const mudarEtapa = (i: number, mudanca: Partial<EtapaEdicao>) => setEtapas(etapas.map((e, j) => (j === i ? { ...e, ...mudanca } : e)))

  function adicionar(ex: Exercicio) {
    const p = itemPadrao(ex)
    setItens([...itens, { exercicioId: ex.id, series: String(p.series), alvoMin: String(p.alvoMin), alvoMax: String(p.alvoMax), descanso: '', prioritario: false }])
    setEscolhido('')
  }

  async function salvar() {
    setErro(undefined)
    const numero = (t: string) => lerNumeroBR(t) ?? NaN
    const novo: TreinoModelo = {
      ...modelo!,
      nome,
      diaSemana: dia,
      itens:
        modelo!.tipo === 'musculacao'
          ? itens.map((it) => ({
              exercicioId: it.exercicioId,
              series: numero(it.series),
              alvoMin: numero(it.alvoMin),
              alvoMax: numero(it.alvoMax),
              prioritario: it.prioritario,
              ...(it.porLado ? { porLado: true } : {}),
              ...(it.descanso.trim() ? { descansoSeg: numero(it.descanso) } : {}),
            }))
          : modelo!.itens,
      etapas:
        modelo!.tipo === 'esteira'
          ? etapas.map((e): EtapaEsteira => ({ nome: e.nome, segundos: Math.round(numero(e.minutos) * 60), intensidade: e.intensidade }))
          : modelo!.etapas,
    }
    try {
      await salvarModelo(db, novo)
      navegar(-1)
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => navegar(-1)} className="h-12 rounded-full bg-zinc-900 px-4 text-sm font-semibold">
          ‹ Voltar
        </button>
        <h1 className="text-2xl font-black">Editar treino</h1>
      </div>

      <Cartao>
        <CampoTexto rotulo="Nome do treino" tipo="text" valor={nome} onChange={setNome} />
        <p className="mb-2 mt-3 text-sm text-zinc-400">Dia da semana</p>
        <div className="grid grid-cols-7 gap-1">
          {LETRAS.map((l, i) => (
            <button
              key={l}
              type="button"
              aria-pressed={dia === i}
              aria-label={nomeDiaSemana(i)}
              onClick={() => setDia(i)}
              className={`min-h-12 rounded-xl text-sm font-bold ${dia === i ? 'bg-energia text-zinc-950' : 'bg-zinc-800'}`}
            >
              {l}
            </button>
          ))}
        </div>
      </Cartao>

      {modelo.tipo === 'musculacao' ? (
        <Cartao>
          <Titulo>Exercícios</Titulo>
          <ol className="space-y-3">
            {itens.map((it, i) => {
              const ex = exercicios.get(it.exercicioId)
              const porTempo = ex?.medida === 'segundos'
              const nomeEx = ex?.nome ?? it.exercicioId
              return (
                <li key={it.exercicioId} className="rounded-2xl bg-zinc-800/60 p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="font-bold">
                      {i + 1}. {nomeEx}
                    </span>
                    <Mover
                      nome={nomeEx}
                      onCima={() => setItens(moverItem(itens, i, -1))}
                      onBaixo={() => setItens(moverItem(itens, i, 1))}
                      onTirar={() => setItens(itens.filter((_, j) => j !== i))}
                    />
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <CampoTexto rotulo={`Séries de ${nomeEx}`} tipo="numeric" valor={it.series} onChange={(v) => mudarItem(i, { series: v })} />
                    <CampoTexto rotulo={porTempo ? 'Mín. (s)' : 'Mín.'} tipo="numeric" valor={it.alvoMin} onChange={(v) => mudarItem(i, { alvoMin: v })} />
                    <CampoTexto rotulo={porTempo ? 'Máx. (s)' : 'Máx.'} tipo="numeric" valor={it.alvoMax} onChange={(v) => mudarItem(i, { alvoMax: v })} />
                    <CampoTexto rotulo="Desc. (s)" tipo="numeric" valor={it.descanso} placeholder={String(dados.config.descansoEntreSeriesSeg)} onChange={(v) => mudarItem(i, { descanso: v })} />
                  </div>
                  <label className="mt-2 flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={it.prioritario} onChange={(e) => mudarItem(i, { prioritario: e.target.checked })} className="h-5 w-5 accent-lime-400" />
                    Prioridade se faltar tempo
                  </label>
                </li>
              )
            })}
          </ol>
          <div className="mt-4 flex gap-2">
            <select
              aria-label="Exercício para adicionar"
              value={escolhido}
              onChange={(e) => setEscolhido(e.target.value)}
              className="min-h-14 flex-1 rounded-2xl bg-zinc-800 px-3 text-base"
            >
              <option value="">Escolha um exercício…</option>
              {disponiveis.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.grupo}: {e.nome}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!escolhido}
              onClick={() => adicionar(exercicios.get(escolhido)!)}
              className="min-h-14 rounded-2xl bg-zinc-800 px-4 font-bold disabled:opacity-40"
            >
              Adicionar
            </button>
          </div>
          <NovoExercicio
            aoCriar={(ex) => {
              setExtras([...extras, ex])
              adicionar(ex)
            }}
          />
        </Cartao>
      ) : (
        <Cartao>
          <Titulo>Etapas</Titulo>
          <ol className="space-y-3">
            {etapas.map((e, i) => (
              <li key={i} className="rounded-2xl bg-zinc-800/60 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="font-bold">Etapa {i + 1}</span>
                  <Mover
                    nome={`etapa ${i + 1}`}
                    onCima={() => setEtapas(moverItem(etapas, i, -1))}
                    onBaixo={() => setEtapas(moverItem(etapas, i, 1))}
                    onTirar={() => setEtapas(etapas.filter((_, j) => j !== i))}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <CampoTexto rotulo={`Nome da etapa ${i + 1}`} tipo="text" valor={e.nome} onChange={(v) => mudarEtapa(i, { nome: v })} />
                  <CampoTexto rotulo={`Minutos da etapa ${i + 1}`} valor={e.minutos} sufixo="min" onChange={(v) => mudarEtapa(i, { minutos: v })} />
                </div>
                <div className="mt-2 flex gap-2">
                  {INTENSIDADES.map(([valor, rotulo]) => (
                    <Chip key={valor} ativo={e.intensidade === valor} onClick={() => mudarEtapa(i, { intensidade: valor })}>
                      {rotulo}
                    </Chip>
                  ))}
                </div>
              </li>
            ))}
          </ol>
          <Botao variante="secundario" className="mt-3" onClick={() => setEtapas([...etapas, { nome: 'Caminhada', minutos: '2', intensidade: 'leve' }])}>
            + Etapa
          </Botao>
        </Cartao>
      )}

      {erro && <p className="rounded-2xl bg-red-500/10 p-3 text-red-200">{erro}</p>}
      <Botao onClick={() => void salvar()}>Salvar treino</Botao>
      <p className="pb-4 text-center text-sm text-zinc-500">O histórico dos treinos já feitos não muda.</p>
    </div>
  )
}
