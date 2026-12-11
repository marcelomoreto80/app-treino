import type { Configuracoes, DataChave, Perfil } from '../db/tipos'
import { dataDaChave, feriadoDoDia, somarDias } from './datas'

export type Lembretes = Configuracoes['lembretes']

export const LEMBRETES_PADRAO: Lembretes = {
  treinoLigado: true,
  aguaLigado: true,
  aguaACadaH: 2,
  aguaInicio: '08:00',
  aguaFim: '20:00',
}

/** Antecedência padrão do lembrete de treino. */
export const ANTECEDENCIA_TREINO_MIN = 15

const paraMin = (hora: string) => {
  const [h, m] = hora.split(':').map(Number)
  return h * 60 + m
}
const paraHora = (min: number) => {
  const t = ((min % 1440) + 1440) % 1440
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}

export function somarMinutos(hora: string, min: number): string {
  return paraHora(paraMin(hora) + min)
}

/** Hora do lembrete de treino: a escolhida, ou 15 min antes do treino. */
export function horaLembreteTreino(l: Lembretes, perfil: Pick<Perfil, 'horaTreino'>): string {
  return l.treinoHora ?? somarMinutos(perfil.horaTreino, -ANTECEDENCIA_TREINO_MIN)
}

/** Horários dos lembretes de água, de `aguaInicio` até `aguaFim`, a cada `aguaACadaH` horas. */
export function horariosAgua(l: Pick<Lembretes, 'aguaACadaH' | 'aguaInicio' | 'aguaFim'>): string[] {
  const passo = Math.round(l.aguaACadaH * 60)
  if (passo < 30) return []
  const fim = paraMin(l.aguaFim)
  const lista: string[] = []
  for (let t = paraMin(l.aguaInicio); t <= fim; t += passo) lista.push(paraHora(t))
  return lista
}

/**
 * Aviso de água dentro do app: só no horário dos lembretes, com a meta ainda aberta e
 * quando o último copo (ou o início do horário) foi há mais tempo que o intervalo.
 */
export function avisoAgua(p: {
  agora: Date
  ultimoCopoEm?: number
  totalMl: number
  metaMl: number
  lembretes: Lembretes
}): string | undefined {
  const l = p.lembretes
  if (!l.aguaLigado || p.totalMl >= p.metaMl) return undefined
  const agoraMin = p.agora.getHours() * 60 + p.agora.getMinutes()
  if (agoraMin < paraMin(l.aguaInicio) || agoraMin > paraMin(l.aguaFim)) return undefined
  const inicioJanela = new Date(p.agora)
  inicioJanela.setHours(0, paraMin(l.aguaInicio), 0, 0)
  const desde = Math.max(p.ultimoCopoEm ?? 0, inicioJanela.getTime())
  const horas = (p.agora.getTime() - desde) / 3_600_000
  if (horas < l.aguaACadaH) return undefined
  const h = Math.floor(horas)
  if (p.ultimoCopoEm === undefined || p.ultimoCopoEm < inicioJanela.getTime()) return 'Nenhum copo de água ainda hoje. Que tal um agora?'
  return `Faz mais de ${h} ${h === 1 ? 'hora' : 'horas'} desde o último copo de água.`
}

// ---------- Agenda (Google Agenda e arquivo .ics) ----------

const DIAS_ICS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']

const dataIcs = (chave: DataChave, hora: string) => `${chave.replaceAll('-', '')}T${hora.replace(':', '')}00`

const escapar = (t: string) => t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')

/** Primeiro dia a partir de `inicio` que cai num dos dias da semana. */
function primeiroDia(inicio: DataChave, diasSemana: number[]): DataChave {
  let d = inicio
  for (let i = 0; i < 7 && !diasSemana.includes(dataDaChave(d).getDay()); i++) d = somarDias(d, 1)
  return d
}

export interface PlanoLembretes {
  inicio: DataChave
  fuso: string
  treino?: { hora: string; diasSemana: number[]; titulo: string; feriados: DataChave[] }
  agua?: { horarios: string[] }
}

/** Monta o plano de lembretes a partir das configurações. */
export function planoLembretes(p: {
  hoje: DataChave
  fuso: string
  perfil: Pick<Perfil, 'horaTreino'>
  config: Pick<Configuracoes, 'lembretes' | 'feriadosNacionais' | 'feriadosFacultativos' | 'feriadosExtras'>
  diasTreino: number[]
}): PlanoLembretes {
  const l = p.config.lembretes
  const plano: PlanoLembretes = { inicio: p.hoje, fuso: p.fuso }
  if (l.treinoLigado && p.diasTreino.length > 0) {
    const feriados: DataChave[] = []
    for (let i = 0; i < 366; i++) {
      const d = somarDias(p.hoje, i)
      if (p.diasTreino.includes(dataDaChave(d).getDay()) && feriadoDoDia(d, p.config)) feriados.push(d)
    }
    plano.treino = {
      hora: horaLembreteTreino(l, p.perfil),
      diasSemana: [...p.diasTreino].sort(),
      titulo: `Treino às ${p.perfil.horaTreino}`,
      feriados,
    }
  }
  if (l.aguaLigado) {
    const horarios = horariosAgua(l)
    if (horarios.length) plano.agua = { horarios }
  }
  return plano
}

/** Arquivo .ics com eventos que se repetem e aviso na hora. Feriados ficam de fora do treino. */
export function gerarIcs(plano: PlanoLembretes, agora: Date): string {
  const stamp = agora.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  const linhas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//App de treino//Lembretes//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Treino e água',
    `X-WR-TIMEZONE:${plano.fuso}`,
  ]
  const evento = (uid: string, dia: DataChave, hora: string, duracaoMin: number, titulo: string, rrule: string, descricao: string, excecoes: DataChave[] = []) => {
    linhas.push(
      'BEGIN:VEVENT',
      `UID:${uid}@app-treino`,
      `DTSTAMP:${stamp}`,
      `DTSTART;TZID=${plano.fuso}:${dataIcs(dia, hora)}`,
      `DTEND;TZID=${plano.fuso}:${dataIcs(dia, somarMinutos(hora, duracaoMin))}`,
      `RRULE:${rrule}`,
      ...excecoes.map((e) => `EXDATE;TZID=${plano.fuso}:${dataIcs(e, hora)}`),
      `SUMMARY:${escapar(titulo)}`,
      `DESCRIPTION:${escapar(descricao)}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapar(titulo)}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    )
  }
  if (plano.treino) {
    const t = plano.treino
    evento(
      'treino',
      primeiroDia(plano.inicio, t.diasSemana),
      t.hora,
      15,
      `🏋️ ${t.titulo}`,
      `FREQ=WEEKLY;BYDAY=${t.diasSemana.map((d) => DIAS_ICS[d]).join(',')}`,
      'Abra o app e toque em Começar.',
      t.feriados,
    )
  }
  for (const hora of plano.agua?.horarios ?? []) {
    evento(`agua-${hora.replace(':', '')}`, plano.inicio, hora, 5, '💧 Beber água', 'FREQ=DAILY', 'Registre o copo no app com o botão +.')
  }
  linhas.push('END:VCALENDAR')
  return linhas.join('\r\n') + '\r\n'
}

/** Link que abre o Google Agenda já com o evento preenchido, repetindo como pedido. */
export function linkGoogleAgenda(p: {
  titulo: string
  dia: DataChave
  hora: string
  duracaoMin: number
  rrule: string
  fuso: string
  detalhes?: string
}): string {
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: p.titulo,
    dates: `${dataIcs(p.dia, p.hora)}/${dataIcs(p.dia, somarMinutos(p.hora, p.duracaoMin))}`,
    ctz: p.fuso,
    recur: `RRULE:${p.rrule}`,
  })
  if (p.detalhes) q.set('details', p.detalhes)
  return `https://calendar.google.com/calendar/render?${q.toString()}`
}

/** Links do Google Agenda para cada lembrete do plano. */
export function linksDoPlano(plano: PlanoLembretes): { rotulo: string; url: string }[] {
  const links: { rotulo: string; url: string }[] = []
  if (plano.treino) {
    const t = plano.treino
    links.push({
      rotulo: `Treino às ${t.hora}`,
      url: linkGoogleAgenda({
        titulo: `🏋️ ${t.titulo}`,
        dia: primeiroDia(plano.inicio, t.diasSemana),
        hora: t.hora,
        duracaoMin: 15,
        rrule: `FREQ=WEEKLY;BYDAY=${t.diasSemana.map((d) => DIAS_ICS[d]).join(',')}`,
        fuso: plano.fuso,
        detalhes: 'Abra o app e toque em Começar.',
      }),
    })
  }
  for (const hora of plano.agua?.horarios ?? []) {
    links.push({
      rotulo: `Água às ${hora}`,
      url: linkGoogleAgenda({ titulo: '💧 Beber água', dia: plano.inicio, hora, duracaoMin: 5, rrule: 'FREQ=DAILY', fuso: plano.fuso }),
    })
  }
  return links
}
