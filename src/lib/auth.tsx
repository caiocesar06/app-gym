import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { clearLocalData, db, getMeta, setMeta } from './db'
import { LOCAL_USER, supabase } from './supabase'
import { resetSync, startAutoSync, syncNow, type PendingLocalProfile } from './sync'

type AuthValue = {
  status: 'loading' | 'out' | 'in'
  /** id do usuário logado */
  me: string
  email: string
  /** de quem são os dados exibidos (eu, ou um aluno meu) */
  viewing: string
  /** true quando está usando só neste aparelho (sem conta conectada) */
  isLocalMode: boolean
  /** true quando entrou com o último usuário salvo porque o servidor estava inacessível */
  offlineSession: boolean
  /** true quando o usuário veio do modo local/offline para tentar logar e pode voltar */
  canCancelLogin: boolean
  /** true quando abriu o app a partir de um link de recuperação de senha */
  passwordRecovery: boolean
  setViewing: (id: string) => void
  enterLocalMode: () => Promise<void>
  openLogin: () => void
  cancelLogin: () => void
  clearPasswordRecovery: () => void
  signOut: () => Promise<void>
}

const Ctx = createContext<AuthValue>(null!)
const LAST_USER = 'ficha:lastUser'
const VIEWING = 'ficha:viewing'
const PW_RECOVERY = 'ficha:pwRecovery'
const TIMER_KEY = 'ficha:timer'

function readLastUser(): { id: string; email: string } | null {
  try {
    return JSON.parse(localStorage.getItem(LAST_USER) || 'null')
  } catch {
    return null
  }
}

function isReachabilityError(err: unknown): boolean {
  if (!navigator.onLine) return true
  if (!err) return false
  if (typeof err === 'object') {
    const e = err as { name?: string; status?: number; message?: string }
    if (e.name === 'AuthRetryableFetchError') return true
    if (typeof e.status === 'number' && (e.status === 0 || e.status >= 500)) return true
    if (typeof e.message === 'string' && /fetch|network|failed|load failed|timeout|abort|econn|enotfound/i.test(e.message)) return true
  }
  if (typeof err === 'string' && /fetch|network|failed|load failed|timeout|abort|econn|enotfound/i.test(err)) return true
  return false
}

async function ensureLocalProfile(id: string, mail: string) {
  if (await db.profiles.get(id)) return
  await db.profiles.put({
    id,
    email: mail,
    name: '',
    notes: '',
    settings: {},
    // Para contas remotas usa epoch antigo (sem outbox) para o servidor sempre vencer no próximo pull.
    updated_at: id === LOCAL_USER ? new Date().toISOString() : '1970-01-01T00:00:00Z',
    deleted: false,
  })
}

/** Garante que o banco local pertence a este usuário; se saiu do modo local, migra os dados. */
async function claimLocalDb(newId: string) {
  const owner = await getMeta<string>('uid')
  if (owner === LOCAL_USER && newId !== LOCAL_USER) {
    const now = new Date().toISOString()
    await db.transaction('rw', [db.plans, db.sessions, db.exercises, db.profiles, db.outbox, db.meta], async () => {
      for (const table of ['plans', 'sessions', 'exercises'] as const) {
        const allLocal = await db.table(table).where('owner_id').equals(LOCAL_USER).toArray()
        const rows = allLocal.filter((r: { deleted?: boolean }) => !r.deleted) as Array<{ id: string; owner_id: string; updated_by?: string | null; updated_at: string; deleted: boolean }>
        for (const r of rows) {
          const updated =
            table === 'plans'
              ? { ...r, owner_id: newId, updated_by: r.updated_by === LOCAL_USER ? newId : r.updated_by, updated_at: now }
              : { ...r, owner_id: newId, updated_at: now }
          await db.table(table).put(updated)
          await db.outbox.put({ key: `${table}:${r.id}`, table, id: r.id })
        }
      }
      const localProfile = await db.profiles.get(LOCAL_USER)
      await db.profiles.delete(LOCAL_USER)
      if (localProfile) {
        const hasContent = Boolean(
          localProfile.name || localProfile.notes || Object.keys(localProfile.settings || {}).length,
        )
        if (hasContent) {
          // Guarda em meta para mesclar somente campos vazios após o primeiro pull (sem apagar email/dados da nuvem).
          const pending: PendingLocalProfile = {
            name: localProfile.name || undefined,
            notes: localProfile.notes || undefined,
            settings: Object.keys(localProfile.settings || {}).length ? localProfile.settings : undefined,
          }
          await db.meta.put({ key: 'pendingLocalProfile', value: pending })
        }
      }
      for (const k of ['cursor:profiles', 'cursor:exercises', 'cursor:plans', 'cursor:sessions']) {
        await db.meta.delete(k)
      }
    })
  } else if (owner && owner !== newId && owner !== LOCAL_USER) {
    await clearLocalData()
  }
  await setMeta('uid', newId)
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthValue['status']>('loading')
  const [me, setMe] = useState('')
  const [email, setEmail] = useState('')
  const [viewing, setViewingState] = useState('')
  const [offlineSession, setOfflineSession] = useState(false)
  const [canCancelLogin, setCanCancelLogin] = useState(false)
  const [passwordRecovery, setPasswordRecovery] = useState(() => sessionStorage.getItem(PW_RECOVERY) === '1')
  const meRef = useRef('')
  meRef.current = me

  const enter = useCallback(async (id: string, mail: string, offline = false) => {
    await claimLocalDb(id)
    await ensureLocalProfile(id, mail)
    localStorage.setItem(LAST_USER, JSON.stringify({ id, email: mail }))
    setMe(id)
    setEmail(mail)
    setOfflineSession(offline)
    setCanCancelLogin(false)
    const savedViewing = localStorage.getItem(VIEWING)
    setViewingState(id === LOCAL_USER ? id : savedViewing || id)
    setStatus('in')
  }, [])

  useEffect(() => {
    if (!supabase) {
      void enter(LOCAL_USER, '', false)
      return
    }
    let cancelled = false
    void supabase.auth
      .getSession()
      .catch((error) => ({ data: { session: null }, error }))
      .then(({ data, error }) => {
        if (cancelled) return
        const u = data.session?.user
        if (u) return enter(u.id, u.email ?? '', false)
        const last = readLastUser()
        if (last && (last.id === LOCAL_USER || !navigator.onLine || isReachabilityError(error))) {
          return enter(last.id, last.email, last.id !== LOCAL_USER)
        }
        setStatus('out')
      })
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' && session?.user) {
        sessionStorage.setItem(PW_RECOVERY, '1')
        setPasswordRecovery(true)
        void enter(session.user.id, session.user.email ?? '', false)
        return
      }
      if (event === 'SIGNED_IN' && session?.user) {
        void enter(session.user.id, session.user.email ?? '', false).then(() => syncNow())
      }
      if (event === 'SIGNED_OUT' && meRef.current !== LOCAL_USER) {
        sessionStorage.removeItem(PW_RECOVERY)
        setPasswordRecovery(false)
        setStatus('out')
      }
    })
    return () => {
      cancelled = true
      sub.subscription.unsubscribe()
    }
  }, [enter])

  useEffect(() => {
    if (status === 'in' && me !== LOCAL_USER && supabase) return startAutoSync()
  }, [status, me])

  const setViewing = useCallback((id: string) => {
    localStorage.setItem(VIEWING, id)
    setViewingState(id)
  }, [])

  const enterLocalMode = useCallback(async () => {
    await enter(LOCAL_USER, '', false)
  }, [enter])

  const openLogin = useCallback(() => {
    setCanCancelLogin(true)
    setStatus('out')
  }, [])

  const cancelLogin = useCallback(() => {
    const last = readLastUser()
    if (last) {
      void enter(last.id, last.email, last.id !== LOCAL_USER)
    } else {
      setCanCancelLogin(false)
    }
  }, [enter])

  const clearPasswordRecovery = useCallback(() => {
    sessionStorage.removeItem(PW_RECOVERY)
    setPasswordRecovery(false)
  }, [])

  const signOut = useCallback(async () => {
    resetSync()
    localStorage.removeItem(LAST_USER)
    localStorage.removeItem(VIEWING)
    sessionStorage.removeItem(TIMER_KEY)
    sessionStorage.removeItem(PW_RECOVERY)
    await clearLocalData()
    await supabase?.auth.signOut().catch(() => {})
    setMe('')
    setEmail('')
    setViewingState('')
    setOfflineSession(false)
    setCanCancelLogin(false)
    setPasswordRecovery(false)
    setStatus('out')
  }, [])

  const isLocalMode = me === LOCAL_USER

  return (
    <Ctx.Provider
      value={{
        status,
        me,
        email,
        viewing: viewing || me,
        isLocalMode,
        offlineSession,
        canCancelLogin,
        passwordRecovery,
        setViewing,
        enterLocalMode,
        openLogin,
        cancelLogin,
        clearPasswordRecovery,
        signOut,
      }}
    >
      {children}
    </Ctx.Provider>
  )
}

export const useAuth = () => useContext(Ctx)
