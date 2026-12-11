import { useMemo, useState } from 'react'
import { db } from '../../db/db'
import type { Limitacao, MetasTipoDia, NivelCardio } from '../../db/tipos'
import { metasSugeridas, NOME_TIPO_DIA } from '../../domain/metas'
import { formatarNumero, lerNumeroBR } from '../../domain/numeros'
import { salvarOnboarding, validarOnboarding } from '../../domain/onboarding'
import { Botao, CampoTexto, Cartao, Chip, Interruptor } from '../componentes/base'

const NIVEIS: { id: NivelCardio; rotulo: string }[] = [
  { id: 'caminha30', rotulo: 'Caminho 30 min' },
  { id: 'corre5', rotulo: 'Corro 5 min' },
  { id: 'corre20', rotulo: 'Corro 20 min ou mais' },
]

const LIMITACOES: { id: Limitacao; rotulo: string }[] = [
  { id: 'joelho', rotulo: 'Joelho' },
  { id: 'coluna', rotulo: 'Coluna' },
  { id: 'outra', rotulo: 'Outra' },
]

const PASSOS = ['Seu corpo', 'Condicionamento', 'Sua manhã', 'Metas'] as const

export function Onboarding() {
  const [passo, setPasso] = useState(0)
  const [peso, setPeso] = useState('')
  const [altura, setAltura] = useState('')
  const [cintura, setCintura] = useState('')
  const [nivel, setNivel] = useState<NivelCardio>('caminha30')
  const [limitacoes, setLimitacoes] = useState<Limitacao[]>([])
  const [outra, setOutra] = useState('')
  const [horaTreino, setHoraTreino] = useState('05:00')
  const [jejum, setJejum] = useState(true)
  const [horaCafe, setHoraCafe] = useState('07:00')
  const [metas, setMetas] = useState<MetasTipoDia[] | null>(null)
  const [erro, setErro] = useState<string>()
  const [salvando, setSalvando] = useState(false)

  const pesoKg = lerNumeroBR(peso) ?? 0
  const sugeridas = useMemo(() => metasSugeridas(pesoKg || 80), [pesoKg])
  const metasAtuais = metas ?? sugeridas

  const dados = () => ({
    pesoKg,
    alturaCm: lerNumeroBR(altura) ?? 0,
    cinturaCm: lerNumeroBR(cintura) ?? 0,
    nivel,
    limitacoes,
    limitacaoOutra: outra,
    horaTreino,
    treinoEmJejum: jejum,
    horaCafe,
    metas: metasAtuais,
  })

  function avancar() {
    setErro(undefined)
    if (passo === 0) {
      const e = validarOnboarding({ ...dados(), metas: undefined })
      if (e) return setErro(e)
      setMetas(null) // recalcula as metas pelo peso novo
    }
    setPasso((p) => p + 1)
  }

  async function concluir() {
    setErro(undefined)
    const e = validarOnboarding(dados())
    if (e) return setErro(e)
    setSalvando(true)
    try {
      await salvarOnboarding(db, dados())
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não consegui salvar. Tente de novo.')
      setSalvando(false)
    }
  }

  function alternarLimitacao(l: Limitacao) {
    setLimitacoes((ls) => (ls.includes(l) ? ls.filter((x) => x !== l) : [...ls, l]))
  }

  function editarMeta(i: number, campo: 'proteinaG' | 'aguaMl', texto: string) {
    const valor = lerNumeroBR(texto) ?? 0
    setMetas(metasAtuais.map((m, j) => (j === i ? { ...m, [campo]: valor } : m)))
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-5 pb-8 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <div className="mb-6">
        <p className="text-sm font-semibold text-energia">
          Passo {passo + 1} de {PASSOS.length}
        </p>
        <h1 className="text-3xl font-black">{PASSOS[passo]}</h1>
        <div className="mt-3 flex gap-1.5">
          {PASSOS.map((_, i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= passo ? 'bg-energia' : 'bg-zinc-800'}`} />
          ))}
        </div>
      </div>

      <div className="flex-1 space-y-4">
        {passo === 0 && (
          <>
            <CampoTexto rotulo="Peso" sufixo="kg" valor={peso} onChange={setPeso} placeholder="82,5" />
            <CampoTexto rotulo="Altura" sufixo="cm" tipo="numeric" valor={altura} onChange={setAltura} placeholder="178" />
            <CampoTexto rotulo="Cintura (na altura do umbigo)" sufixo="cm" valor={cintura} onChange={setCintura} placeholder="96" />
          </>
        )}

        {passo === 1 && (
          <>
            <Cartao>
              <p className="mb-3 font-semibold">Hoje, na esteira, você…</p>
              <div className="flex flex-col gap-2">
                {NIVEIS.map((n) => (
                  <Chip key={n.id} ativo={nivel === n.id} onClick={() => setNivel(n.id)}>
                    {n.rotulo}
                  </Chip>
                ))}
              </div>
            </Cartao>
            <Cartao>
              <p className="mb-1 font-semibold">Tem alguma dor ou limitação?</p>
              <p className="mb-3 text-sm text-zinc-400">
                Eu sinalizo os exercícios que podem incomodar e mostro as alternativas.
              </p>
              <div className="flex flex-wrap gap-2">
                {LIMITACOES.map((l) => (
                  <Chip key={l.id} ativo={limitacoes.includes(l.id)} onClick={() => alternarLimitacao(l.id)}>
                    {l.rotulo}
                  </Chip>
                ))}
              </div>
              {limitacoes.includes('outra') && (
                <div className="mt-3">
                  <CampoTexto rotulo="Qual?" tipo="text" valor={outra} onChange={setOutra} placeholder="Ex.: ombro direito" />
                </div>
              )}
            </Cartao>
          </>
        )}

        {passo === 2 && (
          <>
            <CampoTexto rotulo="Horário do treino" tipo="time" valor={horaTreino} onChange={setHoraTreino} />
            <Cartao>
              <Interruptor
                rotulo="Treino em jejum"
                detalhe="Sem refeição antes do treino; a próxima refeição conta como pós-treino."
                ligado={jejum}
                onChange={setJejum}
              />
            </Cartao>
            <CampoTexto
              rotulo={jejum ? 'Café da manhã (sua refeição pós-treino)' : 'Café da manhã'}
              tipo="time"
              valor={horaCafe}
              onChange={setHoraCafe}
            />
          </>
        )}

        {passo === 3 && (
          <>
            <p className="text-zinc-400">
              Sugeri pelo seu peso: proteína de 1,6 g por kg e água de 35 ml por kg, com +500 ml nos dias de
              treino. Ajuste se quiser; dá para mudar depois em Mais.
            </p>
            {metasAtuais.map((m, i) => (
              <Cartao key={m.tipo}>
                <p className="mb-3 text-lg font-bold">{NOME_TIPO_DIA[m.tipo]}</p>
                <div className="grid grid-cols-2 gap-3">
                  <CampoTexto
                    rotulo="Proteína"
                    sufixo="g"
                    tipo="numeric"
                    valor={m.proteinaG ? String(m.proteinaG) : ''}
                    onChange={(v) => editarMeta(i, 'proteinaG', v)}
                  />
                  <CampoTexto
                    rotulo="Água"
                    sufixo="ml"
                    tipo="numeric"
                    valor={m.aguaMl ? String(m.aguaMl) : ''}
                    onChange={(v) => editarMeta(i, 'aguaMl', v)}
                  />
                </div>
              </Cartao>
            ))}
            <p className="text-sm text-zinc-500">
              Água em dia de treino: {formatarNumero(metasAtuais[0].aguaMl / 1000)} L.
            </p>
          </>
        )}
      </div>

      {erro && <p className="mt-4 rounded-2xl bg-red-500/15 p-3 font-semibold text-red-300">{erro}</p>}

      <div className="mt-6 flex gap-3">
        {passo > 0 && (
          <Botao variante="secundario" className="w-1/3" onClick={() => setPasso((p) => p - 1)}>
            Voltar
          </Botao>
        )}
        {passo < PASSOS.length - 1 ? (
          <Botao onClick={avancar}>Continuar</Botao>
        ) : (
          <Botao onClick={concluir} desativado={salvando}>
            {salvando ? 'Salvando…' : 'Começar 💪'}
          </Botao>
        )}
      </div>
    </main>
  )
}
