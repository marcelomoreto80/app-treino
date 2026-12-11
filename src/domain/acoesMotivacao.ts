import type { BancoApp } from '../db/db'
import type { DataChave } from '../db/tipos'
import { inicioDaSemana } from './statusDia'

/** Guarda as conquistas que acabaram de ser feitas (as já guardadas ficam como estão). */
export async function guardarConquistas(banco: BancoApp, ids: string[], agora = Date.now()) {
  if (ids.length === 0) return
  await banco.transaction('rw', banco.conquistas, async () => {
    for (const id of ids) {
      if (!(await banco.conquistas.get(id))) await banco.conquistas.add({ id, em: agora, vista: false })
    }
  })
}

/** Marca a comemoração como vista. */
export async function marcarConquistasVistas(banco: BancoApp, ids: string[]) {
  await banco.conquistas.bulkUpdate(ids.map((id) => ({ key: id, changes: { vista: true } })))
}

/**
 * Começa um novo ciclo de 8 semanas na segunda-feira desta semana. O histórico fica.
 * Com `terceiraSerie`, os exercícios prioritários da musculação passam a ter 3 séries.
 */
export async function novoCiclo(banco: BancoApp, hoje: DataChave, opcoes: { terceiraSerie: boolean }) {
  await banco.transaction('rw', [banco.perfil, banco.modelos], async () => {
    const perfil = await banco.perfil.get('eu')
    if (!perfil) throw new Error('Perfil não encontrado.')
    await banco.perfil.update('eu', { inicioCiclo: inicioDaSemana(hoje), ciclo: (perfil.ciclo ?? 1) + 1 })
    if (opcoes.terceiraSerie) {
      const modelos = await banco.modelos.toArray()
      for (const m of modelos) {
        if (m.tipo !== 'musculacao') continue
        await banco.modelos.update(m.id, {
          itens: m.itens.map((it) => (it.prioritario ? { ...it, series: Math.max(it.series, 3) } : it)),
        })
      }
    }
  })
}
