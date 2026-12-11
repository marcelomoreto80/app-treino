import type { EtapaEsteira, Exercicio, ItemTreino, TreinoModelo } from '../db/tipos'

/** Exercícios do plano inicial e suas alternativas (tudo editável depois). */
export const EXERCICIOS_SEED: Exercicio[] = [
  // Pernas
  { id: 'leg-press', nome: 'Leg press', grupo: 'Pernas', medida: 'reps', alternativas: ['agachamento-goblet', 'agachamento-smith'], incomoda: ['joelho'] },
  { id: 'agachamento-goblet', nome: 'Agachamento goblet', grupo: 'Pernas', medida: 'reps', alternativas: ['agachamento-smith', 'leg-press'], incomoda: ['joelho'] },
  { id: 'agachamento-smith', nome: 'Agachamento no smith', grupo: 'Pernas', medida: 'reps', alternativas: ['agachamento-goblet', 'leg-press'], incomoda: ['joelho', 'coluna'] },
  { id: 'cadeira-flexora', nome: 'Cadeira flexora', grupo: 'Pernas', medida: 'reps', alternativas: ['mesa-flexora', 'ponte-gluteo'], incomoda: [] },
  { id: 'mesa-flexora', nome: 'Mesa flexora', grupo: 'Pernas', medida: 'reps', alternativas: ['cadeira-flexora'], incomoda: ['coluna'] },
  { id: 'cadeira-extensora', nome: 'Cadeira extensora', grupo: 'Pernas', medida: 'reps', alternativas: ['leg-press'], incomoda: ['joelho'] },
  { id: 'afundo', nome: 'Afundo/passada', grupo: 'Pernas', medida: 'reps', alternativas: ['step-up', 'leg-press'], incomoda: ['joelho'] },
  { id: 'step-up', nome: 'Subida no banco baixo', grupo: 'Pernas', medida: 'reps', alternativas: ['afundo'], incomoda: [] },
  { id: 'stiff-halteres', nome: 'Stiff com halteres leves', grupo: 'Posterior', medida: 'reps', alternativas: ['ponte-gluteo', 'cadeira-flexora'], incomoda: ['coluna'] },
  { id: 'ponte-gluteo', nome: 'Ponte de glúteo', grupo: 'Posterior', medida: 'reps', alternativas: ['cadeira-flexora'], incomoda: [] },
  // Peito
  { id: 'supino-maquina', nome: 'Supino máquina', grupo: 'Peito', medida: 'reps', alternativas: ['supino-halteres', 'flexao-inclinada'], incomoda: [] },
  { id: 'supino-halteres', nome: 'Supino com halteres', grupo: 'Peito', medida: 'reps', alternativas: ['supino-maquina', 'flexao-inclinada'], incomoda: [] },
  { id: 'flexao-inclinada', nome: 'Flexão inclinada (mãos no banco)', grupo: 'Peito', medida: 'reps', alternativas: ['supino-maquina'], incomoda: [] },
  // Costas
  { id: 'puxada-frontal', nome: 'Puxada frontal', grupo: 'Costas', medida: 'reps', alternativas: ['puxada-triangulo', 'remada-baixa'], incomoda: [] },
  { id: 'puxada-triangulo', nome: 'Puxada com triângulo', grupo: 'Costas', medida: 'reps', alternativas: ['puxada-frontal'], incomoda: [] },
  { id: 'remada-baixa', nome: 'Remada baixa', grupo: 'Costas', medida: 'reps', alternativas: ['remada-articulada', 'remada-unilateral'], incomoda: [] },
  { id: 'remada-articulada', nome: 'Remada articulada', grupo: 'Costas', medida: 'reps', alternativas: ['remada-baixa', 'remada-unilateral'], incomoda: [] },
  { id: 'remada-unilateral', nome: 'Remada unilateral com apoio no banco', grupo: 'Costas', medida: 'reps', alternativas: ['remada-baixa'], incomoda: [] },
  // Ombros e braços
  { id: 'elevacao-lateral', nome: 'Elevação lateral', grupo: 'Ombros', medida: 'reps', alternativas: ['elevacao-lateral-polia'], incomoda: [] },
  { id: 'elevacao-lateral-polia', nome: 'Elevação lateral na polia', grupo: 'Ombros', medida: 'reps', alternativas: ['elevacao-lateral'], incomoda: [] },
  { id: 'desenvolvimento-halteres', nome: 'Desenvolvimento com halteres', grupo: 'Ombros', medida: 'reps', alternativas: ['desenvolvimento-maquina'], incomoda: ['coluna'] },
  { id: 'desenvolvimento-maquina', nome: 'Desenvolvimento máquina', grupo: 'Ombros', medida: 'reps', alternativas: ['desenvolvimento-halteres'], incomoda: [] },
  { id: 'rosca-direta', nome: 'Rosca direta', grupo: 'Bíceps', medida: 'reps', alternativas: ['rosca-halteres'], incomoda: [] },
  { id: 'rosca-halteres', nome: 'Rosca alternada com halteres', grupo: 'Bíceps', medida: 'reps', alternativas: ['rosca-direta'], incomoda: [] },
  { id: 'triceps-polia', nome: 'Tríceps na polia', grupo: 'Tríceps', medida: 'reps', alternativas: ['triceps-banco'], incomoda: [] },
  { id: 'triceps-banco', nome: 'Tríceps no banco', grupo: 'Tríceps', medida: 'reps', alternativas: ['triceps-polia'], incomoda: [] },
  // Core
  { id: 'prancha', nome: 'Prancha', grupo: 'Core', medida: 'segundos', alternativas: ['prancha-joelhos'], incomoda: [] },
  { id: 'prancha-joelhos', nome: 'Prancha com joelhos apoiados', grupo: 'Core', medida: 'segundos', alternativas: ['prancha'], incomoda: [] },
  { id: 'abdominal-infra', nome: 'Abdominal infra', grupo: 'Core', medida: 'reps', alternativas: ['dead-bug'], incomoda: ['coluna'] },
  { id: 'abdominal-crunch', nome: 'Abdominal crunch', grupo: 'Core', medida: 'reps', alternativas: ['dead-bug'], incomoda: ['coluna'] },
  { id: 'dead-bug', nome: 'Dead bug', grupo: 'Core', medida: 'reps', alternativas: ['prancha'], incomoda: [] },
]

const item = (
  exercicioId: string,
  alvoMin: number,
  alvoMax: number,
  posicao: number,
  extra: Partial<ItemTreino> = {},
): ItemTreino => ({ exercicioId, series: 2, alvoMin, alvoMax, prioritario: posicao <= 4, ...extra })

const min = (m: number) => m * 60

const continuo: EtapaEsteira[] = [
  { nome: 'Caminhada leve', segundos: min(5), intensidade: 'leve' },
  { nome: 'Caminhada rápida', segundos: min(20), intensidade: 'rapida' },
  { nome: 'Caminhada leve', segundos: min(5), intensidade: 'leve' },
]

const intervalado: EtapaEsteira[] = [
  { nome: 'Caminhada leve', segundos: min(5), intensidade: 'leve' },
  ...Array.from({ length: 6 }, (): EtapaEsteira[] => [
    { nome: 'Trote', segundos: min(1), intensidade: 'trote' },
    { nome: 'Caminhada', segundos: min(2), intensidade: 'rapida' },
  ]).flat(),
  { nome: 'Caminhada leve', segundos: min(7), intensidade: 'leve' },
]

export const MODELOS_SEED: TreinoModelo[] = [
  {
    id: 'full-a',
    nome: 'Full Body A',
    tipo: 'musculacao',
    diaSemana: 1,
    aquecimentoMin: 4,
    desaceleracaoMin: 3,
    observacao: 'Peito, costas e pernas',
    etapas: [],
    itens: [
      item('leg-press', 10, 12, 1, { descansoSeg: 60 }),
      item('supino-maquina', 10, 12, 2),
      item('puxada-frontal', 10, 12, 3),
      item('cadeira-flexora', 12, 12, 4),
      item('elevacao-lateral', 12, 12, 5),
      item('prancha', 30, 30, 6),
    ],
  },
  {
    id: 'esteira-continuo',
    nome: 'Esteira: aeróbico contínuo',
    tipo: 'esteira',
    diaSemana: 2,
    aquecimentoMin: 0,
    desaceleracaoMin: 0,
    observacao: 'Ritmo em que dá para conversar, com a respiração acelerada',
    itens: [],
    etapas: continuo,
  },
  {
    id: 'full-b',
    nome: 'Full Body B',
    tipo: 'musculacao',
    diaSemana: 3,
    aquecimentoMin: 4,
    desaceleracaoMin: 3,
    observacao: 'Costas, pernas e ombros',
    etapas: [],
    itens: [
      item('agachamento-goblet', 10, 12, 1, { descansoSeg: 60 }),
      item('remada-baixa', 10, 12, 2),
      item('desenvolvimento-halteres', 10, 12, 3),
      item('afundo', 10, 10, 4, { porLado: true }),
      item('rosca-direta', 12, 12, 5),
      item('abdominal-infra', 12, 15, 6),
    ],
  },
  {
    id: 'esteira-intervalado',
    nome: 'Esteira: intervalado leve',
    tipo: 'esteira',
    diaSemana: 4,
    aquecimentoMin: 0,
    desaceleracaoMin: 0,
    observacao: 'Nas primeiras semanas, o trote pode virar caminhada rápida',
    itens: [],
    etapas: intervalado,
  },
  {
    id: 'full-c',
    nome: 'Full Body C',
    tipo: 'musculacao',
    diaSemana: 5,
    aquecimentoMin: 4,
    desaceleracaoMin: 3,
    observacao: 'Ênfase em pernas e complementos',
    etapas: [],
    itens: [
      item('cadeira-extensora', 12, 12, 1),
      item('stiff-halteres', 10, 12, 2, { descansoSeg: 60 }),
      item('supino-halteres', 10, 12, 3),
      item('remada-articulada', 10, 12, 4),
      item('triceps-polia', 12, 12, 5),
      item('abdominal-crunch', 12, 15, 6),
    ],
  },
]

export function duracaoEtapasMin(etapas: EtapaEsteira[]): number {
  return etapas.reduce((s, e) => s + e.segundos, 0) / 60
}
