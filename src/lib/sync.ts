import { useLiveQuery } from 'dexie-react-hooks'
import { useSyncExternalStore } from 'react'
import { db, getMeta, setMeta, type Link, type Plan, type Profile, type Settings, type SyncTable } from './db'
import { supabase } from './supabase'
import { toMs } from './time'

/*
 * Sincronização local-first:
 * - Toda escrita vai primeiro para o IndexedDB e entra na "outbox".
 * - pullLinks(): sincroniza vínculos treinador/aluno antes de push/pull.
 * - push(): envia a outbox em lote; se falhar por erro permanente (RLS, CHECK,
 *   schema), cai para envio item a item e move só os defeituosos para
 *   quarentena (evita "poison pill" travando o resto da sincronização).
 * - pull(): baixa incrementalmente com cursor composto (synced_at, id) e
 *   mescla usando comparação numérica de timestamps (toMs).
 */

const TABLES: SyncTable[] = ['profiles', 'exercises', 'plans', 'sessions']
const PAGE = 500
const OVERLAP_MS = 5000
const QUARANTINE_KEY = 'sync:quarantine'
const MAX_QUARANTINE = 50
const PENDING_LOCAL_PROFILE_KEY = 'pendingLocalProfile'

export type SyncState = 'idle' | 'syncing' | 'ok' | 'offline' | 'error' | 'local'

export type QuarantineItem = {
  key: string
  table: SyncTable
  id: string
  reason: string
  at: string
}

export type PendingLocalProfile = {
  name?: string
  notes?: string
  settings?: Settings
}

export type UpsertError = {
  message?: string
  code?: string
  status?: number
  details?: string
}

let state: SyncState = supabase ? 'idle' : 'local'
let lastError = ''
let lastOk: number | null = null
let syncEpoch = 0
const listeners = new Set<() => void>()

function setState(s: SyncState, err = '') {
  state = s
  lastError = err
  if (s === 'ok') lastOk = Date.now()
  snapshot = { state, lastError, lastOk }
  listeners.forEach((l) => l())
}

let snapshot: { state: SyncState; lastError: string; lastOk: number | null } = { state, lastError, lastOk }

export function useSyncState() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => snapshot,
  )
}

export function useQuarantine() {
  return useLiveQuery(async () => (await getMeta<QuarantineItem[]>(QUARANTINE_KEY)) ?? [], [], [])
}

export async function clearQuarantine() {
  await db.meta.delete(QUARANTINE_KEY)
}

let running = false
let again = false
let timer: ReturnType<typeof setTimeout> | undefined

/** Cancela timers pendentes e invalida qualquer syncNow() em andamento (usado no logout). */
export function resetSync() {
  clearTimeout(timer)
  timer = undefined
  again = false
  running = false
  syncEpoch++
  setState(supabase ? 'idle' : 'local', '')
}

export function scheduleSync(delay = 1500) {
  if (!supabase) return
  clearTimeout(timer)
  timer = setTimeout(() => void syncNow(), delay)
}

function friendlySyncError(msg: string) {
  if (/fetch|network|failed|load failed|enotfound/i.test(msg)) {
    return 'Não foi possível conectar ao servidor agora. Seus treinos continuam salvos neste aparelho.'
  }
  return msg
}

const PERMANENT_CODES = new Set(['23505', '23514', '23502', '23503', '22P02', '42501', 'PGRST204', 'PGRST205'])

export function isPermanentPushError(err: UpsertError | null | undefined): boolean {
  if (!err) return false
  if (err.code && PERMANENT_CODES.has(err.code)) return true
  if (typeof err.status === 'number' && [400, 403, 409, 422].includes(err.status)) return true
  const msg = `${err.message ?? ''} ${err.details ?? ''}`
  if (/row-level security|violates check constraint|duplicate key|invalid input syntax|could not find the .* column|permission denied|owner_id não pode ser alterado/i.test(msg)) {
    return true
  }
  return false
}

async function addToQuarantine(items: QuarantineItem[]) {
  if (!items.length) return
  const existing = (await getMeta<QuarantineItem[]>(QUARANTINE_KEY)) ?? []
  const byKey = new Map<string, QuarantineItem>()
  for (const x of existing) byKey.set(x.key, x)
  for (const x of items) byKey.set(x.key, x)
  const merged = [...byKey.values()].slice(-MAX_QUARANTINE)
  await setMeta(QUARANTINE_KEY, merged)
}

export async function pushTableRows(
  table: SyncTable,
  rows: Record<string, unknown>[],
  upsertFn: (payload: Record<string, unknown>[]) => Promise<{ error: UpsertError | null }>,
  opts?: { isStale?: () => boolean },
): Promise<{ sent: Record<string, unknown>[]; quarantined: QuarantineItem[] }> {
  const isStale = opts?.isStale ?? (() => false)
  const payload = rows.map(({ synced_at: _ignored, ...r }) => r)
  if (!payload.length) return { sent: [], quarantined: [] }

  const batchRes = await upsertFn(payload)
  if (!batchRes.error) {
    return { sent: rows, quarantined: [] }
  }

  if (!isPermanentPushError(batchRes.error)) {
    throw new Error(`${table}: ${batchRes.error.message ?? 'erro transitório'}`)
  }

  // Fallback item a item para isolar "poison pills" sem travar o restante da fila.
  const sent: Record<string, unknown>[] = []
  const quarantined: QuarantineItem[] = []
  for (let i = 0; i < payload.length; i++) {
    if (isStale()) return { sent, quarantined }
    const res = await upsertFn([payload[i]])
    if (!res.error) {
      sent.push(rows[i])
      continue
    }
    if (!isPermanentPushError(res.error)) {
      throw new Error(`${table}: ${res.error.message ?? 'erro transitório'}`)
    }
    const id = String(rows[i].id)
    quarantined.push({
      key: `${table}:${id}`,
      table,
      id,
      reason: res.error.message || res.error.code || 'Erro permanente ao enviar',
      at: new Date().toISOString(),
    })
  }
  return { sent, quarantined }
}

export async function syncNow() {
  if (!supabase) return
  if (running) {
    again = true
    return
  }
  if (!navigator.onLine) {
    setState('offline')
    return
  }
  const epoch = syncEpoch
  const isStale = () => epoch !== syncEpoch
  running = true
  setState('syncing')
  try {
    const { data, error } = await supabase.auth.getSession()
    if (isStale()) return
    if (error) {
      setState(navigator.onLine ? 'error' : 'offline', friendlySyncError(error.message))
      return
    }
    if (!data.session) {
      setState('error', 'Sessão expirada ou servidor indisponível. Toque em "Reconectar conta" no Perfil.')
      return
    }
    const uid = data.session.user.id
    const email = data.session.user.email ?? ''

    await pullLinks(uid, isStale)
    if (isStale()) return

    await push(isStale)
    if (isStale()) return

    await pull(isStale)
    if (isStale()) return

    const reconciled = await reconcilePostPull(uid, email, isStale)
    if (isStale()) return
    if (reconciled) {
      await push(isStale)
      if (isStale()) return
    }

    setState('ok')
  } catch (e) {
    if (isStale()) return
    console.error('sync', e)
    const msg = e instanceof Error ? e.message : String(e)
    setState(navigator.onLine ? 'error' : 'offline', friendlySyncError(msg))
  } finally {
    if (epoch === syncEpoch) {
      running = false
      if (again) {
        again = false
        scheduleSync(200)
      }
    }
  }
}

async function push(isStale: () => boolean) {
  const items = await db.outbox.toArray()
  for (const table of TABLES) {
    if (isStale()) return
    const mine = items.filter((i) => i.table === table)
    if (!mine.length) continue
    const rows = (await db.table(table).bulkGet(mine.map((i) => i.id))).filter(Boolean) as Record<string, unknown>[]

    const { sent, quarantined } = await pushTableRows(
      table,
      rows,
      async (payload) => {
        const { error } = await supabase!.from(table).upsert(payload)
        return { error }
      },
      { isStale },
    )
    if (isStale()) return

    if (quarantined.length) await addToQuarantine(quarantined)

    // Remove da outbox os enviados (que não mudaram durante o envio), os órfãos e os em quarentena.
    const foundIds = new Set(rows.map((r) => String(r.id)))
    const quarantinedIds = new Set(quarantined.map((q) => q.id))
    await db.transaction('rw', db.table(table), db.outbox, async () => {
      for (const r of sent) {
        const id = r.id as string
        const cur = await db.table(table).get(id)
        if (!cur || toMs(String(cur.updated_at ?? '')) === toMs(String(r.updated_at ?? ''))) {
          await db.outbox.delete(`${table}:${id}`)
        }
      }
      for (const id of quarantinedIds) {
        await db.outbox.delete(`${table}:${id}`)
      }
      for (const i of mine) {
        if (!foundIds.has(i.id)) await db.outbox.delete(i.key)
      }
    })
  }
}

export async function mergeRemoteRows(table: SyncTable, rows: Record<string, unknown>[]) {
  await db.transaction('rw', db.table(table), db.outbox, async () => {
    for (const remote of rows) {
      const id = remote.id as string
      const remoteMs = toMs(String(remote.updated_at ?? ''))
      const local = await db.table(table).get(id)
      const localMs = toMs(String(local?.updated_at ?? ''))
      const pending = await db.outbox.get(`${table}:${id}`)
      if (!local || !pending || remoteMs >= localMs) {
        await db.table(table).put(remote)
        if (pending && local && remoteMs >= localMs) await db.outbox.delete(pending.key)
      }
    }
  })
}

async function pull(isStale: () => boolean) {
  for (const table of TABLES) {
    if (isStale()) return
    const key = `cursor:${table}`
    let cursor = (await getMeta<string>(key)) ?? '1970-01-01T00:00:00Z'
    let lastId: string | null = null
    let first = true
    for (;;) {
      if (isStale()) return
      let query = supabase!
        .from(table)
        .select('*')
        .order('synced_at', { ascending: true })
        .order('id', { ascending: true })
        .limit(PAGE)

      if (first) {
        const from = new Date(Math.max(0, toMs(cursor) - OVERLAP_MS)).toISOString()
        query = query.gt('synced_at', from)
        first = false
      } else if (lastId) {
        query = query.or(`synced_at.gt.${cursor},and(synced_at.eq.${cursor},id.gt.${lastId})`)
      } else {
        query = query.gt('synced_at', cursor)
      }

      const { data, error } = await query
      if (isStale()) return
      if (error) throw new Error(`${table}: ${error.message}`)
      if (!data?.length) break

      await mergeRemoteRows(table, data)
      const tail = data[data.length - 1]
      cursor = tail.synced_at
      lastId = String(tail.id)
      await setMeta(key, cursor)
      if (data.length < PAGE) break
    }
  }
}

/**
 * Mescla o perfil local migrado somente em campos vazios do perfil da nuvem
 * (sem jamais sobrescrever email ou dados já existentes) e desduplica fichas ativas.
 */
async function reconcilePostPull(myUid: string, myEmail: string, isStale: () => boolean): Promise<boolean> {
  if (isStale()) return false
  let dirty = false
  const now = new Date().toISOString()

  const pendingProfile = await getMeta<PendingLocalProfile>(PENDING_LOCAL_PROFILE_KEY)
  if (pendingProfile) {
    const cur = await db.profiles.get(myUid)
    if (cur) {
      const mergedName = cur.name || pendingProfile.name || ''
      const mergedNotes = cur.notes || pendingProfile.notes || ''
      const mergedSettings: Settings = { ...(pendingProfile.settings ?? {}), ...(cur.settings ?? {}) }
      const changed =
        mergedName !== cur.name ||
        mergedNotes !== cur.notes ||
        JSON.stringify(mergedSettings) !== JSON.stringify(cur.settings ?? {})
      if (changed) {
        const next: Profile = {
          ...cur,
          email: cur.email || myEmail,
          name: mergedName,
          notes: mergedNotes,
          settings: mergedSettings,
          updated_at: now,
        }
        await db.transaction('rw', db.profiles, db.outbox, async () => {
          await db.profiles.put(next)
          await db.outbox.put({ key: `profiles:${myUid}`, table: 'profiles', id: myUid })
        })
        dirty = true
      }
    }
    await db.meta.delete(PENDING_LOCAL_PROFILE_KEY)
  }

  // Garante no máximo uma ficha ativa por usuário (preserva a editada mais recentemente).
  const activePlans = (await db.plans
    .where('owner_id')
    .equals(myUid)
    .filter((p: Plan) => !p.deleted && p.active)
    .toArray()) as Plan[]
  if (activePlans.length > 1) {
    activePlans.sort((a, b) => toMs(b.updated_at) - toMs(a.updated_at))
    const toDeactivate = activePlans.slice(1)
    await db.transaction('rw', db.plans, db.outbox, async () => {
      for (const p of toDeactivate) {
        await db.plans.put({ ...p, active: false, updated_by: myUid, updated_at: now })
        await db.outbox.put({ key: `plans:${p.id}`, table: 'plans', id: p.id })
      }
    })
    dirty = true
  }

  return dirty
}

export async function reconcileLinks(
  myUid: string,
  nextLinks: Link[],
): Promise<{ added: boolean; removedPartners: string[] }> {
  const prevLinks = await db.links.toArray()
  const prevIds = new Set(prevLinks.map((l) => l.id))
  const added = nextLinks.some((l) => !prevIds.has(l.id))

  const partnerIdsOf = (links: Link[]) => {
    const set = new Set<string>()
    for (const l of links) {
      if (l.coach_id && l.coach_id !== myUid) set.add(l.coach_id)
      if (l.trainee_id && l.trainee_id !== myUid) set.add(l.trainee_id)
    }
    return set
  }

  const prevPartners = partnerIdsOf(prevLinks)
  const nextPartners = partnerIdsOf(nextLinks)
  const removedPartners = [...prevPartners].filter((id) => !nextPartners.has(id))

  await db.transaction(
    'rw',
    [db.links, db.profiles, db.exercises, db.plans, db.sessions, db.outbox, db.meta],
    async () => {
      await db.links.clear()
      if (nextLinks.length) await db.links.bulkPut(nextLinks)

      if (removedPartners.length > 0) {
        const removedSet = new Set(removedPartners)
        for (const id of removedPartners) {
          await db.profiles.delete(id)
          await db.outbox.delete(`profiles:${id}`)
        }
        for (const table of ['exercises', 'plans', 'sessions'] as const) {
          const rows = (await db.table(table).filter((r: { owner_id?: string }) => !!r.owner_id && removedSet.has(r.owner_id)).toArray()) as Array<{ id: string }>
          for (const row of rows) {
            await db.table(table).delete(row.id)
            await db.outbox.delete(`${table}:${row.id}`)
          }
        }
      }

      if (added) {
        for (const table of TABLES) {
          await db.meta.delete(`cursor:${table}`)
        }
      }
    },
  )

  return { added, removedPartners }
}

async function pullLinks(myUid: string, isStale: () => boolean) {
  const { data, error } = await supabase!.from('coach_links').select('id, coach_id, trainee_id')
  if (isStale()) return
  if (error) throw new Error(`coach_links: ${error.message}`)

  const links: Link[] = (data ?? []).map((l) => ({
    id: l.id,
    coach_id: l.coach_id,
    trainee_id: l.trainee_id,
  }))

  if (links.some((l) => l.trainee_id === myUid)) {
    const { data: coaches, error: coachErr } = await supabase!.rpc('get_my_coaches')
    if (isStale()) return
    if (!coachErr && Array.isArray(coaches)) {
      const nameByLink = new Map<string, string>()
      for (const c of coaches as Array<{ link_id: string; coach_name: string }>) {
        nameByLink.set(c.link_id, c.coach_name)
      }
      for (const l of links) {
        if (l.trainee_id === myUid) {
          l.coach_name = nameByLink.get(l.id) ?? 'Treinador'
        }
      }
    }
  }

  if (isStale()) return
  await reconcileLinks(myUid, links)
}

/** Liga a sincronização automática (abrir o app, voltar para o app, voltar a conexão, a cada minuto). */
export function startAutoSync() {
  if (!supabase) return () => {}
  const onVisible = () => document.visibilityState === 'visible' && scheduleSync(100)
  const onOnline = () => scheduleSync(100)
  const onOffline = () => setState('offline')
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)
  const interval = setInterval(() => scheduleSync(0), 60_000)
  scheduleSync(0)
  return () => {
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('online', onOnline)
    window.removeEventListener('offline', onOffline)
    clearInterval(interval)
  }
}
