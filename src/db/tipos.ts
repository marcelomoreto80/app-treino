/**
 * Modelo de dados do app.
 *
 * O dia é a unidade central: todo registro tem `data` (chave local 'aaaa-mm-dd')
 * e `em` (timestamp em ms). A linha do tempo do dia e o status colorido são
 * calculados a partir desses registros, nunca guardados à parte.
 */

export type DataChave = string // 'aaaa-mm-dd' no fuso do aparelho

export type TipoDia = 'musculacao' | 'esteira' | 'descanso'
export type NivelCardio = 'caminha30' | 'corre5' | 'corre20'
export type Limitacao = 'joelho' | 'coluna' | 'outra'
export type Origem = 'manual' | 'seed'

// ---------- Perfil e configurações ----------

export interface Perfil {
  id: 'eu'
  pesoInicialKg: number
  alturaCm: number
  cinturaInicialCm: number
  nivel: NivelCardio
  limitacoes: Limitacao[]
  limitacaoOutra?: string
  horaTreino: string // 'HH:mm'
  treinoEmJejum: boolean
  horaCafe: string // 'HH:mm'
  inicioPlano: DataChave
  /** Início do ciclo de 8 semanas atual (sem valor = início do plano). */
  inicioCiclo?: DataChave
  /** Número do ciclo atual (1 no primeiro). */
  ciclo?: number
  criadoEm: number
}

export interface Configuracoes {
  id: 'config'
  caloriasLigadas: boolean
  /** Pesos da pontuação do dia, somando 100. */
  pesosPontuacao: { treino: number; agua: number; alimentacao: number }
  /** Pontuação mínima (0–100) para cada cor. */
  limitesCor: { verde: number; amarelo: number }
  azulNoDescanso: boolean
  feriadosNacionais: boolean
  /** Carnaval e Corpus Christi (pontos facultativos). */
  feriadosFacultativos: boolean
  feriadosExtras: { data: DataChave; nome: string }[]
  descansoEntreSeriesSeg: number
  duracaoSessaoMin: number
  /** Copos e garrafas próprios para registrar água com um toque. */
  coposPersonalizados: { nome: string; ml: number }[]
  /** Proteína sugerida para a refeição pós-treino. */
  proteinaPosTreinoG: number
  /** "Alimentação ok" também exige nenhuma refeição marcada como fora do plano. */
  alimentacaoOkSemForaDoPlano: boolean
  /** Lembretes de treino e água (vão para a agenda do celular). */
  lembretes: {
    treinoLigado: boolean
    /** Hora do lembrete de treino; sem valor = 15 min antes do treino. */
    treinoHora?: string
    aguaLigado: boolean
    aguaACadaH: number
    aguaInicio: string
    aguaFim: string
  }
  /** Quando foi baixado o último backup completo (timestamp). */
  ultimoBackupEm?: number
}

export interface MetasTipoDia {
  tipo: TipoDia
  proteinaG: number
  aguaMl: number
  caloriasKcal?: number
}

// ---------- Plano de treino ----------

export interface Exercicio {
  id: string
  nome: string
  grupo: string
  medida: 'reps' | 'segundos'
  /** Ids de exercícios que podem substituir este (máquina ocupada, dor). */
  alternativas: string[]
  /** Limitações que este exercício pode incomodar. */
  incomoda: Limitacao[]
}

export interface ItemTreino {
  exercicioId: string
  series: number
  alvoMin: number // reps ou segundos
  alvoMax: number
  porLado?: boolean
  /** Os 4 primeiros: fazer mesmo quando falta tempo. */
  prioritario: boolean
  /** Descanso próprio entre séries (ex.: 60 s nos mais pesados). */
  descansoSeg?: number
}

export type IntensidadeEsteira = 'leve' | 'rapida' | 'trote'

export interface EtapaEsteira {
  nome: string
  segundos: number
  intensidade: IntensidadeEsteira
}

export interface TreinoModelo {
  id: string
  nome: string
  tipo: Exclude<TipoDia, 'descanso'>
  diaSemana: number // 0 = domingo … 6 = sábado
  aquecimentoMin: number
  desaceleracaoMin: number
  itens: ItemTreino[]
  etapas: EtapaEsteira[]
  observacao?: string
}

// ---------- Execução (usado a partir da fase 2) ----------

export interface Sessao {
  id?: number
  data: DataChave
  em: number // início
  fimEm?: number
  modeloId: string
  tipo: Exclude<TipoDia, 'descanso'>
  semanaCiclo: number
  status: 'andamento' | 'concluida' | 'abandonada'
  /** Exercícios do plano que foram pulados nesta sessão. */
  pulados?: string[]
  /** Trocas feitas nesta sessão: exercício do plano → alternativa usada. */
  trocas?: Record<string, string>
  /** Fim do descanso entre séries em andamento (timestamp). */
  descansoAte?: number
  /** Esteira: segundos acumulados e desde quando o timer está rodando. */
  esteira?: { acumuladoSeg: number; rodandoDesde?: number }
  /** Esteira: velocidade e inclinação por etapa. */
  ajustesEtapas?: { velocidadeKmh?: number; inclinacao?: number }[]
  distanciaKm?: number
  caloriasKcal?: number
}

export interface Serie {
  id?: number
  sessaoId: number
  exercicioId: string
  ordem: number
  cargaKg: number
  reps: number
  rir?: number
  em: number
}

export interface EtapaFeita {
  id?: number
  sessaoId: number
  ordem: number
  segundos: number
  velocidadeKmh?: number
  inclinacao?: number
}

// ---------- Alimentação e água (fase 3) ----------

export type TipoRefeicao = 'cafe' | 'almoco' | 'lanche' | 'jantar' | 'extra'

export interface Refeicao {
  id?: number
  data: DataChave
  em: number
  tipo: TipoRefeicao
  descricao: string
  proteinaG: number
  caloriasKcal?: number
  dentroDoPlano?: boolean
  posTreino?: boolean
  foto?: Blob
}

export interface AtalhoAlimento {
  id?: number
  nome: string
  proteinaG: number
  caloriasKcal?: number
  usos: number
}

export interface RegistroAgua {
  id?: number
  data: DataChave
  em: number
  ml: number
}

// ---------- Corpo (fase 5) ----------

export interface RegistroPeso {
  id?: number
  data: DataChave
  em: number
  kg: number
}

export interface RegistroMedidas {
  id?: number
  data: DataChave
  em: number
  cinturaCm?: number
  abdomenCm?: number
  quadrilCm?: number
  peitoCm?: number
  bracoCm?: number
  coxaCm?: number
}

export interface Bioimpedancia {
  id?: number
  data: DataChave
  em: number
  gorduraPct?: number
  massaMagraKg?: number
  massaMuscularKg?: number
  gorduraVisceral?: number
  aguaPct?: number
}

export interface FotoProgresso {
  id?: number
  data: DataChave
  em: number
  pose: 'frente' | 'lado' | 'costas'
  imagem: Blob
}

// ---------- Apoio ----------

export interface DiaJustificado {
  data: DataChave
  motivo: string
}

export interface ConquistaObtida {
  id: string
  em: number
  /** Já apareceu a comemoração no painel. */
  vista?: boolean
}
