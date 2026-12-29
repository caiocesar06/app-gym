import { gid } from '../data/exercises'
import { REST_HEAVY, REST_NORMAL } from '../data/templates'
import { db, type Cardio, type Day, type Entry, type Exercise, type Plan, type Session, type SetRow, type Slot } from './db'
import { save, uid } from './repo'
import { isValidIso, toMs } from './time'

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024 // 5 MB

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

function finiteOrNull(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

function clip(v: unknown, max: number, fallback = ''): string {
  return typeof v === 'string' ? v.slice(0, max) : fallback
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

type AppBackupPayload = {
  summary?: { ownerId?: string }
  sessions?: unknown[]
  plans?: unknown[]
  exercises?: unknown[]
}

function isAppBackup(data: unknown): data is AppBackupPayload {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false
  const obj = data as Record<string, unknown>
  return Array.isArray(obj.sessions) || Array.isArray(obj.plans)
}

function humanizeSlug(slug: string): string {
  const s = slug.replace(/[-_]+/g, ' ').trim()
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : 'Exercício'
}

export async function importJsonData(rawText: string, ownerId: string): Promise<ImportResult> {
  if (rawText.length > MAX_IMPORT_BYTES) {
    throw new Error('Arquivo muito grande (máximo 5 MB).')
  }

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
  throw new Error('Formato JSON não reconhecido. Use um backup exportado por este app.')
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

    // Corrige treinos que ficaram abertos de um dia para o outro (> 4 h ou negativo).
    let startedAt = item.startedAt ? new Date(item.startedAt).toISOString() : new Date(finishedMs - 60 * 60 * 1000).toISOString()
    const startedMs = new Date(startedAt).getTime()
    if (!Number.isFinite(startedMs) || finishedMs - startedMs > 4 * 3600 * 1000 || finishedMs < startedMs) {
      startedAt = new Date(finishedMs - 60 * 60 * 1000).toISOString()
    }

    const dayName = (item.label?.trim() || item.plan?.trim() || 'Treino importado').slice(0, 200)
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
        converted.push({ id: uid(), kg, reps, ...(st.w ? { w: true } : {}), done: true })
      }
      if (!converted.length) continue

      const mappedName = ARTIFACT_EXERCISES[slug]
      let exerciseId: string
      if (mappedName) {
        exerciseId = gid(mappedName)
      } else {
        exerciseId = `c-${deterministicUuid(`artifact-ex:${ownerId}:${slug}`)}`
        if (!createdCustom.has(exerciseId) && !(await db.exercises.get(exerciseId))) {
          await save(
            'exercises',
            {
              id: exerciseId,
              owner_id: ownerId,
              name: humanizeSlug(slug).slice(0, 200),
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
      notes: 'Importado de backup legado.',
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

function sanitizeSlot(raw: unknown, mapExId: (id: string) => string): Slot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  if (!Array.isArray(r.options)) return null
  const options = r.options.filter((o): o is string => typeof o === 'string' && o.length > 0).map(mapExId)
  if (!options.length) return null
  const heavy = Boolean(r.heavy)
  const restNum = finiteOrNull(r.rest)
  const setsNum = finiteOrNull(r.sets)
  const slot: Slot = {
    id: typeof r.id === 'string' && r.id ? r.id : uid(),
    label: clip(r.label, 200),
    options,
    heavy,
    rest: restNum != null ? Math.max(30, Math.min(300, Math.round(restNum))) : heavy ? REST_HEAVY : REST_NORMAL,
    sets: setsNum != null ? Math.max(1, Math.min(10, Math.round(setsNum))) : 3,
    reps: clip(r.reps, 40, '8-12') || '8-12',
  }
  if (typeof r.note === 'string' && r.note.trim()) slot.note = clip(r.note, 2000)
  return slot
}

function sanitizeDay(raw: unknown, mapExId: (id: string) => string): Day | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  if (!Array.isArray(r.slots)) return null
  const slots: Slot[] = []
  for (const sl of r.slots) {
    const clean = sanitizeSlot(sl, mapExId)
    if (clean) slots.push(clean)
  }
  return {
    id: typeof r.id === 'string' && r.id ? r.id : uid(),
    name: clip(r.name, 100, 'Treino') || 'Treino',
    rotation: Boolean(r.rotation),
    slots,
  }
}

function sanitizeSet(raw: unknown): SetRow | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const row: SetRow = {
    id: typeof r.id === 'string' && r.id ? r.id : uid(),
    kg: finiteOrNull(r.kg),
    reps: finiteOrNull(r.reps),
  }
  if (r.w === true) row.w = true
  if (r.done === true) row.done = true
  return row
}

function sanitizeEntry(raw: unknown, mapExId: (id: string) => string): Entry | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  if (typeof r.exerciseId !== 'string' || !r.exerciseId) return null
  if (!Array.isArray(r.sets)) return null
  const sets: SetRow[] = []
  for (const st of r.sets) {
    const clean = sanitizeSet(st)
    if (clean) sets.push(clean)
  }
  const heavy = Boolean(r.heavy)
  const restTarget = finiteOrNull(r.restTarget)
  const entry: Entry = {
    id: typeof r.id === 'string' && r.id ? r.id : uid(),
    slotId: typeof r.slotId === 'string' ? r.slotId : null,
    exerciseId: mapExId(r.exerciseId),
    heavy,
    restTarget: restTarget != null ? Math.max(30, Math.min(300, Math.round(restTarget))) : heavy ? REST_HEAVY : REST_NORMAL,
    rest: finiteOrNull(r.rest),
    sets,
  }
  const targetSets = finiteOrNull(r.targetSets)
  if (targetSets != null) entry.targetSets = targetSets
  if (typeof r.targetReps === 'string') entry.targetReps = clip(r.targetReps, 40)
  if (typeof r.note === 'string' && r.note.trim()) entry.note = clip(r.note, 2000)
  return entry
}

function sanitizeCardio(raw: unknown): Cardio | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  if (typeof r.kind !== 'string' || !r.kind.trim()) return null
  const cardio: Cardio = {
    kind: clip(r.kind, 100),
    minutes: finiteOrNull(r.minutes),
  }
  if (typeof r.note === 'string' && r.note.trim()) cardio.note = clip(r.note, 1000)
  return cardio
}

async function importAppBackup(backup: AppBackupPayload, ownerId: string): Promise<ImportResult> {
  const sourceOwner = typeof backup.summary?.ownerId === 'string' ? backup.summary.ownerId : ''
  const foreignOwner = sourceOwner !== '' && sourceOwner !== ownerId

  let importedExercises = 0
  let importedPlans = 0
  let importedSessions = 0
  let skippedSessions = 0

  const exIdMap = new Map<string, string>()
  const mapExId = (id: string) => {
    if (exIdMap.has(id)) return exIdMap.get(id)!
    if (id.startsWith('c-')) {
      const remapped = foreignOwner ? `c-${deterministicUuid(`backup-ex:${ownerId}:${sourceOwner}:${id}`)}` : id
      exIdMap.set(id, remapped)
      return remapped
    }
    return id
  }

  for (const raw of backup.exercises ?? []) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue
    const e = raw as Record<string, unknown>
    if (typeof e.id !== 'string' || !e.id || typeof e.name !== 'string' || !e.name.trim() || e.deleted === true) continue
    const id = foreignOwner && e.id.startsWith('c-')
      ? mapExId(e.id)
      : e.id.startsWith('c-')
        ? e.id
        : `c-${deterministicUuid(`backup-ex:${ownerId}:${e.id}`)}`
    exIdMap.set(e.id, id)

    const cur = await db.exercises.get(id)
    if (cur && cur.owner_id === ownerId && toMs(cur.updated_at) >= toMs(typeof e.updated_at === 'string' ? e.updated_at : '')) {
      continue
    }
    const clean: Exercise = {
      id,
      owner_id: ownerId,
      name: clip(e.name.trim(), 200),
      muscle: clip(typeof e.muscle === 'string' && e.muscle.trim() ? e.muscle.trim() : 'Outros', 100),
      updated_at: '',
      deleted: false,
    }
    await save('exercises', clean, 3000)
    importedExercises++
  }

  const planIdMap = new Map<string, string>()
  for (const raw of backup.plans ?? []) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue
    const p = raw as Record<string, unknown>
    if (!Array.isArray(p.days) || p.deleted === true) continue

    const rawId = typeof p.id === 'string' ? p.id : ''
    const id = foreignOwner
      ? deterministicUuid(`backup-plan:${ownerId}:${sourceOwner}:${rawId || clip(p.name, 100)}`)
      : rawId && UUID_RE.test(rawId)
        ? rawId
        : uid()
    if (rawId) planIdMap.set(rawId, id)

    const cur = await db.plans.get(id)
    if (cur && !cur.deleted && toMs(cur.updated_at) >= toMs(typeof p.updated_at === 'string' ? p.updated_at : '')) {
      continue
    }

    const days: Day[] = []
    for (const d of p.days) {
      const cleanDay = sanitizeDay(d, mapExId)
      if (cleanDay) days.push(cleanDay)
    }

    const clean: Plan = {
      id,
      owner_id: ownerId,
      name: clip(typeof p.name === 'string' && p.name.trim() ? p.name.trim() : 'Minha ficha', 200),
      active: Boolean(p.active),
      days,
      updated_by: ownerId,
      updated_at: '',
      deleted: false,
    }
    await save('plans', clean, 3000)
    importedPlans++
  }

  for (const raw of backup.sessions ?? []) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      skippedSessions++
      continue
    }
    const s = raw as Record<string, unknown>
    if (!Array.isArray(s.entries) || s.deleted === true) {
      skippedSessions++
      continue
    }
    if (!isValidIso(s.started_at)) {
      skippedSessions++
      continue
    }
    const status = s.status === 'active' || s.status === 'done' ? s.status : null
    if (!status) {
      skippedSessions++
      continue
    }

    const rawId = typeof s.id === 'string' ? s.id : ''
    const id = foreignOwner
      ? deterministicUuid(`backup-session:${ownerId}:${sourceOwner}:${rawId || s.started_at}`)
      : rawId && UUID_RE.test(rawId)
        ? rawId
        : deterministicUuid(`backup:${ownerId}:${rawId || s.started_at}`)

    const cur = await db.sessions.get(id)
    if (cur && !cur.deleted && toMs(cur.updated_at) >= toMs(typeof s.updated_at === 'string' ? s.updated_at : '')) {
      skippedSessions++
      continue
    }

    const entries: Entry[] = []
    for (const e of s.entries) {
      const cleanEntry = sanitizeEntry(e, mapExId)
      if (cleanEntry) entries.push(cleanEntry)
    }

    const rawPlanId = typeof s.plan_id === 'string' ? s.plan_id : ''
    const mappedPlanId = rawPlanId
      ? planIdMap.get(rawPlanId) ?? (!foreignOwner && UUID_RE.test(rawPlanId) ? rawPlanId : null)
      : null

    const clean: Session = {
      id,
      owner_id: ownerId,
      plan_id: mappedPlanId,
      day_id: typeof s.day_id === 'string' ? s.day_id : null,
      day_name: clip(typeof s.day_name === 'string' && s.day_name.trim() ? s.day_name.trim() : 'Treino', 200),
      status,
      started_at: new Date(s.started_at).toISOString(),
      finished_at: isValidIso(s.finished_at) ? new Date(s.finished_at).toISOString() : null,
      entries,
      cardio: sanitizeCardio(s.cardio),
      notes: clip(s.notes, 5000),
      updated_at: '',
      deleted: false,
    }
    await save('sessions', clean, 3000)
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
