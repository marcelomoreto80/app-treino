import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import type { DataChave, Refeicao, RegistroAgua, Sessao } from '../db/tipos'

export interface RegistrosDoDia {
  agua: RegistroAgua[]
  refeicoes: Refeicao[]
  sessoes: Sessao[]
}

export function useRegistrosDoDia(data: DataChave): RegistrosDoDia | undefined {
  return useLiveQuery(async () => {
    const [agua, refeicoes, sessoes] = await Promise.all([
      db.agua.where('data').equals(data).sortBy('em'),
      db.refeicoes.where('data').equals(data).sortBy('em'),
      db.sessoes.where('data').equals(data).toArray(),
    ])
    return { agua, refeicoes, sessoes }
  }, [data])
}

/** Reduz a foto para no máximo 1280 px e JPEG, para não ocupar o celular. */
export async function comprimirFoto(arquivo: File, maximo = 1280): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(arquivo)
    const escala = Math.min(1, maximo / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * escala)
    canvas.height = Math.round(bitmap.height * escala)
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return await new Promise((ok, erro) => canvas.toBlob((b) => (b ? ok(b) : erro(new Error('foto'))), 'image/jpeg', 0.8))
  } catch {
    return arquivo
  }
}
