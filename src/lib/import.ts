import { gid } from '../data/exercises'
import { REST_HEAVY, REST_NORMAL } from '../data/templates'
import { db, type Cardio, type Entry, type Exercise, type Plan, type Session, type SetRow } from './db'
import { save, uid } from './repo'

export type ImportResult = {
  source: 'app-backup' | 'claude-artifact'
  importedSessions: number
  skippedSessions: number
  importedPlans: number
  importedExercises: number
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** FNV-1a 32-bit com salt simples para gerar UUID v4 determinístico. */
function hash32(str: string, seed: number): string {
  let h = seed >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

export function deterministicUuid(input: string): string {
  const a = hash32(`a:${input}`, 0x811c9dc5)
  const b = hash32(`b:${input}`, 0x9e3779b9)
  const c = hash32(`c:${input}`, 0x85ebca6b)
  const d = hash32(`d:${input}`, 0xc2b2ae35)
  const part3 = `4${b.slice(5, 8)}`
  const variant = ((parseInt(c[0], 16) & 0x3) | 0x8).toString(16)
  const part4 = `${variant}${c.slice(1, 4)}`
  return `${a}-${b.slice(0, 4)}-${part3}-${part4}-${c.slice(4, 8)}${d}`
}

const ARTIFACT_EXERCISES: Record<string, string> = {
  'supino-incl-halter': 'Supino inclinado com halteres',
  'supino-maquina': 'Supino máquina',
  'supino-halter': 'Supino reto com halteres',
  'remada-articulada': 'Remada articulada',
  'remada-cavalinho': 'Remada cavalinho',
  'remada-serrote': 'Remada unilateral com halter',
  paralelas: 'Paralelas assistidas (graviton)',
  voador: 'Crucifixo máquina (peck deck)',
  crossover: 'Crossover polia alta',
  'puxada-frente': 'Puxada frontal',
  'pulley-unilateral': 'Puxada unilateral',
  'barra-graviton': 'Barra fixa assistida',
  'puxada-neutra': 'Puxada frontal pegada neutra',
  'barra-fixa': 'Barra fixa',
  'elev-lateral': 'Elevação lateral com halteres',
  'elev-lateral-polia': 'Elevação lateral na polia',
  'rosca-w': 'Rosca direta barra W',
  'rosca-alternada': 'Rosca alternada',
  'rosca-martelo': 'Rosca martelo',
  'martelo-corda': 'Rosca martelo na polia (corda)',
  'triceps-corda': 'Tríceps na polia (corda)',
  'triceps-barra': 'Tríceps na polia (barra)',
  'triceps-overhead': 'Tríceps overhead na polia',
  'frances-halter': 'Tríceps francês com halter',
  'rolo-antebraco': 'Rolo de antebraço',
  'rosca-inversa': 'Rosca inversa barra W',
  'rosca-punho': 'Rosca de punho',
  'desenv-halter': 'Desenvolvimento com halteres',
  'desenv-smith': 'Desenvolvimento no Smith',
  'voador-inverso': 'Crucifixo invertido (peck deck)',
  'face-pull': 'Face pull',
  hack: 'Agachamento hack',
  'leg-press': 'Leg press horizontal',
  'leg-press-baixo': 'Leg press horizontal',
  'hack-invertido': 'Hack invertido',
  extensora: 'Cadeira extensora',
  'mesa-flexora': 'Mesa flexora',
  'flexora-sentada': 'Cadeira flexora',
  'hip-thrust': 'Elevação pélvica máquina',
  'hip-thrust-smith': 'Elevação pélvica no Smith',
  abdutora: 'Cadeira abdutora',
  adutora: 'Cadeira adutora',
  'abducao-polia': 'Abdução na polia',
  'aducao-polia': 'Adução na polia',
  'panturrilha-soleo': 'Panturrilha sentado',
  'panturrilha-leg': 'Panturrilha no leg press',
  'abd-maquina': 'Abdominal máquina',
  'abd-declinado': 'Abdominal no banco declinado',
  'obliquo-banco': 'Oblíquo no banco lombar',
  'stiff-halter': 'Stiff com halteres',
  'stiff-smith': 'Stiff no Smith',
  hiperextensao: 'Hiperextensão no banco lombar',
}

const ARTIFACT_CARDIO: Record<number, string> = {
  0: 'Bicicleta',
  1: 'Esteira',
  2: 'Escada',
}

type ArtifactSet = { done?: boolean; kg?: string | number | null; reps?: string | number | null; w?: boolean }
type ArtifactSession = {
  id?: string
  label?: string
  plan?: string
  startedAt?: string
  finishedAt?: string
  order?: string[]
  heavy?: string[]
  rest?: Record<string, number | null>
  sets?: Record<string, ArtifactSet[]>
  cardio?: { done?: boolean; min?: string | number | null; opt?: number } | null
}

function parseKg(v: string | number | null | undefined): number | null {
  if (v == null) return null
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  const t = v.trim().replace(',', '.')
  if (!t) return null
  const n = parseFloat(t)
  return Number.isFinite(n) ? n : null
}

function parseReps(v: string | number | null | undefined): number | null {
  if (v == null) return null
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v) : null
  const t = v.trim()
  if (!t) return null
  const n = parseInt(t, 10)
  return Number.isFinite(n) ? n : null
}

function isArtifactArray(data: unknown): data is ArtifactSession[] {
  return (
    Array.isArray(data) &&
    data.length > 0 &&
    data.every(
      (item) =>
        item &&
        typeof item === 'object' &&
        !Array.isArray(item) &&
        'sets' in item &&
        item.sets != null &&
        typeof item.sets === 'object' &&
        !Array.isArray(item.sets) &&
        ('finishedAt' in item || 'startedAt' in item),
    )
  )
}

function isAppBackup(data: unknown): data is { sessions?: Session[]; plans?: Plan[]; exercises?: Exercise[] } {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false
  const obj = data as Record<string, unknown>
  return Array.isArray(obj.sessions) || Array.isArray(obj.plans)
}

function humanizeSlug(slug: string): string {
  const s = slug.replace(/[-_]+/g, ' ').trim()
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : 'Exercício'
}

export async function importJsonData(rawText: string, ownerId: string): Promise<ImportResult> {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch {
    throw new Error('JSON inválido. Verifique se o conteúdo foi copiado por completo.')
  }

  if (isArtifactArray(parsed)) {
    return importArtifactSessions(parsed, ownerId)
  }
  if (isAppBackup(parsed)) {
    return importAppBackup(parsed, ownerId)
  }
  throw new Error('Formato JSON não reconhecido. Use um backup deste app ou a exportação do artifact "Ficha do Caio".')
}

async function importArtifactSessions(items: ArtifactSession[], ownerId: string): Promise<ImportResult> {
  const existing = await db.sessions.where('owner_id').equals(ownerId).filter((s) => !s.deleted).toArray()
  const existingIds = new Set(existing.map((s) => s.id))
  const existingKeys = new Set(existing.map((s) => `${s.finished_at ?? ''}|${s.day_name}`))
  const createdCustom = new Set<string>()

  let importedSessions = 0
  let skippedSessions = 0
  let importedExercises = 0

  for (const item of items) {
    const finishedIso = item.finishedAt || item.startedAt
    if (!finishedIso) {
      skippedSessions++
      continue
    }
    const finishedMs = new Date(finishedIso).getTime()
    if (!Number.isFinite(finishedMs)) {
      skippedSessions++
      continue
    }
    const finishedAt = new Date(finishedMs).toISOString()

    // Corrige treinos que ficaram abertos de um dia para o outro no artifact (> 4 h ou negativo).
    let startedAt = item.startedAt ? new Date(item.startedAt).toISOString() : new Date(finishedMs - 60 * 60 * 1000).toISOString()
    const startedMs = new Date(startedAt).getTime()
    if (!Number.isFinite(startedMs) || finishedMs - startedMs > 4 * 3600 * 1000 || finishedMs < startedMs) {
      startedAt = new Date(finishedMs - 60 * 60 * 1000).toISOString()
    }

    const dayName = item.label?.trim() || item.plan?.trim() || 'Treino importado'
    const id = deterministicUuid(`claude-artifact:${ownerId}:${item.id || finishedAt}`)

    if (existingIds.has(id) || existingKeys.has(`${finishedAt}|${dayName}`)) {
      skippedSessions++
      continue
    }

    const heavySet = new Set(item.heavy ?? [])
    const setsMap = item.sets ?? {}
    const orderedKeys: string[] = []
    for (const k of item.order ?? []) {
      if (k in setsMap && !orderedKeys.includes(k)) orderedKeys.push(k)
    }
    for (const k of Object.keys(setsMap)) {
      if (!orderedKeys.includes(k)) orderedKeys.push(k)
    }

    const entries: Entry[] = []
    for (const slug of orderedKeys) {
      const rawSets = setsMap[slug] ?? []
      const converted: SetRow[] = []
      for (const st of rawSets) {
        if (!st?.done) continue
        const kg = parseKg(st.kg)
        const reps = parseReps(st.reps)
        if (kg == null && reps == null) continue
        converted.push({ kg, reps, ...(st.w ? { w: true } : {}), done: true })
      }
      if (!converted.length) continue

      const mappedName = ARTIFACT_EXERCISES[slug]
      let exerciseId: string
      if (mappedName) {
        exerciseId = gid(mappedName)
      } else {
        exerciseId = `c-${deterministicUuid(`artifact-ex:${slug}`)}`
        if (!createdCustom.has(exerciseId) && !(await db.exercises.get(exerciseId))) {
          await save(
            'exercises',
            {
              id: exerciseId,
              owner_id: ownerId,
              name: humanizeSlug(slug),
              muscle: 'Outros',
              updated_at: '',
              deleted: false,
            },
            3000,
          )
          createdCustom.add(exerciseId)
          importedExercises++
        }
      }

      const heavy = heavySet.has(slug)
      const restVal = item.rest?.[slug]
      entries.push({
        id: deterministicUuid(`${id}:${slug}:${entries.length}`),
        slotId: null,
        exerciseId,
        heavy,
        restTarget: heavy ? REST_HEAVY : REST_NORMAL,
        rest: typeof restVal === 'number' && Number.isFinite(restVal) ? restVal : null,
        sets: converted,
      })
    }

    let cardio: Cardio | null = null
    if (item.cardio?.done) {
      const kind = ARTIFACT_CARDIO[item.cardio.opt ?? 0] ?? 'Bicicleta'
      const mins = parseReps(item.cardio.min)
      cardio = { kind, minutes: mins && mins > 0 ? mins : null }
    }

    const session: Session = {
      id,
      owner_id: ownerId,
      plan_id: null,
      day_id: item.plan ?? null,
      day_name: dayName,
      status: 'done',
      started_at: startedAt,
      finished_at: finishedAt,
      entries,
      cardio,
      notes: 'Importado do artifact "Ficha do Caio".',
      updated_at: '',
      deleted: false,
    }

    await save('sessions', session, 3000)
    existingIds.add(id)
    existingKeys.add(`${finishedAt}|${dayName}`)
    importedSessions++
  }

  return {
    source: 'claude-artifact',
    importedSessions,
    skippedSessions,
    importedPlans: 0,
    importedExercises,
  }
}

async function importAppBackup(
  backup: { sessions?: Session[]; plans?: Plan[]; exercises?: Exercise[] },
  ownerId: string,
): Promise<ImportResult> {
  let importedExercises = 0
  let importedPlans = 0
  let importedSessions = 0
  let skippedSessions = 0

  for (const e of backup.exercises ?? []) {
    if (!e || typeof e !== 'object' || !e.id || !e.name || e.deleted) continue
    const cur = await db.exercises.get(e.id)
    if (cur && cur.updated_at >= (e.updated_at || '')) continue
    await save('exercises', { ...e, owner_id: ownerId, deleted: false, updated_at: '' }, 3000)
    importedExercises++
  }

  const planIdMap = new Map<string, string>()
  for (const p of backup.plans ?? []) {
    if (!p || typeof p !== 'object' || !p.days || p.deleted) continue
    const id = p.id && UUID_RE.test(p.id) ? p.id : uid()
    if (p.id) planIdMap.set(p.id, id)
    const cur = await db.plans.get(id)
    if (cur && cur.updated_at >= (p.updated_at || '')) continue
    await save(
      'plans',
      {
        ...p,
        id,
        owner_id: ownerId,
        updated_by: ownerId,
        deleted: false,
        updated_at: '',
      },
      3000,
    )
    importedPlans++
  }

  for (const s of backup.sessions ?? []) {
    if (!s || typeof s !== 'object' || !Array.isArray(s.entries) || s.deleted) {
      skippedSessions++
      continue
    }
    const id = s.id && UUID_RE.test(s.id) ? s.id : deterministicUuid(`backup:${ownerId}:${s.id || s.started_at || uid()}`)
    const cur = await db.sessions.get(id)
    if (cur && !cur.deleted && cur.updated_at >= (s.updated_at || '')) {
      skippedSessions++
      continue
    }
    const mappedPlanId = s.plan_id ? planIdMap.get(s.plan_id) ?? (UUID_RE.test(s.plan_id) ? s.plan_id : null) : null
    await save(
      'sessions',
      {
        ...s,
        id,
        owner_id: ownerId,
        plan_id: mappedPlanId,
        deleted: false,
        updated_at: '',
      },
      3000,
    )
    importedSessions++
  }

  return {
    source: 'app-backup',
    importedSessions,
    skippedSessions,
    importedPlans,
    importedExercises,
  }
}
