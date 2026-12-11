import type { BancoApp } from '../db/db'
import type { Limitacao, MetasTipoDia, NivelCardio, Perfil } from '../db/tipos'
import { garantirAtalhos } from './acoesRegistro'
import { chaveData } from './datas'
import { CONFIG_PADRAO, metasSugeridas, validarMetas } from './metas'
import { EXERCICIOS_SEED, MODELOS_SEED } from './seed'

export interface DadosOnboarding {
  pesoKg: number
  alturaCm: number
  cinturaCm: number
  nivel: NivelCardio
  limitacoes: Limitacao[]
  limitacaoOutra?: string
  horaTreino: string
  treinoEmJejum: boolean
  horaCafe: string
  metas?: MetasTipoDia[]
}

export function validarOnboarding(d: DadosOnboarding): string | undefined {
  if (!(d.pesoKg >= 35 && d.pesoKg <= 250)) return 'Confira o peso (entre 35 e 250 kg).'
  if (!(d.alturaCm >= 120 && d.alturaCm <= 230)) return 'Confira a altura (entre 120 e 230 cm).'
  if (!(d.cinturaCm >= 50 && d.cinturaCm <= 200)) return 'Confira a cintura (entre 50 e 200 cm).'
  if (!/^\d{2}:\d{2}$/.test(d.horaTreino) || !/^\d{2}:\d{2}$/.test(d.horaCafe))
    return 'Confira os horários.'
  for (const m of d.metas ?? []) {
    const erro = validarMetas(m)
    if (erro) return erro
  }
  return undefined
}

/**
 * Salva o primeiro acesso: perfil, configurações, metas por tipo de dia,
 * o plano inicial de treinos e o primeiro peso e cintura.
 * Pode ser chamado de novo sem duplicar o plano nem os registros iniciais.
 */
export async function salvarOnboarding(
  banco: BancoApp,
  dados: DadosOnboarding,
  agora: Date = new Date(),
): Promise<void> {
  const erro = validarOnboarding(dados)
  if (erro) throw new Error(erro)

  const hoje = chaveData(agora)
  const em = agora.getTime()
  const perfil: Perfil = {
    id: 'eu',
    pesoInicialKg: dados.pesoKg,
    alturaCm: dados.alturaCm,
    cinturaInicialCm: dados.cinturaCm,
    nivel: dados.nivel,
    limitacoes: dados.limitacoes,
    limitacaoOutra: dados.limitacoes.includes('outra') ? dados.limitacaoOutra?.trim() : undefined,
    horaTreino: dados.horaTreino,
    treinoEmJejum: dados.treinoEmJejum,
    horaCafe: dados.horaCafe,
    inicioPlano: hoje,
    criadoEm: em,
  }

  await banco.transaction(
    'rw',
    [banco.perfil, banco.config, banco.metas, banco.exercicios, banco.modelos, banco.pesos, banco.medidas, banco.atalhos],
    async () => {
      const anterior = await banco.perfil.get('eu')
      await banco.perfil.put(anterior ? { ...perfil, inicioPlano: anterior.inicioPlano, criadoEm: anterior.criadoEm } : perfil)

      if (!(await banco.config.get('config'))) await banco.config.put(CONFIG_PADRAO)
      await banco.metas.bulkPut(dados.metas ?? metasSugeridas(dados.pesoKg))

      // O plano inicial só entra uma vez, para não apagar o que você editar depois.
      if ((await banco.modelos.count()) === 0) {
        await banco.exercicios.bulkPut(EXERCICIOS_SEED)
        await banco.modelos.bulkPut(MODELOS_SEED)
      }
      await garantirAtalhos(banco)

      if ((await banco.pesos.where('data').equals(hoje).count()) === 0)
        await banco.pesos.add({ data: hoje, em, kg: dados.pesoKg })
      if ((await banco.medidas.where('data').equals(hoje).count()) === 0)
        await banco.medidas.add({ data: hoje, em, cinturaCm: dados.cinturaCm })
    },
  )
}
