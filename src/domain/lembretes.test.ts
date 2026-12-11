import { describe, expect, it } from 'vitest'
import { CONFIG_PADRAO } from './metas'
import {
  avisoAgua, gerarIcs, horaLembreteTreino, horariosAgua, LEMBRETES_PADRAO, linksDoPlano, planoLembretes, somarMinutos,
} from './lembretes'

describe('horários', () => {
  it('lembrete de treino 15 min antes, ou na hora escolhida', () => {
    expect(horaLembreteTreino(LEMBRETES_PADRAO, { horaTreino: '05:00' })).toBe('04:45')
    expect(horaLembreteTreino({ ...LEMBRETES_PADRAO, treinoHora: '04:30' }, { horaTreino: '05:00' })).toBe('04:30')
    expect(somarMinutos('00:10', -15)).toBe('23:55')
  })

  it('água a cada 2 h das 8h às 20h', () => {
    expect(horariosAgua(LEMBRETES_PADRAO)).toEqual(['08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00'])
    expect(horariosAgua({ aguaACadaH: 1.5, aguaInicio: '09:00', aguaFim: '13:00' })).toEqual(['09:00', '10:30', '12:00'])
  })
})

describe('aviso de água no app', () => {
  const base = { totalMl: 1000, metaMl: 3350, lembretes: LEMBRETES_PADRAO }
  const as = (h: number, m = 0) => new Date(2026, 11, 11, h, m)

  it('avisa quando passou do intervalo desde o último copo', () => {
    expect(avisoAgua({ ...base, agora: as(13), ultimoCopoEm: as(10, 30).getTime() })).toBe('Faz mais de 2 horas desde o último copo de água.')
    expect(avisoAgua({ ...base, agora: as(13), ultimoCopoEm: as(11, 30).getTime() })).toBeUndefined()
  })

  it('não avisa fora do horário, com a meta batida ou desligado', () => {
    expect(avisoAgua({ ...base, agora: as(7), ultimoCopoEm: undefined })).toBeUndefined()
    expect(avisoAgua({ ...base, agora: as(21) })).toBeUndefined()
    expect(avisoAgua({ ...base, totalMl: 3400, agora: as(15) })).toBeUndefined()
    expect(avisoAgua({ ...base, lembretes: { ...LEMBRETES_PADRAO, aguaLigado: false }, agora: as(15) })).toBeUndefined()
  })

  it('conta a partir das 8h quando ainda não bebeu nada', () => {
    expect(avisoAgua({ ...base, totalMl: 0, agora: as(9) })).toBeUndefined()
    expect(avisoAgua({ ...base, totalMl: 0, agora: as(10, 5) })).toBe('Nenhum copo de água ainda hoje. Que tal um agora?')
  })
})

describe('agenda', () => {
  const plano = planoLembretes({
    hoje: '2026-12-11',
    fuso: 'America/Sao_Paulo',
    perfil: { horaTreino: '05:00' },
    config: CONFIG_PADRAO,
    diasTreino: [1, 2, 3, 4, 5],
  })

  it('treino nos dias úteis, sem os feriados, e água todo dia', () => {
    expect(plano.treino).toMatchObject({ hora: '04:45', diasSemana: [1, 2, 3, 4, 5], titulo: 'Treino às 05:00' })
    // Natal (sexta) e Confraternização (sexta) caem em dia de treino
    expect(plano.treino?.feriados.slice(0, 2)).toEqual(['2026-12-25', '2027-01-01'])
    expect(plano.agua?.horarios).toHaveLength(7)
  })

  it('arquivo .ics com repetição, fuso, aviso na hora e feriados de fora', () => {
    const ics = gerarIcs(plano, new Date(Date.UTC(2026, 11, 11, 22, 0)))
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
    expect(ics).toContain('DTSTART;TZID=America/Sao_Paulo:20261211T044500')
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR')
    expect(ics).toContain('EXDATE;TZID=America/Sao_Paulo:20261225T044500')
    expect(ics).toContain('TRIGGER:PT0M')
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(8)
    expect(ics).toContain('DTSTAMP:20261211T220000Z')
    expect(ics.trimEnd().endsWith('END:VCALENDAR')).toBe(true)
  })

  it('o primeiro lembrete de treino cai num dia de treino', () => {
    const sabado = planoLembretes({ hoje: '2026-12-12', fuso: 'America/Sao_Paulo', perfil: { horaTreino: '05:00' }, config: CONFIG_PADRAO, diasTreino: [1, 3, 5] })
    expect(gerarIcs(sabado, new Date())).toContain('DTSTART;TZID=America/Sao_Paulo:20261214T044500')
  })

  it('links do Google Agenda com repetição e fuso', () => {
    const links = linksDoPlano(plano)
    expect(links.map((l) => l.rotulo)).toEqual(['Treino às 04:45', 'Água às 08:00', 'Água às 10:00', 'Água às 12:00', 'Água às 14:00', 'Água às 16:00', 'Água às 18:00', 'Água às 20:00'])
    const url = new URL(links[0].url)
    expect(url.origin).toBe('https://calendar.google.com')
    expect(url.searchParams.get('recur')).toBe('RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR')
    expect(url.searchParams.get('dates')).toBe('20261211T044500/20261211T050000')
    expect(url.searchParams.get('ctz')).toBe('America/Sao_Paulo')
  })

  it('lembretes desligados não entram', () => {
    const nada = planoLembretes({
      hoje: '2026-12-11', fuso: 'America/Sao_Paulo', perfil: { horaTreino: '05:00' },
      config: { ...CONFIG_PADRAO, lembretes: { ...LEMBRETES_PADRAO, treinoLigado: false, aguaLigado: false } },
      diasTreino: [1, 2, 3, 4, 5],
    })
    expect(linksDoPlano(nada)).toEqual([])
  })
})
