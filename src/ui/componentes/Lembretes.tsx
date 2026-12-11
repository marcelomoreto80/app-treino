import { useState } from 'react'
import { db } from '../../db/db'
import { chaveData } from '../../domain/datas'
import { gerarIcs, horaLembreteTreino, linksDoPlano, planoLembretes, type Lembretes as ConfigLembretes } from '../../domain/lembretes'
import { lerNumeroBR } from '../../domain/numeros'
import type { DadosBase } from '../dados'
import { Botao, CampoTexto, Cartao, Interruptor, Titulo } from './base'

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/

function fusoDoAparelho(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo'
  } catch {
    return 'America/Sao_Paulo'
  }
}

export function Lembretes({ dados }: { dados: DadosBase }) {
  const { config, perfil, modelos } = dados
  const l = config.lembretes
  const horaPadrao = horaLembreteTreino({ ...l, treinoHora: undefined }, perfil)
  const [horaTreino, setHoraTreino] = useState(horaLembreteTreino(l, perfil))
  const [aCada, setACada] = useState(String(l.aguaACadaH).replace('.', ','))
  const [inicio, setInicio] = useState(l.aguaInicio)
  const [fim, setFim] = useState(l.aguaFim)
  const [msg, setMsg] = useState<{ ok: boolean; texto: string }>()
  const [hoje] = useState(() => chaveData(new Date()))

  const atualizar = (mudanca: Partial<ConfigLembretes>) => db.config.update('config', { lembretes: { ...l, ...mudanca } })

  async function salvar() {
    const intervalo = lerNumeroBR(aCada)
    if (!HORA.test(horaTreino) || !HORA.test(inicio) || !HORA.test(fim)) return setMsg({ ok: false, texto: 'Confira os horários.' })
    if (intervalo === undefined || intervalo < 0.5 || intervalo > 6) return setMsg({ ok: false, texto: 'O intervalo da água vai de 0,5 a 6 horas.' })
    if (inicio >= fim) return setMsg({ ok: false, texto: 'O horário de início da água precisa ser antes do fim.' })
    await atualizar({
      treinoHora: horaTreino === horaPadrao ? undefined : horaTreino,
      aguaACadaH: intervalo,
      aguaInicio: inicio,
      aguaFim: fim,
    })
    setMsg({ ok: true, texto: 'Salvo. Se já colocou os lembretes na agenda, coloque de novo com os horários novos.' })
  }

  const plano = planoLembretes({
    hoje,
    fuso: fusoDoAparelho(),
    perfil,
    config,
    diasTreino: [...new Set(modelos.map((m) => m.diaSemana))],
  })
  const links = linksDoPlano(plano)

  function baixarIcs() {
    const blob = new Blob([gerarIcs(plano, new Date())], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'lembretes-treino-agua.ics'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <Cartao>
      <Titulo>Lembretes</Titulo>
      <Interruptor
        rotulo="Lembrete de treino"
        detalhe="Nos dias de treino. Feriados ficam de fora."
        ligado={l.treinoLigado}
        onChange={(v) => void atualizar({ treinoLigado: v })}
      />
      {l.treinoLigado && <CampoTexto rotulo="Hora do aviso de treino" tipo="time" valor={horaTreino} onChange={setHoraTreino} />}
      <div className="mt-2">
        <Interruptor
          rotulo="Lembretes de água"
          detalhe="Durante o dia, no intervalo escolhido."
          ligado={l.aguaLigado}
          onChange={(v) => void atualizar({ aguaLigado: v })}
        />
      </div>
      {l.aguaLigado && (
        <div className="grid grid-cols-3 gap-2">
          <CampoTexto rotulo="A cada" sufixo="h" valor={aCada} onChange={setACada} />
          <CampoTexto rotulo="Das" tipo="time" valor={inicio} onChange={setInicio} />
          <CampoTexto rotulo="Até" tipo="time" valor={fim} onChange={setFim} />
        </div>
      )}
      {msg && <p className={`mt-2 ${msg.ok ? 'text-energia' : 'text-red-300'}`}>{msg.texto}</p>}
      <Botao variante="secundario" className="mt-3" onClick={() => void salvar()}>
        Salvar horários
      </Botao>

      {links.length > 0 && (
        <div className="mt-5 border-t border-white/10 pt-4">
          <p className="font-bold">Colocar na agenda do celular</p>
          <p className="mt-1 text-sm text-zinc-400">
            Com o app fechado, o Chrome do Android não consegue tocar um aviso sozinho (isso exigiria um servidor). O Google Agenda
            avisa mesmo com o celular bloqueado. Toque em cada um e salve o evento, que já vem repetindo. Ao salvar, deixe a
            notificação em "no horário do evento".
          </p>
          <ul className="mt-3 grid grid-cols-2 gap-2">
            {links.map((link) => (
              <li key={link.rotulo}>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="grid min-h-12 place-items-center rounded-2xl bg-zinc-800 px-2 text-center font-semibold"
                >
                  {link.rotulo}
                </a>
              </li>
            ))}
          </ul>
          <Botao variante="secundario" className="mt-3" onClick={baixarIcs}>
            Baixar todos num arquivo (.ics)
          </Botao>
          <p className="mt-2 text-sm text-zinc-400">
            O arquivo coloca todos de uma vez, com aviso na hora: importe no Google Agenda pelo computador (Configurações › Importar)
            ou abra numa agenda que aceite o arquivo.
          </p>
        </div>
      )}
      <p className="mt-3 text-sm text-zinc-400">Com o app aberto, a tela Hoje também avisa quando você passa do intervalo sem beber água.</p>
    </Cartao>
  )
}
