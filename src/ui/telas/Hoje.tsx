import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { db } from '../../db/db'
import { chaveData, dataDaChave, diaPlanejado, formatarDataBR, formatarDiaLongo, inicioDoCiclo, semanaDoCiclo, somarDias } from '../../domain/datas'
import { novoCiclo } from '../../domain/acoesMotivacao'
import { fraseDoDia } from '../../domain/conquistas'
import { avisoAgua } from '../../domain/lembretes'
import { formatarNumero } from '../../domain/numeros'
import { inicioDaSemana, melhorSequencia, sequenciaAtual, treinosNoMes } from '../../domain/statusDia'
import { metasDoDia } from '../../domain/alimentacao'
import { duracaoEtapasMin } from '../../domain/seed'
import { Botao, Cartao, Titulo } from '../componentes/base'
import { CartaoAgua, CartaoPosTreino, CartaoProteina } from '../componentes/Cartoes'
import { QuadroDia } from '../componentes/QuadroDia'
import type { DadosBase } from '../dados'
import { useRegistrosDoDia } from '../dia'
import { COR_FUNDO, useStatusPeriodo } from '../status'
import { useIniciarTreino, useTreinoAberto } from '../useIniciar'
import { useMotivacao } from '../motivacao'
import { ConquistaNova } from './Conquistas'

const ICONE = { musculacao: '🏋️', esteira: '🏃', descanso: '🌿' } as const
const LETRA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

function saudacao(hora: number) {
  if (hora < 12) return 'Bom dia'
  if (hora < 18) return 'Boa tarde'
  return 'Boa noite'
}

export function Hoje({ dados }: { dados: DadosBase }) {
  const { perfil, config, metas, modelos, exercicios } = dados
  const [agora] = useState(() => new Date())
  const hoje = chaveData(agora)
  const plano = diaPlanejado(hoje, modelos, config)
  const meta = metasDoDia(hoje, modelos, config, metas)
  const reg = useRegistrosDoDia(hoje)
  const inicioSemana = inicioDaSemana(hoje)
  const semana = Array.from({ length: 7 }, (_, i) => somarDias(inicioSemana, i))
  const inicioMes = `${hoje.slice(0, 7)}-01`
  const inicio = [perfil.inicioPlano, inicioMes, inicioSemana].sort()[0]
  const dias = useStatusPeriodo(dados, inicio, semana[6], hoje) ?? []
  const mapa = new Map(dias.map((d) => [d.data, d]))
  const statusHoje = mapa.get(hoje)
  const ateHoje = dias.filter((d) => d.data <= hoje)
  const sequencia = sequenciaAtual(ateHoje)
  const melhor = melhorSequencia(ateHoje)
  const mesTreinos = treinosNoMes(dias, hoje, hoje)
  const pesos = useLiveQuery(() => db.pesos.orderBy('em').toArray()) ?? []
  const pesoAtual = pesos.at(-1)
  const variacao = pesoAtual ? Math.round((pesoAtual.kg - perfil.pesoInicialKg) * 10) / 10 : 0
  const semanaCiclo = semanaDoCiclo(inicioDoCiclo(perfil), hoje)
  const motivacao = useMotivacao(dados, hoje)
  const treinoFeitoHoje = reg?.sessoes.some((s) => s.status === 'concluida') ?? false
  const frase = fraseDoDia({
    hoje,
    tipoHoje: plano.tipo,
    treinoFeitoHoje,
    corHoje: statusHoje?.cor,
    corOntem: (mapa.get(somarDias(hoje, -1)) ?? motivacao?.dias.find((d) => d.data === somarDias(hoje, -1)))?.cor,
    sequencia,
    melhorSequencia: melhor,
    semanasCompletas: motivacao?.semanas.atual ?? 0,
  })
  const ultimoCopo = reg?.agua.reduce<number | undefined>((m, a) => Math.max(m ?? 0, a.em), undefined)
  const aviso = reg
    ? avisoAgua({ agora, ultimoCopoEm: ultimoCopo, totalMl: reg.agua.reduce((t, a) => t + a.ml, 0), metaMl: meta.aguaMl, lembretes: config.lembretes })
    : undefined
  const diasSemBackup = config.ultimoBackupEm ? Math.floor((agora.getTime() - config.ultimoBackupEm) / 86_400_000) : undefined
  const pedirBackup = hoje >= somarDias(perfil.inicioPlano, 7) && (diasSemBackup === undefined || diasSemBackup >= 14)
  const qtdConquistas = motivacao ? motivacao.progresso.filter((p) => p.feita || motivacao.obtidas.has(p.def.id)).length : 0
  const iniciar = useIniciarTreino(dados)
  const aberto = useTreinoAberto()
  const modeloAberto = aberto && modelos.find((m) => m.id === aberto.modeloId)

  return (
    <div className="space-y-4">
      <header>
        <p className="text-sm capitalize text-zinc-400">{formatarDiaLongo(hoje)}</p>
        <h1 className="text-3xl font-black">{saudacao(agora.getHours())}</h1>
        <p className="mt-1 text-sm font-semibold text-energia">
          {(perfil.ciclo ?? 1) > 1 ? `Ciclo ${perfil.ciclo} · ` : ''}Semana {Math.min(semanaCiclo, 8)} de 8{semanaCiclo > 8 ? ' (ciclo concluído)' : ''}
        </p>
        <p className="mt-2 text-lg font-semibold text-zinc-200">{frase}</p>
      </header>

      {motivacao && <ConquistaNova motivacao={motivacao} />}

      {semanaCiclo > 8 && <FimDoCiclo hoje={hoje} />}

      {aberto && modeloAberto && (
        <Link
          to={`/sessao/${aberto.id}`}
          className="flex items-center justify-between rounded-3xl bg-energia p-5 text-zinc-950"
        >
          <span>
            <span className="block text-sm font-bold">Treino em andamento</span>
            <span className="block text-xl font-black">{modeloAberto.nome}</span>
          </span>
          <span className="text-lg font-black">Continuar ▶</span>
        </Link>
      )}

      {statusHoje && (
        <Link to={`/dia/${hoje}`} className="block" aria-label="Ver a linha do tempo de hoje">
          <QuadroDia status={statusHoje} />
        </Link>
      )}

      <Cartao className="bg-gradient-to-br from-zinc-900 to-zinc-800">
        <Titulo>Treino de hoje</Titulo>
        <div className="flex items-start gap-3">
          <span className="text-5xl">{ICONE[plano.tipo]}</span>
          <div>
            <p className="text-2xl font-black">{plano.modelo?.nome ?? 'Descanso'}</p>
            <p className="text-zinc-400">
              {plano.feriado
                ? `Feriado: ${plano.feriado.nome}. Caminhada leve ou mobilidade, se quiser.`
                : plano.modelo?.observacao ?? 'Caminhada leve ou mobilidade, se quiser.'}
            </p>
          </div>
        </div>

        {plano.modelo?.tipo === 'musculacao' && (
          <ol className="mt-4 space-y-1.5">
            {plano.modelo.itens.map((it, i) => (
              <li key={it.exercicioId} className="flex items-center gap-2">
                <span className="w-5 text-right text-sm text-zinc-500">{i + 1}</span>
                <span className="flex-1 font-semibold">{exercicios.get(it.exercicioId)?.nome}</span>
                {it.prioritario && <span className="text-xs font-bold text-energia">PRIORIDADE</span>}
              </li>
            ))}
          </ol>
        )}
        {plano.modelo?.tipo === 'esteira' && (
          <p className="mt-4 font-semibold">
            {plano.modelo.etapas.length} etapas · {duracaoEtapasMin(plano.modelo.etapas)} min
          </p>
        )}

        {plano.modelo && !aberto && (
          <Botao className="mt-5 h-16 text-xl" onClick={() => void iniciar(plano.modelo!)}>
            Começar ▶
          </Botao>
        )}
      </Cartao>

      <div className="grid grid-cols-2 gap-4">
        <Cartao>
          <Titulo>Sequência</Titulo>
          <p className="text-4xl font-black tabular-nums">
            {sequencia} <span className="text-lg font-semibold text-zinc-400">{sequencia === 1 ? 'dia' : 'dias'}</span>
          </p>
          <p className="text-sm text-zinc-400">melhor: {melhor}</p>
          {motivacao && motivacao.semanas.atual > 0 && (
            <p className="text-sm font-semibold text-energia">
              {motivacao.semanas.atual} {motivacao.semanas.atual === 1 ? 'semana completa' : 'semanas completas'}
            </p>
          )}
        </Cartao>
        <Cartao>
          <Titulo>Treinos no mês</Titulo>
          <p className="text-4xl font-black tabular-nums text-energia">
            {mesTreinos.feitos}
            <span className="text-lg font-semibold text-zinc-400"> de {mesTreinos.planejados}</span>
          </p>
          <p className="text-sm text-zinc-400">feitos até hoje</p>
        </Cartao>
      </div>

      {reg && (
        <>
          <CartaoPosTreino
            dados={dados}
            tipo={plano.tipo}
            refeicoes={reg.refeicoes}
            treinoConcluido={reg.sessoes.some((s) => s.status === 'concluida')}
          />
          {aviso && (
            <p className="rounded-2xl bg-agua/15 px-4 py-3 font-semibold text-agua" role="status">
              💧 {aviso}
            </p>
          )}
          <CartaoAgua dados={dados} agua={reg.agua} meta={meta} data={hoje} hoje={hoje} />
          <CartaoProteina refeicoes={reg.refeicoes} meta={meta} />
        </>
      )}

      {motivacao && (
        <Link to="/conquistas" className="flex items-center justify-between rounded-3xl bg-zinc-900 p-5 ring-1 ring-white/5">
          <span>
            <span className="block text-xs font-semibold uppercase tracking-widest text-zinc-400">Conquistas</span>
            <span className="block text-2xl font-black">
              🏅 {qtdConquistas} <span className="text-lg font-semibold text-zinc-400">de {motivacao.progresso.length}</span>
            </span>
          </span>
          <span className="font-semibold text-energia">Ver ›</span>
        </Link>
      )}

      {pesoAtual && (
        <Cartao>
          <Titulo>Evolução</Titulo>
          <div className="flex items-baseline justify-between">
            <p className="text-3xl font-black tabular-nums">{formatarNumero(pesoAtual.kg)} kg</p>
            <p className={`font-bold ${variacao <= 0 ? 'text-energia' : 'text-zinc-300'}`}>
              {variacao > 0 ? '+' : ''}
              {formatarNumero(variacao)} kg desde o início
            </p>
          </div>
          <p className="text-sm text-zinc-400">Último peso em {formatarDataBR(pesoAtual.data)}.</p>
          <Link to="/evolucao" className="mt-2 block text-sm font-semibold text-energia">
            Ver gráficos, medidas e fotos ›
          </Link>
        </Cartao>
      )}

      {pedirBackup && (
        <Link to="/mais" className="block rounded-3xl bg-zinc-900 p-4 ring-1 ring-amber-400/30">
          <span className="block font-bold text-amber-300">
            💾 {diasSemBackup === undefined ? 'Você ainda não fez backup' : `Último backup há ${diasSemBackup} dias`}
          </span>
          <span className="block text-sm text-zinc-400">Seus dados ficam só neste celular. Toque para baixar uma cópia.</span>
        </Link>
      )}

      <Cartao>
        <Titulo>Sua manhã</Titulo>
        <ul className="space-y-2 text-lg">
          {plano.modelo && (
            <li>
              <b>{perfil.horaTreino}</b> treino{perfil.treinoEmJejum ? ' em jejum' : ''}
            </li>
          )}
          <li>
            <b>{perfil.horaCafe}</b> café da manhã
            {plano.modelo && perfil.treinoEmJejum ? ', a refeição pós-treino' : ''}
          </li>
        </ul>
      </Cartao>

      <Cartao>
        <div className="mb-3 flex items-center justify-between">
          <Titulo>Esta semana</Titulo>
          <Link to="/calendario" className="text-sm font-semibold text-energia">
            Calendário ›
          </Link>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {semana.map((d) => {
            const p = diaPlanejado(d, modelos, config)
            const s = mapa.get(d)
            return (
              <Link key={d} to={`/dia/${d}`} className="flex flex-col items-center gap-1 rounded-xl py-1">
                <span className="text-xs text-zinc-500">{LETRA[dataDaChave(d).getDay()]}</span>
                <span
                  className={`grid h-10 w-10 place-items-center rounded-full text-sm font-bold ${COR_FUNDO[s?.cor ?? 'futuro']} ${d === hoje ? 'outline-2 outline-offset-2 outline-zinc-50' : ''}`}
                >
                  {dataDaChave(d).getDate()}
                </span>
                <span className="text-base">{p.feriado ? '🎉' : ICONE[p.tipo]}</span>
              </Link>
            )
          })}
        </div>
      </Cartao>
    </div>
  )
}

/** Aviso de fim das 8 semanas, com a opção de começar outro ciclo. */
function FimDoCiclo({ hoje }: { hoje: string }) {
  const [terceira, setTerceira] = useState(true)
  return (
    <Cartao className="bg-gradient-to-br from-violet-900 to-zinc-900 ring-violet-400/30">
      <p className="text-4xl">🎓</p>
      <p className="text-2xl font-black">Você completou as 8 semanas!</p>
      <p className="mt-1 text-zinc-300">
        Dá para começar outro ciclo com o mesmo plano e as cargas de agora. O histórico continua guardado.
      </p>
      <label className="mt-3 flex items-center gap-3 rounded-2xl bg-zinc-950/40 p-3">
        <input type="checkbox" checked={terceira} onChange={(e) => setTerceira(e.target.checked)} className="h-6 w-6 accent-lime-400" />
        <span>Subir os exercícios prioritários para 3 séries</span>
      </label>
      <Botao className="mt-3" onClick={() => void novoCiclo(db, hoje, { terceiraSerie: terceira })}>
        Começar novo ciclo
      </Botao>
      <Link to="/historico" className="mt-3 block text-center text-sm font-semibold text-energia">
        Ver histórico e recordes ›
      </Link>
    </Cartao>
  )
}
