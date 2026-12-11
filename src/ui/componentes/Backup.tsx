import { useState } from 'react'
import { db } from '../../db/db'
import { gerarBackup, lerBackup, nomeArquivoBackup, restaurarBackup, type BackupLido } from '../../domain/backup'
import { csvMedidas, csvPeso, csvTreinos } from '../../domain/csv'
import { chaveData, formatarDataBR } from '../../domain/datas'
import type { DadosBase } from '../dados'
import { Botao, Cartao, Titulo } from './base'

/** Baixa um arquivo gerado no aparelho. */
function baixarArquivo(conteudo: string, nome: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }))
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function Backup({ dados }: { dados: DadosBase }) {
  const [msg, setMsg] = useState<{ ok: boolean; texto: string }>()
  const [lido, setLido] = useState<BackupLido>()
  const [ocupado, setOcupado] = useState(false)
  const ultimo = dados.config.ultimoBackupEm

  async function montar() {
    const texto = await gerarBackup(db)
    return { texto, nome: nomeArquivoBackup() }
  }

  async function baixar() {
    setOcupado(true)
    setMsg(undefined)
    try {
      const { texto, nome } = await montar()
      baixarArquivo(texto, nome, 'application/json')
      await db.config.update('config', { ultimoBackupEm: Date.now() })
      setMsg({ ok: true, texto: `Backup salvo como ${nome}, na pasta Downloads. Guarde uma cópia fora do celular, como no Google Drive.` })
    } finally {
      setOcupado(false)
    }
  }

  async function compartilhar() {
    setOcupado(true)
    setMsg(undefined)
    try {
      const { texto, nome } = await montar()
      const arquivo = new File([texto], nome, { type: 'application/json' })
      await navigator.share({ files: [arquivo], title: 'Backup do treino' })
      await db.config.update('config', { ultimoBackupEm: Date.now() })
      setMsg({ ok: true, texto: 'Backup enviado.' })
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setMsg({ ok: false, texto: 'Não deu para enviar. Use "Baixar backup".' })
    } finally {
      setOcupado(false)
    }
  }

  async function escolher(arquivo: File | undefined) {
    setLido(undefined)
    setMsg(undefined)
    if (!arquivo) return
    try {
      setLido(lerBackup(await arquivo.text()))
    } catch (e) {
      setMsg({ ok: false, texto: (e as Error).message })
    }
  }

  async function restaurar() {
    if (!lido) return
    setOcupado(true)
    try {
      await restaurarBackup(db, lido)
      setLido(undefined)
      setMsg({ ok: true, texto: 'Backup restaurado. Seus dados já estão no app.' })
    } catch {
      setMsg({ ok: false, texto: 'Não deu para restaurar. Nada foi alterado.' })
    } finally {
      setOcupado(false)
    }
  }

  async function exportarCsv(tipo: 'treinos' | 'peso' | 'medidas') {
    const hoje = chaveData(new Date())
    if (tipo === 'treinos') {
      const [sessoes, series] = await Promise.all([db.sessoes.toArray(), db.series.toArray()])
      const csv = csvTreinos(sessoes, series, new Map(dados.modelos.map((m) => [m.id, m])), dados.exercicios)
      baixarArquivo(csv, `treinos-${hoje}.csv`, 'text/csv;charset=utf-8')
    } else if (tipo === 'peso') {
      baixarArquivo(csvPeso(await db.pesos.toArray()), `peso-${hoje}.csv`, 'text/csv;charset=utf-8')
    } else {
      baixarArquivo(csvMedidas(await db.medidas.toArray()), `medidas-${hoje}.csv`, 'text/csv;charset=utf-8')
    }
  }

  const podeCompartilhar = typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function'

  return (
    <Cartao>
      <Titulo>Backup e exportação</Titulo>
      <p className="mb-3 text-sm text-zinc-400">
        {ultimo
          ? `Último backup em ${formatarDataBR(chaveData(new Date(ultimo)))}.`
          : 'Você ainda não fez backup. Os dados ficam só neste celular: se limpar o navegador ou trocar de aparelho, eles se perdem.'}
      </p>
      <Botao desativado={ocupado} onClick={() => void baixar()}>
        Baixar backup completo
      </Botao>
      {podeCompartilhar && (
        <Botao variante="secundario" className="mt-2" desativado={ocupado} onClick={() => void compartilhar()}>
          Enviar backup para o Drive ou outro app
        </Botao>
      )}
      <p className="mt-2 text-sm text-zinc-400">O backup leva tudo: treinos, comida, água, corpo, fotos, plano e configurações.</p>

      <label className="mt-4 block">
        <span className="mb-1 block font-semibold">Restaurar de um backup</span>
        <input
          type="file"
          accept="application/json,.json"
          aria-label="Arquivo de backup"
          onChange={(e) => void escolher(e.target.files?.[0])}
          className="block w-full text-sm text-zinc-300 file:mr-3 file:min-h-12 file:rounded-2xl file:border-0 file:bg-zinc-800 file:px-4 file:font-semibold file:text-zinc-100"
        />
      </label>
      {lido && (
        <div className="mt-3 rounded-2xl bg-red-500/10 p-4 ring-1 ring-red-500/30">
          <p className="font-bold">Backup de {formatarDataBR(chaveData(lido.criadoEm))}</p>
          <ul className="my-2 text-sm text-zinc-300">
            {lido.contagem.map((c) => (
              <li key={c.nome}>
                {c.qtd} {c.nome}
              </li>
            ))}
          </ul>
          <p className="text-sm text-red-200">Isto troca todos os dados deste celular pelos do backup. Não dá para desfazer.</p>
          <button
            type="button"
            disabled={ocupado}
            onClick={() => void restaurar()}
            className="mt-3 min-h-14 w-full rounded-2xl bg-red-500 text-lg font-bold text-zinc-950 disabled:opacity-40"
          >
            Restaurar agora
          </button>
        </div>
      )}
      {msg && <p className={`mt-3 ${msg.ok ? 'text-energia' : 'text-red-300'}`}>{msg.texto}</p>}

      <p className="mb-2 mt-5 font-semibold">Planilhas (CSV)</p>
      <div className="grid grid-cols-3 gap-2">
        <Botao variante="secundario" className="px-2 text-base" onClick={() => void exportarCsv('treinos')}>
          Treinos
        </Botao>
        <Botao variante="secundario" className="px-2 text-base" onClick={() => void exportarCsv('peso')}>
          Peso
        </Botao>
        <Botao variante="secundario" className="px-2 text-base" onClick={() => void exportarCsv('medidas')}>
          Medidas
        </Botao>
      </div>
      <p className="mt-2 text-sm text-zinc-400">Abrem no Excel e no Google Planilhas.</p>
    </Cartao>
  )
}
