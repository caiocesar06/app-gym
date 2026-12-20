import type { Day, Slot } from '../lib/db'
import { uid } from '../lib/repo'
import { gid } from './exercises'

export const REST_HEAVY = 120
export const REST_NORMAL = 90

function s(label: string, options: string[], sets = 3, reps = '8-12', heavy = false, note?: string): Slot {
  return { id: uid(), label, options: options.map(gid), heavy, rest: heavy ? REST_HEAVY : REST_NORMAL, sets, reps, ...(note ? { note } : {}) }
}
const H = (label: string, options: string[], sets = 3, reps = '6-10', note?: string) => s(label, options, sets, reps, true, note)

function day(name: string, slots: Slot[], rotation = true): Day {
  return { id: uid(), name, rotation, slots }
}

export type Template = { id: string; name: string; description: string; build: () => Day[] }

export const TEMPLATES: Template[] = [
  {
    id: 'ppl-upper-lower',
    name: 'PPL + Upper / Lower (5 dias + Extra)',
    description: 'Rotação Pull → Push → Legs → Upper → Lower (seg a sáb), com Extra leve de Braços & Ombros e Full Body A/B para semanas curtas.',
    build: () => [
      day('Pull', [
        H('Puxada vertical', ['Puxada frontal', 'Puxada frontal pegada neutra', 'Barra fixa assistida'], 3, '8-12', 'Cue: cotovelo para o bolso de trás.'),
        H('Remada', ['Remada articulada', 'Remada cavalinho', 'Remada unilateral com halter'], 3, '8-12'),
        s('Remada baixa', ['Remada baixa (polia)', 'Remada máquina', 'Remada apoiada no banco'], 3, '10-12', false, 'Pegada neutra; pause 1 s atrás.'),
        s('Posterior de ombro', ['Crucifixo invertido (peck deck)', 'Face pull', 'Crucifixo invertido com halteres'], 3, '12-15'),
        s('Bíceps', ['Rosca direta barra W', 'Rosca alternada', 'Rosca na polia'], 3, '8-12', false, 'Barra W ou halteres poupam o punho.'),
        s('Martelo / antebraço', ['Rosca martelo', 'Rosca martelo na polia (corda)'], 2, '10-12'),
      ]),
      day('Push', [
        H('Peito inclinado', ['Supino inclinado com halteres', 'Supino inclinado máquina', 'Supino reto com halteres'], 3, '6-10', 'Banco a 30°. Halteres poupam o punho.'),
        H('Peito reto', ['Supino máquina', 'Supino reto com halteres', 'Paralelas assistidas (graviton)'], 3, '8-12', 'No graviton, carga = contrapeso de ajuda (menor = mais difícil).'),
        s('Isolador de peito', ['Crossover polia alta', 'Crucifixo máquina (peck deck)', 'Crossover polia média'], 2, '12-15', false, 'Execução controlada; evite carga excessiva.'),
        s('Ombro lateral', ['Elevação lateral com halteres', 'Elevação lateral na polia', 'Elevação lateral máquina'], 3, '12-15'),
        s('Tríceps (cabeça longa)', ['Tríceps overhead na polia', 'Tríceps francês com halter'], 3, '10-12'),
        s('Tríceps (polia)', ['Tríceps na polia (corda)', 'Tríceps na polia (barra)'], 3, '10-15'),
      ]),
      day('Legs', [
        H('Agachamento', ['Agachamento hack', 'Leg press horizontal', 'Agachamento no Smith'], 3, '8-10', 'Desça em 2–3 s e solte o ar ao empurrar. Descanse sentado se sentir tontura.'),
        s('Extensora', ['Cadeira extensora', 'Leg press horizontal'], 3, '10-15', false, 'Segure 1 s em cima.'),
        s('Flexora', ['Cadeira flexora', 'Mesa flexora'], 3, '10-12', false, 'Sentado reduz desconforto de pressão ao levantar.'),
        H('Glúteo', ['Elevação pélvica máquina', 'Elevação pélvica no Smith', 'Elevação pélvica'], 3, '8-12', 'Segure 1 s no topo apertando o glúteo.'),
        s('Panturrilha', ['Panturrilha sentado', 'Panturrilha no leg press', 'Panturrilha em pé'], 3, '12-15', false, 'Pausa de 1 s embaixo, alongado.'),
        s('Abdômen', ['Abdominal máquina', 'Abdominal na polia', 'Abdominal no banco declinado'], 2, '10-15'),
      ]),
      day('Upper', [
        H('Desenvolvimento', ['Desenvolvimento com halteres', 'Desenvolvimento no Smith', 'Desenvolvimento máquina'], 3, '6-10', 'Pegada semineutra poupa ombro e punho.'),
        H('Puxada neutra', ['Puxada frontal pegada neutra', 'Barra fixa', 'Barra fixa assistida', 'Puxada unilateral'], 3, '6-12', 'Barra fixa: 5–10 reps; pulley/graviton: 8–12.'),
        H('Supino reto', ['Supino reto com halteres', 'Supino máquina', 'Supino inclinado com halteres'], 3, '8-12'),
        H('Remada', ['Remada unilateral com halter', 'Remada cavalinho', 'Remada articulada'], 3, '8-12', 'Puxe o cotovelo em direção ao quadril.'),
        s('Ombro lateral', ['Elevação lateral na polia', 'Elevação lateral com halteres'], 3, '12-15'),
        s('Bíceps', ['Rosca bayesiana na polia', 'Rosca inclinada', 'Rosca alternada', 'Rosca direta barra W'], 2, '10-12', false, 'Bi-set com o tríceps. Ombro encaixado (sem despencar para frente).'),
        s('Tríceps', ['Tríceps francês com halter', 'Tríceps overhead na polia', 'Tríceps na polia (corda)'], 2, '10-12', false, 'Bi-set com o bíceps.'),
      ]),
      day('Lower', [
        H('Posterior / quadril', ['Stiff com halteres', 'Stiff no Smith', 'Levantamento terra romeno'], 3, '8-10', 'Quadril para trás, coluna neutra. Descanse sentado se sentir tontura.'),
        H('Leg horizontal', ['Leg press horizontal', 'Hack invertido', 'Agachamento hack'], 3, '10-12', 'Pés altos e afastados: mais glúteo e posterior.'),
        s('Flexora', ['Cadeira flexora', 'Mesa flexora'], 3, '10-12'),
        s('Quadríceps', ['Cadeira extensora', 'Búlgaro', 'Afundo'], 2, '12-15'),
        s('Abdutora / Adutora', ['Cadeira abdutora', 'Cadeira adutora', 'Abdução na polia'], 2, '15-20'),
        s('Panturrilha', ['Panturrilha no leg press', 'Panturrilha em pé', 'Panturrilha sentado'], 3, '12-15', false, 'Joelhos quase estendidos (gastrocnêmio).'),
        s('Abdômen / Core', ['Abdominal na polia', 'Oblíquo no banco lombar', 'Prancha'], 2, '12-15'),
      ]),
      day('Extra — Braços & Ombros', [
        s('Tríceps (cabeça longa)', ['Tríceps overhead na polia', 'Tríceps francês com halter'], 3, '10-12', false, 'Bi-set com bíceps. Nas 2 primeiras semanas, pare em RIR 2.'),
        s('Bíceps (alongado)', ['Rosca bayesiana na polia', 'Rosca inclinada', 'Rosca na polia'], 3, '10-12', false, 'Bi-set com tríceps. Mantenha o ombro encaixado para trás.'),
        s('Ombro lateral', ['Elevação lateral na polia', 'Elevação lateral com halteres', 'Elevação lateral máquina'], 3, '12-15'),
        s('Posterior / manguito', ['Face pull', 'Crucifixo invertido (peck deck)'], 3, '12-15', false, 'Rotação externa no final (infraespinhal/manguito — protege o ombro D).'),
        s('Antebraço (rolo)', ['Rolo de antebraço', 'Rosca inversa barra W'], 2, '1', false, '1 ciclo sobe + desce por série.'),
        s('Punho', ['Rosca de punho', 'Rosca inversa barra W', 'Farmer walk'], 2, '15-20', false, 'Fortalece o punho.'),
      ], false),
      day('Full Body A', [
        H('Leg horizontal', ['Leg press horizontal', 'Agachamento hack'], 3, '8-12'),
        H('Supino', ['Supino reto com halteres', 'Supino máquina'], 3, '8-12'),
        H('Puxada', ['Puxada frontal', 'Puxada frontal pegada neutra', 'Barra fixa assistida'], 3, '8-12', 'Cue: cotovelo para o bolso de trás.'),
        s('Flexora', ['Mesa flexora', 'Cadeira flexora'], 3, '10-12'),
        s('Ombro lateral', ['Elevação lateral com halteres', 'Elevação lateral na polia'], 2, '12-15'),
        s('Bíceps', ['Rosca martelo', 'Rosca na polia'], 2, '10-12'),
      ], false),
      day('Full Body B', [
        H('Glúteo', ['Elevação pélvica máquina', 'Elevação pélvica no Smith'], 3, '8-12'),
        H('Peito inclinado', ['Supino inclinado com halteres', 'Supino inclinado máquina'], 3, '8-12'),
        H('Remada', ['Remada articulada', 'Remada cavalinho', 'Remada unilateral com halter'], 3, '8-12'),
        s('Extensora', ['Cadeira extensora', 'Leg press horizontal'], 3, '10-15'),
        s('Posterior de ombro', ['Face pull', 'Crucifixo invertido (peck deck)'], 2, '12-15'),
        s('Tríceps', ['Tríceps na polia (corda)', 'Tríceps overhead na polia'], 2, '10-12'),
      ], false),
    ],
  },
  {
    id: 'upper-lower',
    name: 'Upper / Lower (4 dias)',
    description: 'Rotação Upper A → Lower A → Upper B → Lower B, com Full Body para semanas curtas e um dia Extra.',
    build: () => [
      day('Upper A', [
        H('Supino', ['Supino reto com halteres', 'Supino máquina', 'Supino no Smith']),
        H('Remada', ['Remada curvada com barra', 'Remada cavalinho', 'Remada máquina']),
        s('Peito inclinado', ['Supino inclinado com halteres', 'Supino inclinado máquina']),
        s('Puxada', ['Puxada frontal', 'Puxada frontal pegada neutra', 'Barra fixa']),
        s('Elevação lateral', ['Elevação lateral com halteres', 'Elevação lateral na polia'], 3, '12-15'),
        s('Bíceps', ['Rosca direta com halteres', 'Rosca Scott']),
        s('Tríceps', ['Tríceps na polia (corda)', 'Tríceps na polia (barra)']),
      ]),
      day('Lower A', [
        H('Agachamento', ['Agachamento hack', 'Agachamento no Smith', 'Agachamento livre']),
        H('Stiff', ['Stiff', 'Levantamento terra romeno']),
        s('Extensora', ['Cadeira extensora'], 3, '10-15'),
        s('Flexora', ['Mesa flexora', 'Cadeira flexora'], 3, '10-15'),
        s('Panturrilha', ['Panturrilha em pé', 'Panturrilha sentado'], 4, '10-15'),
        s('Abdômen', ['Abdominal na polia', 'Elevação de pernas'], 3, '12-15'),
      ]),
      day('Upper B', [
        H('Desenvolvimento', ['Desenvolvimento com halteres', 'Desenvolvimento máquina']),
        H('Puxada', ['Barra fixa', 'Puxada frontal', 'Barra fixa assistida']),
        s('Supino', ['Supino máquina', 'Supino reto com halteres']),
        s('Remada', ['Remada baixa (polia)', 'Remada unilateral com halter']),
        s('Crucifixo', ['Crucifixo máquina (peck deck)', 'Crossover polia alta'], 3, '12-15'),
        s('Posterior de ombro', ['Crucifixo invertido (peck deck)', 'Face pull'], 3, '12-15'),
        s('Bíceps', ['Rosca martelo', 'Rosca alternada']),
        s('Tríceps', ['Tríceps overhead na polia', 'Tríceps francês']),
      ]),
      day('Lower B', [
        H('Terra / quadril', ['Levantamento terra romeno', 'Elevação pélvica']),
        H('Unilateral', ['Búlgaro', 'Afundo', 'Leg press horizontal']),
        s('Flexora', ['Cadeira flexora', 'Mesa flexora'], 3, '10-15'),
        s('Extensora', ['Cadeira extensora'], 3, '12-15'),
        s('Abdutora', ['Cadeira abdutora'], 3, '12-20'),
        s('Panturrilha', ['Panturrilha sentado', 'Panturrilha em pé'], 4, '10-15'),
      ]),
      day('Full Body A', [
        H('Supino', ['Supino reto com halteres', 'Supino máquina']),
        H('Agachamento', ['Agachamento hack', 'Agachamento no Smith']),
        s('Remada', ['Remada máquina', 'Remada baixa (polia)']),
        s('Flexora', ['Mesa flexora']),
        s('Elevação lateral', ['Elevação lateral com halteres'], 3, '12-15'),
      ], false),
      day('Full Body B', [
        H('Puxada', ['Puxada frontal', 'Barra fixa']),
        H('Stiff', ['Stiff', 'Levantamento terra romeno']),
        s('Desenvolvimento', ['Desenvolvimento máquina', 'Desenvolvimento com halteres']),
        s('Extensora', ['Cadeira extensora']),
        s('Bíceps + tríceps', ['Rosca martelo', 'Tríceps na polia (corda)']),
      ], false),
      day('Extra', [
        s('Ombro', ['Elevação lateral na polia', 'Elevação lateral com halteres'], 4, '12-15'),
        s('Antebraço', ['Rosca de punho', 'Rosca inversa'], 3, '12-15'),
        s('Abdômen', ['Abdominal na polia', 'Prancha', 'Roda abdominal'], 3, '10-15'),
      ], false),
    ],
  },
  {
    id: 'full-body',
    name: 'Full Body A / B',
    description: 'Dois treinos de corpo inteiro alternados, 2 a 3 vezes por semana.',
    build: () => [
      day('Full Body A', [
        H('Agachamento', ['Agachamento goblet', 'Agachamento hack', 'Leg press horizontal']),
        H('Supino', ['Supino reto com halteres', 'Supino máquina']),
        s('Remada', ['Remada baixa (polia)', 'Remada máquina']),
        s('Flexora', ['Mesa flexora', 'Cadeira flexora']),
        s('Elevação lateral', ['Elevação lateral com halteres'], 3, '12-15'),
        s('Abdômen', ['Prancha', 'Abdominal supra'], 3, '30-45s'),
      ]),
      day('Full Body B', [
        H('Quadril', ['Elevação pélvica', 'Levantamento terra romeno']),
        H('Puxada', ['Puxada frontal', 'Barra fixa assistida']),
        s('Desenvolvimento', ['Desenvolvimento com halteres', 'Desenvolvimento máquina']),
        s('Extensora', ['Cadeira extensora']),
        s('Bíceps', ['Rosca alternada', 'Rosca martelo']),
        s('Tríceps', ['Tríceps na polia (corda)']),
      ]),
    ],
  },
  {
    id: 'iniciante',
    name: 'Iniciante — máquinas',
    description: 'Treino A / B só com máquinas e polias: seguro e fácil de aprender. Bom para começar.',
    build: () => [
      day('Treino A', [
        s('Pernas', ['Leg press horizontal', 'Cadeira extensora'], 3, '12-15'),
        s('Peito', ['Supino máquina', 'Crucifixo máquina (peck deck)'], 3, '12-15'),
        s('Costas', ['Puxada frontal', 'Remada máquina'], 3, '12-15'),
        s('Glúteo', ['Elevação pélvica máquina', 'Cadeira abdutora'], 3, '12-15'),
        s('Abdômen', ['Abdominal máquina', 'Prancha'], 3, '12-15'),
      ]),
      day('Treino B', [
        s('Posterior', ['Cadeira flexora', 'Mesa flexora'], 3, '12-15'),
        s('Costas', ['Remada baixa (polia)', 'Remada máquina'], 3, '12-15'),
        s('Ombro', ['Desenvolvimento máquina', 'Elevação lateral máquina'], 3, '12-15'),
        s('Adutores', ['Cadeira adutora', 'Cadeira abdutora'], 3, '12-15'),
        s('Braços', ['Rosca na polia', 'Tríceps na polia (corda)'], 3, '12-15'),
        s('Panturrilha', ['Panturrilha sentado'], 3, '15-20'),
      ]),
    ],
  },
]

export function blankDay(name = 'Novo dia'): Day {
  return day(name, [])
}

export function blankSlot(): Slot {
  return { id: uid(), label: '', options: [], heavy: false, rest: REST_NORMAL, sets: 3, reps: '8-12' }
}
