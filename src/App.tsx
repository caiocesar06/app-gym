import { useLiveQuery } from 'dexie-react-hooks'
import { Component, useEffect, useState, type ReactNode } from 'react'
import { HashRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router'
import { Button, Card, cx, Input, Label } from './components/ui'
import { RestTimerProvider } from './components/RestTimer'
import { AuthProvider, useAuth } from './lib/auth'
import { db } from './lib/db'
import { useLinks, usePendingCount, useProfiles } from './lib/hooks'
import { supabase } from './lib/supabase'
import { useSyncState } from './lib/sync'
import Home from './pages/Home'
import Login from './pages/Login'
import Plans from './pages/Plans'
import PlanEditor from './pages/PlanEditor'
import PlanView from './pages/PlanView'
import Workout from './pages/Workout'
import History from './pages/History'
import SessionDetail from './pages/SessionDetail'
import Progress from './pages/Progress'
import Profile from './pages/Profile'

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidCatch(error: Error) {
    console.error('Erro inesperado na interface:', error)
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-6 py-8 text-center">
        <h1 className="text-xl font-bold">Algo deu errado</h1>
        <p className="text-sm text-zinc-500">Seus treinos continuam salvos neste aparelho.</p>
        <div className="flex flex-col gap-2">
          <Button
            variant="primary"
            onClick={() => {
              this.setState({ error: null })
              window.location.hash = '#/'
            }}
          >
            Voltar ao início
          </Button>
          <Button onClick={() => window.location.reload()}>Recarregar app</Button>
        </div>
      </div>
    )
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <RestTimerProvider>
          <HashRouter>
            <Gate />
          </HashRouter>
        </RestTimerProvider>
      </AuthProvider>
    </ErrorBoundary>
  )
}

function Gate() {
  const { status, passwordRecovery, clearPasswordRecovery } = useAuth()
  if (status === 'loading') return <div className="grid min-h-dvh place-items-center text-zinc-500">Carregando…</div>
  if (status === 'out') return <Login />
  if (passwordRecovery) return <PasswordRecoveryScreen onDone={clearPasswordRecovery} />
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/fichas" element={<Plans />} />
        <Route path="/fichas/:id/ver" element={<PlanView />} />
        <Route path="/fichas/:id" element={<PlanEditor />} />
        <Route path="/treino/:id" element={<Workout />} />
        <Route path="/historico" element={<History />} />
        <Route path="/historico/:id" element={<SessionDetail />} />
        <Route path="/progresso" element={<Progress />} />
        <Route path="/perfil" element={<Profile />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </Layout>
  )
}

function PasswordRecoveryScreen({ onDone }: { onDone: () => void }) {
  const { signOut } = useAuth()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const mismatch = confirmPassword.length > 0 && password !== confirmPassword

  async function submit() {
    if (!supabase) return
    if (password.length < 8) return setMsg('A senha precisa ter pelo menos 8 caracteres.')
    if (password !== confirmPassword) return setMsg('As senhas não coincidem.')
    setBusy(true)
    setMsg('')
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) {
        setMsg(
          /same_password|different from the old/i.test(error.message)
            ? 'Escolha uma senha diferente da anterior.'
            : /fetch|network|failed/i.test(error.message)
              ? 'Sem conexão com o servidor. Tente novamente com internet.'
              : error.message,
        )
        return
      }
      window.history.replaceState(null, '', window.location.pathname + window.location.hash)
      onDone()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-6 py-8">
      <div className="text-center">
        <img src="icon.svg" alt="" className="mx-auto mb-4 h-16 w-16" />
        <h1 className="text-2xl font-bold">Nova senha</h1>
        <p className="mt-1 text-sm text-zinc-500">Defina uma nova senha (mín. 8 caracteres) para continuar.</p>
      </div>
      <Card>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <label className="block">
            <Label>Nova senha</Label>
            <Input
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo de 8 caracteres"
            />
          </label>
          <label className="block">
            <Label>Confirmar nova senha</Label>
            <Input
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repita a nova senha"
            />
            {mismatch && <span className="mt-1 block text-xs text-red-600 dark:text-red-400">As senhas não coincidem.</span>}
          </label>
          {msg && <p className="rounded-xl bg-red-500/10 p-2.5 text-center text-xs text-red-600 dark:text-red-400">{msg}</p>}
          <Button variant="primary" size="lg" className="w-full" disabled={busy || password.length < 8 || password !== confirmPassword}>
            {busy ? 'Salvando…' : 'Salvar nova senha'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="w-full"
            onClick={() => {
              window.history.replaceState(null, '', window.location.pathname + window.location.hash)
              void signOut()
            }}
          >
            Sair da conta
          </Button>
        </form>
      </Card>
    </div>
  )
}

const NAV = [
  { to: '/', label: 'Início', icon: 'M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z' },
  { to: '/fichas', label: 'Fichas', icon: 'M9 4h6M8 4H6a1 1 0 00-1 1v15a1 1 0 001 1h12a1 1 0 001-1V5a1 1 0 00-1-1h-2M9 11h6M9 15h4' },
  { to: '/historico', label: 'Histórico', icon: 'M12 7v5l3 3M21 12a9 9 0 11-9-9 9 9 0 019 9z' },
  { to: '/progresso', label: 'Progresso', icon: 'M3 20h18M6 16l4-5 4 3 5-7' },
  { to: '/perfil', label: 'Perfil', icon: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0' },
]

function Layout({ children }: { children: ReactNode }) {
  const loc = useLocation()
  const inWorkout = loc.pathname.startsWith('/treino/')
  return (
    <div className="min-h-dvh">
      <ViewingBar />
      {children}
      {!inWorkout && (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95">
          <div className="mx-auto flex max-w-2xl">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.to === '/'}
                className={({ isActive }) =>
                  cx('flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium', isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-500')
                }
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={n.icon} /></svg>
                {n.label}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </div>
  )
}

/** Barra fina no topo: troca entre "eu" e alunos, e avisa offline/pendências. */
function ViewingBar() {
  const { me, viewing, setViewing, isLocalMode, offlineSession } = useAuth()
  const { trainees } = useLinks()
  const rawLinks = useLiveQuery(() => db.links.toArray())
  const profiles = useProfiles()
  const sync = useSyncState()
  const pending = usePendingCount()

  // Se o vínculo com o aluno acabou, volta a mostrar os meus dados.
  useEffect(() => {
    if (rawLinks && viewing !== me && !rawLinks.some((l) => l.coach_id === me && l.trainee_id === viewing)) setViewing(me)
  }, [rawLinks, viewing, me, setViewing])

  const nameOf = (id: string) => {
    const p = profiles.find((x) => x.id === id)
    return p?.name || p?.email?.split('@')[0] || 'Aluno'
  }
  const showLocalBanner = isLocalMode && !!supabase
  const showSync = (!isLocalMode && (sync.state === 'offline' || sync.state === 'error' || pending > 0)) || offlineSession || showLocalBanner

  if (!trainees.length && !showSync) return null
  return (
    <div className={cx('pt-[env(safe-area-inset-top)]', viewing !== me ? 'bg-sky-600 text-white' : showLocalBanner || sync.state === 'error' || offlineSession ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300' : 'bg-zinc-100 dark:bg-zinc-900')}>
      <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-1.5 text-sm">
        {trainees.length > 0 && (
          <>
            <span className="opacity-80">Vendo:</span>
            <select
              value={viewing}
              onChange={(e) => setViewing(e.target.value)}
              className="rounded-lg bg-black/10 px-2 py-1 font-semibold outline-none dark:bg-white/10"
            >
              <option value={me}>Eu</option>
              {trainees.map((t) => (
                <option key={t.trainee_id} value={t.trainee_id}>{nameOf(t.trainee_id)}</option>
              ))}
            </select>
          </>
        )}
        <span className="flex-1" />
        {showSync && (
          <Link to="/perfil" className="text-xs font-medium underline decoration-current/40 underline-offset-2">
            {showLocalBanner
              ? 'Modo local · Conectar conta'
              : sync.state === 'error'
                ? 'Servidor indisponível'
                : offlineSession
                  ? 'Sessão offline'
                  : sync.state === 'offline'
                    ? 'Offline'
                    : 'Sincronizando'}
            {!showLocalBanner && pending > 0 && ` · ${pending} pendente${pending > 1 ? 's' : ''}`}
          </Link>
        )}
      </div>
    </div>
  )
}
