import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { db } from '../db/db'
import type { TreinoModelo } from '../db/tipos'
import { iniciarSessao, sessaoEmAndamento } from '../domain/acoesSessao'
import type { DadosBase } from './dados'
import { prepararSom } from './hooks'

export function useIniciarTreino(dados: DadosBase) {
  const navegar = useNavigate()
  return async (modelo: TreinoModelo) => {
    prepararSom()
    const id = await iniciarSessao(db, modelo, dados.perfil)
    navegar(`/sessao/${id}`)
  }
}

export function useTreinoAberto() {
  return useLiveQuery(() => sessaoEmAndamento(db))
}
