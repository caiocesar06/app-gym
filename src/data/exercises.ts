import type { Exercise } from '../lib/db'

export const MUSCLES = [
  'Peito', 'Costas', 'Ombros', 'Bíceps', 'Tríceps', 'Antebraço',
  'Quadríceps', 'Posterior', 'Glúteos', 'Adutores/Abdutores', 'Panturrilha', 'Abdômen', 'Outros',
] as const

const CATALOG: Record<(typeof MUSCLES)[number], string[]> = {
  Peito: [
    'Supino reto com halteres', 'Supino inclinado com halteres', 'Supino reto com barra', 'Supino inclinado com barra',
    'Supino máquina', 'Supino inclinado máquina', 'Supino no Smith', 'Supino inclinado no Smith',
    'Crucifixo com halteres', 'Crucifixo máquina (peck deck)', 'Crossover polia alta', 'Crossover polia média',
    'Crossover polia baixa', 'Flexão de braço', 'Paralelas (peito)', 'Paralelas assistidas (graviton)',
  ],
  Costas: [
    'Puxada frontal', 'Puxada frontal pegada neutra', 'Puxada frontal supinada', 'Puxada unilateral', 'Barra fixa', 'Barra fixa assistida',
    'Remada curvada com barra', 'Remada unilateral com halter', 'Remada baixa (polia)', 'Remada máquina', 'Remada articulada',
    'Remada cavalinho', 'Remada apoiada no banco', 'Pulldown braços estendidos', 'Levantamento terra',
  ],
  Ombros: [
    'Desenvolvimento com halteres', 'Desenvolvimento máquina', 'Desenvolvimento no Smith',
    'Elevação lateral com halteres', 'Elevação lateral na polia', 'Elevação lateral máquina',
    'Elevação frontal', 'Crucifixo invertido (peck deck)', 'Crucifixo invertido com halteres',
    'Face pull', 'Encolhimento com halteres',
  ],
  Bíceps: [
    'Rosca direta com barra', 'Rosca direta barra W', 'Rosca direta com halteres', 'Rosca alternada', 'Rosca martelo',
    'Rosca martelo na polia (corda)', 'Rosca Scott', 'Rosca na polia', 'Rosca bayesiana na polia', 'Rosca inclinada', 'Rosca concentrada',
  ],
  Tríceps: [
    'Tríceps na polia (barra)', 'Tríceps na polia (corda)', 'Tríceps unilateral na polia', 'Tríceps francês', 'Tríceps francês com halter',
    'Tríceps testa', 'Tríceps overhead na polia', 'Tríceps coice', 'Paralelas (tríceps)', 'Supino fechado',
  ],
  Antebraço: ['Rosca de punho', 'Rosca de punho inversa', 'Rosca inversa', 'Rosca inversa barra W', 'Rolo de antebraço', 'Farmer walk'],
  Quadríceps: [
    'Agachamento livre', 'Agachamento no Smith', 'Agachamento hack', 'Hack invertido', 'Agachamento goblet',
    'Leg press 45°', 'Leg press horizontal', 'Cadeira extensora', 'Afundo', 'Búlgaro',
    'Subida no banco (step-up)', 'Agachamento sumô',
  ],
  Posterior: [
    'Mesa flexora', 'Cadeira flexora', 'Flexora em pé', 'Stiff', 'Stiff com halteres', 'Stiff no Smith',
    'Levantamento terra romeno', 'Hiperextensão no banco lombar', 'Good morning',
  ],
  Glúteos: [
    'Elevação pélvica', 'Elevação pélvica máquina', 'Elevação pélvica no Smith', 'Glúteo na polia (coice)', 'Glúteo máquina (coice)', 'Ponte de glúteo',
  ],
  'Adutores/Abdutores': ['Cadeira abdutora', 'Cadeira adutora', 'Abdução na polia', 'Adução na polia'],
  Panturrilha: ['Panturrilha em pé', 'Panturrilha sentado', 'Panturrilha no leg press'],
  Abdômen: [
    'Abdominal supra', 'Abdominal na polia', 'Abdominal máquina', 'Abdominal no banco declinado', 'Oblíquo no banco lombar',
    'Prancha', 'Prancha lateral', 'Elevação de pernas', 'Elevação de pernas na barra', 'Abdominal infra', 'Roda abdominal', 'Pallof press',
  ],
  Outros: [],
}

function slug(s: string) {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

export const GLOBAL_EXERCISES: Exercise[] = Object.entries(CATALOG).flatMap(([muscle, names]) =>
  names.map((name) => ({
    id: `g-${slug(name)}`,
    owner_id: '',
    name,
    muscle,
    updated_at: '2026-01-01T00:00:00Z',
    deleted: false,
  })),
)

/** id do catálogo a partir do nome (usado nos modelos de ficha). */
export function gid(name: string) {
  const id = `g-${slug(name)}`
  if (!GLOBAL_EXERCISES.some((e) => e.id === id)) throw new Error(`Exercício não está no catálogo: ${name}`)
  return id
}

const ASSISTED_IDS = new Set([
  'g-barra-fixa-assistida',
  'g-paralelas-assistidas-graviton',
  'c-paralela-graviton',
])

/** Exercícios com contrapeso de ajuda (graviton): número menor = mais difícil. */
export function isAssistedExercise(exerciseId: string): boolean {
  return ASSISTED_IDS.has(exerciseId)
}

export const CARDIO_KINDS = ['Bicicleta', 'Esteira', 'Escada', 'Elíptico', 'Caminhada', 'Remo', 'Outro']
