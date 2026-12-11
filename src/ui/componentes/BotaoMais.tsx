import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { db } from '../../db/db'
import { registrarAgua, registrarMedidas, registrarPeso } from '../../domain/acoesRegistro'
import { chaveData, diaPlanejado } from '../../domain/datas'
import { lerNumeroBR } from '../../domain/numeros'
import type { DadosBase } from '../dados'
import { useIniciarTreino, useTreinoAberto } from '../useIniciar'
import { Botao, CampoTexto } from './base'
import { Folha } from './visuais'

type Painel = 'menu' | 'peso' | 'medida'

const CAMPOS_MEDIDA = [
  ['cinturaCm', 'Cintura'],
  ['abdomenCm', 'Abdômen'],
  ['quadrilCm', 'Quadril'],
  ['peitoCm', 'Peito'],
  ['bracoCm', 'Braço'],
  ['coxaCm', 'Coxa'],
] as const

function Bloco({ icone, rotulo, onClick }: { icone: string; rotulo: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl bg-zinc-800 font-bold active:bg-zinc-700">
      <span className="text-3xl">{icone}</span>
      {rotulo}
    </button>
  )
}

/** O botão "+" único: registra qualquer coisa do dia em 1 ou 2 toques. */
export function BotaoMais({ dados }: { dados: DadosBase }) {
  const [aberto, setAberto] = useState(false)
  const [painel, setPainel] = useState<Painel>('menu')
  const [aviso, setAviso] = useState<string>()
  const [erro, setErro] = useState<string>()
  const [peso, setPeso] = useState('')
  const [medidas, setMedidas] = useState<Record<string, string>>({})
  const navegar = useNavigate()
  const iniciar = useIniciarTreino(dados)
  const treinoAberto = useTreinoAberto()

  function fechar() {
    setAberto(false)
    setPainel('menu')
    setErro(undefined)
    setAviso(undefined)
  }

  async function agua(ml: number) {
    await registrarAgua(db, ml)
    setAviso(`+${ml} ml de água registrados`)
  }

  async function salvarPeso() {
    setErro(undefined)
    try {
      await registrarPeso(db, lerNumeroBR(peso) ?? 0)
      setPeso('')
      fechar()
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  async function salvarMedidas() {
    setErro(undefined)
    const valores = Object.fromEntries(
      CAMPOS_MEDIDA.map(([k]) => [k, lerNumeroBR(medidas[k] ?? '')]).filter(([, v]) => v !== undefined),
    )
    try {
      await registrarMedidas(db, valores)
      setMedidas({})
      fechar()
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  function treino() {
    fechar()
    if (treinoAberto) return navegar(`/sessao/${treinoAberto.id}`)
    const plano = diaPlanejado(chaveData(new Date()), dados.modelos, dados.config)
    if (plano.modelo) void iniciar(plano.modelo)
    else navegar('/treino')
  }

  const copos = [200, 250, 500, ...dados.config.coposPersonalizados.map((c) => c.ml)]

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        aria-label="Registrar"
        className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-30 grid h-16 w-16 place-items-center rounded-full bg-energia text-4xl font-black text-zinc-950 shadow-lg shadow-black/50 active:scale-95"
      >
        +
      </button>
      {aberto && (
        <Folha titulo={painel === 'peso' ? 'Peso' : painel === 'medida' ? 'Medidas' : 'Registrar'} onFechar={fechar}>
          {painel === 'menu' && (
            <div className="space-y-4">
              <div>
                <p className="mb-2 text-sm font-semibold text-agua">💧 Água</p>
                <div className="grid grid-cols-3 gap-2">
                  {copos.map((ml, i) => (
                    <button
                      key={`${ml}-${i}`}
                      type="button"
                      onClick={() => void agua(ml)}
                      className="min-h-14 rounded-2xl bg-agua/15 text-lg font-bold text-agua active:bg-agua/30"
                    >
                      +{ml}
                    </button>
                  ))}
                </div>
                {aviso && <p className="mt-2 text-sm font-semibold text-energia">{aviso}</p>}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Bloco icone="🍽️" rotulo="Refeição" onClick={() => { fechar(); navegar('/comida/nova') }} />
                <Bloco icone="🏋️" rotulo={treinoAberto ? 'Continuar treino' : 'Treino'} onClick={treino} />
                <Bloco icone="⚖️" rotulo="Peso" onClick={() => setPainel('peso')} />
                <Bloco icone="📏" rotulo="Medidas" onClick={() => setPainel('medida')} />
              </div>
            </div>
          )}
          {painel === 'peso' && (
            <div className="space-y-3">
              <CampoTexto rotulo="Peso de hoje" sufixo="kg" valor={peso} onChange={setPeso} placeholder="82,5" />
              <p className="text-sm text-zinc-400">Dica: pese ao acordar, depois do banheiro e antes de comer.</p>
              {erro && <p className="text-red-300">{erro}</p>}
              <Botao onClick={() => void salvarPeso()}>Salvar peso</Botao>
            </div>
          )}
          {painel === 'medida' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {CAMPOS_MEDIDA.map(([k, rotulo]) => (
                  <CampoTexto
                    key={k}
                    rotulo={rotulo}
                    sufixo="cm"
                    valor={medidas[k] ?? ''}
                    onChange={(v) => setMedidas((m) => ({ ...m, [k]: v }))}
                  />
                ))}
              </div>
              {erro && <p className="text-red-300">{erro}</p>}
              <Botao onClick={() => void salvarMedidas()}>Salvar medidas</Botao>
            </div>
          )}
        </Folha>
      )}
    </>
  )
}
