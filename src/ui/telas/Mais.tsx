import { useState } from 'react'
import { db } from '../../db/db'
import type { Configuracoes, Limitacao, MetasTipoDia, TipoDia } from '../../db/tipos'
import { chaveData, feriadosDoAno, formatarDataBR } from '../../domain/datas'
import { NOME_TIPO_DIA, validarMetas } from '../../domain/metas'
import { lerNumeroBR } from '../../domain/numeros'
import { Botao, CampoTexto, Cartao, Chip, Interruptor, Titulo } from '../componentes/base'
import type { DadosBase } from '../dados'
import { Lembretes } from '../componentes/Lembretes'
import { Backup } from '../componentes/Backup'
import { Instalar } from '../componentes/Instalar'

const TIPOS: TipoDia[] = ['musculacao', 'esteira', 'descanso']

function MetasPorTipo({ metas, caloriasLigadas }: { metas: Record<TipoDia, MetasTipoDia>; caloriasLigadas: boolean }) {
  const paraTexto = () =>
    Object.fromEntries(
      TIPOS.map((t) => [
        t,
        {
          proteinaG: String(metas[t].proteinaG),
          aguaMl: String(metas[t].aguaMl),
          caloriasKcal: metas[t].caloriasKcal ? String(metas[t].caloriasKcal) : '',
        },
      ]),
    ) as Record<TipoDia, { proteinaG: string; aguaMl: string; caloriasKcal: string }>
  const [texto, setTexto] = useState(paraTexto)
  const [msg, setMsg] = useState<{ ok: boolean; texto: string }>()

  async function salvar() {
    const novas: MetasTipoDia[] = TIPOS.map((t) => ({
      tipo: t,
      proteinaG: lerNumeroBR(texto[t].proteinaG) ?? 0,
      aguaMl: lerNumeroBR(texto[t].aguaMl) ?? 0,
      caloriasKcal: caloriasLigadas ? lerNumeroBR(texto[t].caloriasKcal) : metas[t].caloriasKcal,
    }))
    for (const m of novas) {
      const erro = validarMetas(m)
      if (erro) return setMsg({ ok: false, texto: `${NOME_TIPO_DIA[m.tipo]}: ${erro}` })
    }
    await db.metas.bulkPut(novas)
    setMsg({ ok: true, texto: 'Metas salvas.' })
  }

  const mudar = (t: TipoDia, campo: 'proteinaG' | 'aguaMl' | 'caloriasKcal', v: string) =>
    setTexto((s) => ({ ...s, [t]: { ...s[t], [campo]: v } }))

  return (
    <Cartao>
      <Titulo>Metas por tipo de dia</Titulo>
      <div className="space-y-5">
        {TIPOS.map((t) => (
          <div key={t}>
            <p className="mb-2 font-bold">{NOME_TIPO_DIA[t]}</p>
            <div className={`grid gap-3 ${caloriasLigadas ? 'grid-cols-3' : 'grid-cols-2'}`}>
              <CampoTexto rotulo="Proteína" sufixo="g" tipo="numeric" valor={texto[t].proteinaG} onChange={(v) => mudar(t, 'proteinaG', v)} />
              <CampoTexto rotulo="Água" sufixo="ml" tipo="numeric" valor={texto[t].aguaMl} onChange={(v) => mudar(t, 'aguaMl', v)} />
              {caloriasLigadas && (
                <CampoTexto rotulo="Calorias" sufixo="kcal" tipo="numeric" valor={texto[t].caloriasKcal} onChange={(v) => mudar(t, 'caloriasKcal', v)} />
              )}
            </div>
          </div>
        ))}
      </div>
      {msg && <p className={`mt-3 font-semibold ${msg.ok ? 'text-energia' : 'text-red-300'}`}>{msg.texto}</p>}
      <Botao className="mt-4" onClick={salvar}>
        Salvar metas
      </Botao>
    </Cartao>
  )
}

function Feriados({ config }: { config: Configuracoes }) {
  const [data, setData] = useState('')
  const [nome, setNome] = useState('')
  const [hoje] = useState(() => chaveData(new Date()))
  const ano = Number(hoje.slice(0, 4))
  const nacionais = config.feriadosNacionais
    ? [...feriadosDoAno(ano, config.feriadosFacultativos), ...feriadosDoAno(ano + 1, config.feriadosFacultativos)]
    : []
  const proximos = [...nacionais, ...config.feriadosExtras]
    .filter((f) => f.data >= hoje)
    .sort((a, b) => a.data.localeCompare(b.data))
    .slice(0, 6)

  const atualizar = (mudanca: Partial<Configuracoes>) => db.config.update('config', mudanca)

  async function adicionar() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !nome.trim()) return
    await atualizar({
      feriadosExtras: [...config.feriadosExtras.filter((f) => f.data !== data), { data, nome: nome.trim() }],
    })
    setData('')
    setNome('')
  }

  return (
    <Cartao>
      <Titulo>Feriados (contam como descanso)</Titulo>
      <Interruptor rotulo="Feriados nacionais" ligado={config.feriadosNacionais} onChange={(v) => atualizar({ feriadosNacionais: v })} />
      <Interruptor
        rotulo="Carnaval e Corpus Christi"
        detalhe="Pontos facultativos"
        ligado={config.feriadosFacultativos}
        onChange={(v) => atualizar({ feriadosFacultativos: v })}
      />
      <p className="mb-2 mt-4 text-sm font-semibold text-zinc-400">Próximos</p>
      <ul className="space-y-1">
        {proximos.map((f) => (
          <li key={f.data + f.nome} className="flex justify-between">
            <span>{f.nome}</span>
            <span className="tabular-nums text-zinc-400">{formatarDataBR(f.data)}</span>
          </li>
        ))}
      </ul>
      <p className="mb-2 mt-4 text-sm font-semibold text-zinc-400">Adicionar feriado da cidade ou folga</p>
      <div className="space-y-3">
        <CampoTexto rotulo="Data" tipo="date" valor={data} onChange={setData} />
        <CampoTexto rotulo="Nome" tipo="text" valor={nome} onChange={setNome} placeholder="Aniversário da cidade" />
        <Botao variante="secundario" onClick={adicionar}>
          Adicionar
        </Botao>
      </div>
      {config.feriadosExtras.length > 0 && (
        <ul className="mt-3 space-y-1">
          {config.feriadosExtras.map((f) => (
            <li key={f.data} className="flex items-center justify-between">
              <span>
                {f.nome} · {formatarDataBR(f.data)}
              </span>
              <button
                type="button"
                className="min-h-10 px-3 text-red-300"
                onClick={() => atualizar({ feriadosExtras: config.feriadosExtras.filter((x) => x.data !== f.data) })}
              >
                Remover
              </button>
            </li>
          ))}
        </ul>
      )}
    </Cartao>
  )
}

function PerfilRotina({ dados }: { dados: DadosBase }) {
  const { perfil } = dados
  const [horaTreino, setHoraTreino] = useState(perfil.horaTreino)
  const [horaCafe, setHoraCafe] = useState(perfil.horaCafe)

  const alternar = (l: Limitacao) =>
    db.perfil.update('eu', {
      limitacoes: perfil.limitacoes.includes(l) ? perfil.limitacoes.filter((x) => x !== l) : [...perfil.limitacoes, l],
    })

  return (
    <Cartao>
      <Titulo>Rotina e limitações</Titulo>
      <div className="grid grid-cols-2 gap-3">
        <CampoTexto
          rotulo="Treino"
          tipo="time"
          valor={horaTreino}
          onChange={(v) => {
            setHoraTreino(v)
            if (v) db.perfil.update('eu', { horaTreino: v })
          }}
        />
        <CampoTexto
          rotulo="Café"
          tipo="time"
          valor={horaCafe}
          onChange={(v) => {
            setHoraCafe(v)
            if (v) db.perfil.update('eu', { horaCafe: v })
          }}
        />
      </div>
      <Interruptor
        rotulo="Treino em jejum"
        ligado={perfil.treinoEmJejum}
        onChange={(v) => db.perfil.update('eu', { treinoEmJejum: v })}
      />
      <p className="mb-2 mt-2 text-sm font-semibold text-zinc-400">Dores ou limitações</p>
      <div className="flex flex-wrap gap-2">
        {(['joelho', 'coluna', 'outra'] as Limitacao[]).map((l) => (
          <Chip key={l} ativo={perfil.limitacoes.includes(l)} onClick={() => alternar(l)}>
            {l[0].toUpperCase() + l.slice(1)}
          </Chip>
        ))}
      </div>
    </Cartao>
  )
}

function AguaComida({ config }: { config: Configuracoes }) {
  const [nome, setNome] = useState('')
  const [ml, setMl] = useState('')
  const [pos, setPos] = useState(String(config.proteinaPosTreinoG))
  const [erro, setErro] = useState<string>()

  async function adicionarCopo() {
    setErro(undefined)
    const valor = lerNumeroBR(ml)
    if (!nome.trim()) return setErro('Dê um nome ao copo.')
    if (valor === undefined || valor < 50 || valor > 3000) return setErro('Confira os ml (50 a 3000).')
    await db.config.update('config', { coposPersonalizados: [...config.coposPersonalizados, { nome: nome.trim(), ml: valor }] })
    setNome('')
    setMl('')
  }

  async function salvarPos() {
    setErro(undefined)
    const g = lerNumeroBR(pos)
    if (g === undefined || g < 0 || g > 100) return setErro('Confira a proteína do pós-treino (0 a 100 g).')
    await db.config.update('config', { proteinaPosTreinoG: g })
  }

  return (
    <Cartao>
      <Titulo>Água e comida</Titulo>
      <p className="mb-2 font-semibold">Meus copos</p>
      <ul className="mb-3 space-y-1">
        {config.coposPersonalizados.map((c, i) => (
          <li key={`${c.nome}-${i}`} className="flex items-center justify-between">
            <span>
              {c.nome} <span className="text-agua">{c.ml} ml</span>
            </span>
            <button
              type="button"
              className="min-h-10 px-3 text-sm text-red-300"
              onClick={() =>
                db.config.update('config', { coposPersonalizados: config.coposPersonalizados.filter((_, j) => j !== i) })
              }
            >
              Apagar
            </button>
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-[2fr_1fr] gap-2">
        <CampoTexto rotulo="Nome do copo" tipo="text" valor={nome} onChange={setNome} placeholder="Copo do trabalho" />
        <CampoTexto rotulo="Volume" sufixo="ml" tipo="numeric" valor={ml} onChange={setMl} placeholder="300" />
      </div>
      <Botao variante="secundario" className="mt-3" onClick={() => void adicionarCopo()}>
        Adicionar copo
      </Botao>

      <div className="mt-5 grid grid-cols-[1fr_auto] items-end gap-2">
        <CampoTexto rotulo="Proteína no pós-treino" sufixo="g" valor={pos} onChange={setPos} />
        <Botao variante="secundario" className="w-auto" onClick={() => void salvarPos()}>
          Salvar
        </Botao>
      </div>
      {erro && <p className="mt-2 text-red-300">{erro}</p>}

      <div className="mt-5">
        <Interruptor
          rotulo="Refeição fora do plano tira o “alimentação ok”"
          detalhe="Ligado: o dia só conta como alimentação ok se a proteína bater e nenhuma refeição tiver 👎. Desligado: basta a proteína."
          ligado={config.alimentacaoOkSemForaDoPlano}
          onChange={(v) => db.config.update('config', { alimentacaoOkSemForaDoPlano: v })}
        />
      </div>
    </Cartao>
  )
}

function CoresDoDia({ config }: { config: Configuracoes }) {
  const [treino, setTreino] = useState(String(config.pesosPontuacao.treino))
  const [agua, setAgua] = useState(String(config.pesosPontuacao.agua))
  const [alim, setAlim] = useState(String(config.pesosPontuacao.alimentacao))
  const [verde, setVerde] = useState(String(config.limitesCor.verde))
  const [amarelo, setAmarelo] = useState(String(config.limitesCor.amarelo))
  const [msg, setMsg] = useState<{ ok: boolean; texto: string }>()

  async function salvar() {
    const p = [treino, agua, alim].map((v) => lerNumeroBR(v) ?? -1)
    const [v, a] = [verde, amarelo].map((x) => lerNumeroBR(x) ?? -1)
    if (p.some((x) => x < 0 || x > 100) || p[1] + p[2] === 0) return setMsg({ ok: false, texto: 'Confira os pesos (0 a 100, água ou alimentação acima de 0).' })
    if (!(v > a && a >= 0 && v <= 100)) return setMsg({ ok: false, texto: 'O verde precisa ser maior que o amarelo, de 0 a 100.' })
    await db.config.update('config', {
      pesosPontuacao: { treino: p[0], agua: p[1], alimentacao: p[2] },
      limitesCor: { verde: v, amarelo: a },
    })
    setMsg({ ok: true, texto: 'Salvo. O calendário já usa as novas regras.' })
  }

  return (
    <Cartao>
      <Titulo>Nota e cores do dia</Titulo>
      <p className="mb-3 text-sm text-zinc-400">Quanto cada parte vale na nota do dia. No descanso o treino sai da conta.</p>
      <div className="grid grid-cols-3 gap-2">
        <CampoTexto rotulo="Treino" tipo="numeric" valor={treino} onChange={setTreino} />
        <CampoTexto rotulo="Água" tipo="numeric" valor={agua} onChange={setAgua} />
        <CampoTexto rotulo="Alimentação" tipo="numeric" valor={alim} onChange={setAlim} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <CampoTexto rotulo="Verde a partir de" sufixo="pts" tipo="numeric" valor={verde} onChange={setVerde} />
        <CampoTexto rotulo="Amarelo a partir de" sufixo="pts" tipo="numeric" valor={amarelo} onChange={setAmarelo} />
      </div>
      {msg && <p className={`mt-2 ${msg.ok ? 'text-energia' : 'text-red-300'}`}>{msg.texto}</p>}
      <Botao variante="secundario" className="mt-3" onClick={() => void salvar()}>
        Salvar regras
      </Botao>
      <div className="mt-4">
        <Interruptor
          rotulo="Descanso cumprido fica azul"
          detalhe="Desligado: fica verde como um dia de treino completo."
          ligado={config.azulNoDescanso}
          onChange={(v) => db.config.update('config', { azulNoDescanso: v })}
        />
      </div>
    </Cartao>
  )
}

export function Mais({ dados }: { dados: DadosBase }) {
  const { config, metas } = dados
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-black">Configurações</h1>
      <Cartao>
        <Interruptor
          rotulo="Contar calorias"
          detalhe="Desligado: o app foca só em proteína."
          ligado={config.caloriasLigadas}
          onChange={(v) => db.config.update('config', { caloriasLigadas: v })}
        />
      </Cartao>
      <MetasPorTipo key={String(config.caloriasLigadas)} metas={metas} caloriasLigadas={config.caloriasLigadas} />
      <Lembretes key={JSON.stringify(config.lembretes) + dados.perfil.horaTreino} dados={dados} />
      <CoresDoDia config={config} />
      <AguaComida config={config} />
      <PerfilRotina dados={dados} />
      <Feriados config={config} />
      <Backup dados={dados} />
      <Instalar />
      <p className="pb-4 text-center text-sm text-zinc-500">Para mudar exercícios, séries e dias, use Treino › Editar.</p>
    </div>
  )
}
