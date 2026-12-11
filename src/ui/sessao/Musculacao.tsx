import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { db } from '../../db/db'
import type { Exercicio, ItemTreino, Serie, Sessao, TreinoModelo } from '../../db/tipos'
import {
  alternarPulo, desfazerSerie, mudarDescanso, registrarSerie, trocarExercicio, ultimasVezes,
} from '../../domain/acoesSessao'
import { sugestaoProgressao } from '../../domain/progressao'
import { avisoDeLimitacao } from '../../domain/limitacoes'
import { formatarNumero } from '../../domain/numeros'
import {
  exercicioEfetivo, formatarRelogio, segundosRestantes, valoresIniciais, type ValorSerie,
} from '../../domain/sessao'
import type { DadosBase } from '../dados'
import { alertar, prepararSom, useAgora } from '../hooks'

const RIR = [0, 1, 2, 3, 4]

function Passo({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-12 w-12 shrink-0 rounded-xl bg-zinc-700 text-2xl font-bold active:bg-zinc-600"
    >
      {children}
    </button>
  )
}

function LinhaSerie({
  indice, valor, feita, porTempo, onMudar, onMarcar,
}: {
  indice: number
  valor: ValorSerie
  feita: boolean
  porTempo: boolean
  onMudar: (v: ValorSerie) => void
  onMarcar: () => void
}) {
  const passoCarga = 2.5
  return (
    <div className={`rounded-2xl p-3 ${feita ? 'bg-energia/10 ring-1 ring-energia/40' : 'bg-zinc-800'}`}>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-semibold text-zinc-400">Série {indice + 1}</span>
        {feita && <span className="text-sm font-bold text-energia">Feita</span>}
      </div>
      <div className="flex items-center gap-2">
        {!porTempo && (
          <div className="flex flex-1 items-center gap-1">
            <Passo onClick={() => onMudar({ ...valor, cargaKg: Math.max(0, valor.cargaKg - passoCarga) })}>−</Passo>
            <div className="flex-1 text-center">
              <p className="text-2xl font-black tabular-nums">{formatarNumero(valor.cargaKg)}</p>
              <p className="text-xs text-zinc-400">kg</p>
            </div>
            <Passo onClick={() => onMudar({ ...valor, cargaKg: valor.cargaKg + passoCarga })}>+</Passo>
          </div>
        )}
        <div className="flex flex-1 items-center gap-1">
          <Passo onClick={() => onMudar({ ...valor, reps: Math.max(0, valor.reps - (porTempo ? 5 : 1)) })}>−</Passo>
          <div className="flex-1 text-center">
            <p className="text-2xl font-black tabular-nums">{valor.reps}</p>
            <p className="text-xs text-zinc-400">{porTempo ? 'seg' : 'reps'}</p>
          </div>
          <Passo onClick={() => onMudar({ ...valor, reps: valor.reps + (porTempo ? 5 : 1) })}>+</Passo>
        </div>
      </div>
      {!porTempo && (
        <div className="mt-3 flex items-center gap-1.5">
          <span className="mr-1 text-xs leading-tight text-zinc-400">
            Reps
            <br />
            sobrando
          </span>
          {RIR.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => onMudar({ ...valor, rir: valor.rir === r ? undefined : r })}
              className={`h-11 flex-1 rounded-xl text-lg font-bold ${
                valor.rir === r ? 'bg-agua text-zinc-950' : 'bg-zinc-700 text-zinc-200'
              }`}
            >
              {r === 4 ? '4+' : r}
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={onMarcar}
        className={`mt-3 h-14 w-full rounded-2xl text-xl font-black ${
          feita ? 'bg-zinc-700 text-zinc-300' : 'bg-energia text-zinc-950 active:scale-[0.98]'
        }`}
      >
        {feita ? 'Desmarcar' : '✓ Feita'}
      </button>
    </div>
  )
}

function CartaoExercicio({
  item, numero, sessao, feitas, dados, aberto, onAlternar, onConcluido, descansoPadrao,
}: {
  item: ItemTreino
  numero: number
  sessao: Sessao
  feitas: Serie[]
  dados: DadosBase
  aberto: boolean
  onAlternar: () => void
  onConcluido: () => void
  descansoPadrao: number
}) {
  const idEfetivo = exercicioEfetivo(sessao, item.exercicioId)
  const ex = dados.exercicios.get(idEfetivo)
  const original = dados.exercicios.get(item.exercicioId)
  const pulado = sessao.pulados?.includes(item.exercicioId) ?? false
  const [mostrarTroca, setMostrarTroca] = useState(false)
  const ultimas = useLiveQuery(() => ultimasVezes(db, idEfetivo, sessao.id!, 2), [idEfetivo, sessao.id])
  const anteriores = ultimas?.[0] ?? (ultimas ? [] : undefined)
  const [valores, setValores] = useState<ValorSerie[] | null>(null)

  if (!ex || !original) return null
  const porTempo = ex.medida === 'segundos'
  const iniciais = anteriores ? valoresIniciais(item, anteriores) : null
  const atuais =
    valores ??
    iniciais?.map((v, i) => {
      const f = feitas.find((s) => s.ordem === i)
      return f ? { cargaKg: f.cargaKg, reps: f.reps, rir: f.rir } : v
    }) ??
    null
  const nFeitas = feitas.length
  const completo = nFeitas >= item.series
  const aviso = avisoDeLimitacao(ex, dados.perfil.limitacoes, dados.exercicios)
  const sugestao = ultimas && nFeitas === 0 ? sugestaoProgressao(item, ex, ultimas) : undefined
  const sugestaoTexto =
    sugestao?.tipo === 'carga'
      ? `Subir para ${formatarNumero(sugestao.para)} kg`
      : sugestao?.tipo === 'tempo'
        ? `Subir para ${sugestao.para} s`
        : sugestao
          ? `Subir para ${sugestao.para} reps`
          : ''
  function usarSugestao() {
    if (!sugestao || !atuais) return
    setValores(atuais.map((v) => (sugestao.tipo === 'carga' ? { ...v, cargaKg: sugestao.para, reps: item.alvoMin } : { ...v, reps: sugestao.para })))
  }
  const opcoesTroca: Exercicio[] = [original, ...original.alternativas.map((a) => dados.exercicios.get(a)!)].filter(
    (e): e is Exercicio => Boolean(e) && e.id !== idEfetivo,
  )

  async function marcar(i: number) {
    if (!atuais) return
    prepararSom()
    const feita = feitas.find((s) => s.ordem === i)
    if (feita?.id) return desfazerSerie(db, feita.id)
    const descanso = i < item.series - 1 ? (item.descansoSeg ?? descansoPadrao) : descansoPadrao
    await registrarSerie(db, sessao.id!, idEfetivo, i, atuais[i], descanso)
    if (nFeitas + 1 >= item.series) onConcluido()
  }

  return (
    <section
      className={`rounded-3xl ring-1 ${
        completo ? 'bg-energia/5 ring-energia/30' : pulado ? 'bg-zinc-900/50 ring-white/5 opacity-60' : 'bg-zinc-900 ring-white/5'
      }`}
    >
      <button type="button" onClick={onAlternar} className="flex w-full items-center gap-3 p-4 text-left">
        <span
          className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-lg font-black ${
            completo ? 'bg-energia text-zinc-950' : 'bg-zinc-800'
          }`}
        >
          {completo ? '✓' : numero}
        </span>
        <span className="flex-1">
          <span className="block text-lg font-bold leading-tight">{ex.nome}</span>
          <span className="block text-sm text-zinc-400">
            {item.series} × {item.alvoMin === item.alvoMax ? item.alvoMin : `${item.alvoMin}–${item.alvoMax}`}
            {porTempo ? ' s' : ''}
            {item.porLado ? ' cada perna' : ''} · {nFeitas}/{item.series} feitas
            {pulado ? ' · pulado' : ''}
          </span>
          {item.prioritario && !completo && <span className="text-xs font-bold text-energia">PRIORIDADE</span>}
          {idEfetivo !== item.exercicioId && (
            <span className="block text-xs text-agua">no lugar de {original.nome}</span>
          )}
        </span>
      </button>

      {aberto && (
        <div className="space-y-3 px-4 pb-4">
          {aviso && (
            <p className="text-sm text-amber-300">
              Pode incomodar: {aviso.limitacoes.join(', ')}.
              {aviso.alternativa ? ` Alternativa: ${aviso.alternativa.nome}.` : ' Use carga leve e amplitude confortável.'}
            </p>
          )}
          {sugestao && (
            <div className="rounded-2xl bg-energia/10 p-3 ring-1 ring-energia/40">
              <p className="font-bold text-energia">💡 {sugestaoTexto}</p>
              <p className="mt-1 text-sm text-zinc-300">{sugestao.motivo}</p>
              {sugestao.tipo === 'carga' && <p className="mt-1 text-sm text-zinc-400">Com a carga nova, comece pelo início da faixa ({item.alvoMin} reps).</p>}
              <button type="button" onClick={usarSugestao} className="mt-2 min-h-12 w-full rounded-xl bg-energia font-bold text-zinc-950">
                Usar a sugestão
              </button>
            </div>
          )}
          {anteriores && anteriores.length > 0 && (
            <p className="text-sm text-zinc-400">
              Última vez: {anteriores
                .sort((a, b) => a.ordem - b.ordem)
                .map((s) => (porTempo ? `${s.reps} s` : `${formatarNumero(s.cargaKg)} kg × ${s.reps}`))
                .join(' · ')}
            </p>
          )}
          {atuais?.map((v, i) => (
            <LinhaSerie
              key={i}
              indice={i}
              valor={v}
              porTempo={porTempo}
              feita={feitas.some((s) => s.ordem === i)}
              onMudar={(nv) => setValores(atuais.map((x, j) => (j === i ? nv : x)))}
              onMarcar={() => void marcar(i)}
            />
          ))}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMostrarTroca((m) => !m)}
              className="min-h-12 rounded-2xl bg-zinc-800 font-semibold"
            >
              Trocar exercício
            </button>
            <button
              type="button"
              onClick={() => void alternarPulo(db, sessao, item.exercicioId)}
              className="min-h-12 rounded-2xl bg-zinc-800 font-semibold"
            >
              {pulado ? 'Desfazer pulo' : 'Pular'}
            </button>
          </div>
          {mostrarTroca && (
            <div className="space-y-2">
              {opcoesTroca.length === 0 && <p className="text-sm text-zinc-400">Sem alternativas cadastradas.</p>}
              {opcoesTroca.map((alt) => (
                <button
                  key={alt.id}
                  type="button"
                  onClick={() => {
                    setValores(null)
                    setMostrarTroca(false)
                    void trocarExercicio(db, sessao, item.exercicioId, alt.id)
                  }}
                  className="flex min-h-12 w-full items-center justify-between rounded-2xl bg-zinc-800 px-4 text-left"
                >
                  <span className="font-semibold">{alt.nome}</span>
                  <span className="text-sm text-zinc-400">{alt.id === item.exercicioId ? 'original' : 'usar'}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function BarraDescanso({ sessao }: { sessao: Sessao }) {
  const agora = useAgora(250)
  const restante = segundosRestantes(sessao.descansoAte, agora)
  const avisou = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (sessao.descansoAte && restante === 0 && avisou.current !== sessao.descansoAte) {
      avisou.current = sessao.descansoAte
      alertar(2)
      void mudarDescanso(db, sessao.id!, undefined)
    }
  }, [restante, sessao.descansoAte, sessao.id])

  if (!sessao.descansoAte || restante === 0) return null
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 bg-agua px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-zinc-950">
      <div className="mx-auto flex max-w-lg items-center gap-3">
        <div className="flex-1">
          <p className="text-sm font-bold uppercase tracking-wide">Descanso</p>
          <p className="text-5xl font-black tabular-nums leading-none">{formatarRelogio(restante)}</p>
        </div>
        <button
          type="button"
          onClick={() => void mudarDescanso(db, sessao.id!, sessao.descansoAte! + 15_000)}
          className="h-14 rounded-2xl bg-zinc-950/15 px-4 text-lg font-bold"
        >
          +15 s
        </button>
        <button
          type="button"
          onClick={() => void mudarDescanso(db, sessao.id!, undefined)}
          className="h-14 rounded-2xl bg-zinc-950 px-4 text-lg font-bold leading-tight text-agua"
        >
          Pular
          <br />
          descanso
        </button>
      </div>
    </div>
  )
}

export function SessaoMusculacao({
  sessao, modelo, dados, series,
}: { sessao: Sessao; modelo: TreinoModelo; dados: DadosBase; series: Serie[] }) {
  const primeiroAberto = modelo.itens.find((it) => {
    const id = exercicioEfetivo(sessao, it.exercicioId)
    return series.filter((s) => s.exercicioId === id).length < it.series && !sessao.pulados?.includes(it.exercicioId)
  })?.exercicioId
  const [aberto, setAberto] = useState<string | undefined>(primeiroAberto)

  function proximoDepois(exercicioId: string) {
    const i = modelo.itens.findIndex((it) => it.exercicioId === exercicioId)
    setAberto(modelo.itens[i + 1]?.exercicioId)
  }

  return (
    <>
      <p className="text-sm text-zinc-400">
        Comece com {modelo.aquecimentoMin} min de aquecimento e termine com {modelo.desaceleracaoMin} min de
        desaceleração e mobilidade. Termine cada série com 2 a 4 reps sobrando.
      </p>
      <div className="space-y-3">
        {modelo.itens.map((item, i) => {
          const id = exercicioEfetivo(sessao, item.exercicioId)
          return (
            <CartaoExercicio
              key={item.exercicioId + id}
              item={item}
              numero={i + 1}
              sessao={sessao}
              feitas={series.filter((s) => s.exercicioId === id)}
              dados={dados}
              aberto={aberto === item.exercicioId}
              onAlternar={() => setAberto(aberto === item.exercicioId ? undefined : item.exercicioId)}
              onConcluido={() => proximoDepois(item.exercicioId)}
              descansoPadrao={dados.config.descansoEntreSeriesSeg}
            />
          )
        })}
      </div>
      <BarraDescanso sessao={sessao} />
    </>
  )
}
