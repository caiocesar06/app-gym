import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../lib/auth'
import { useProfile } from '../lib/hooks'
import { fmtSec } from '../lib/workout'
import { Button, cx } from './ui'

type Timer = { startedAt: number; target: number; entryId: string; sessionId: string; label: string }
type Ctx = { timer: Timer | null; start: (t: Omit<Timer, 'startedAt'>) => void; adjust: (deltaSec: number) => void; stop: () => void }

const TimerCtx = createContext<Ctx>(null!)
const KEY = 'ficha:timer'

let audio: AudioContext | null = null
function beep() {
  try {
    audio ??= new AudioContext()
    const t = audio.currentTime
    for (const [i, f] of [880, 1175].entries()) {
      const o = audio.createOscillator()
      const g = audio.createGain()
      o.frequency.value = f
      g.gain.setValueAtTime(0.0001, t + i * 0.25)
      g.gain.exponentialRampToValueAtTime(0.4, t + i * 0.25 + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.25 + 0.22)
      o.connect(g).connect(audio.destination)
      o.start(t + i * 0.25)
      o.stop(t + i * 0.25 + 0.25)
    }
  } catch {
    /* sem áudio */
  }
}

export function RestTimerProvider({ children }: { children: ReactNode }) {
  const { me } = useAuth()
  const settings = useProfile(me)?.settings
  const [timer, setTimer] = useState<Timer | null>(() => {
    try {
      const parsed = JSON.parse(sessionStorage.getItem(KEY) || 'null') as Timer | null
      return parsed && typeof parsed.sessionId === 'string' ? parsed : null
    } catch {
      return null
    }
  })
  const alerted = useRef<number | null>(null)

  const start = useCallback((t: Omit<Timer, 'startedAt'>) => {
    // Cria o áudio dentro do toque do usuário (exigência dos navegadores).
    try {
      audio ??= new AudioContext()
      void audio.resume()
    } catch {
      /* ignore */
    }
    const next: Timer = { ...t, startedAt: Date.now() }
    sessionStorage.setItem(KEY, JSON.stringify(next))
    setTimer(next)
  }, [])
  const adjust = useCallback((deltaSec: number) => {
    setTimer((cur) => {
      if (!cur) return cur
      const next = { ...cur, target: Math.max(30, Math.min(300, cur.target + deltaSec)) }
      sessionStorage.setItem(KEY, JSON.stringify(next))
      return next
    })
  }, [])
  const stop = useCallback(() => {
    sessionStorage.removeItem(KEY)
    setTimer(null)
  }, [])

  // Mantém o alerta sonoro/vibração ativo no Provider mesmo se o usuário navegar para outra aba do app.
  useEffect(() => {
    if (!timer) return
    const check = () => {
      const elapsed = (Date.now() - timer.startedAt) / 1000
      if (elapsed >= timer.target && alerted.current !== timer.startedAt) {
        alerted.current = timer.startedAt
        if (settings?.vibrate !== false) navigator.vibrate?.([250, 120, 250])
        if (settings?.sound !== false) beep()
      }
    }
    check()
    const i = setInterval(check, 500)
    return () => clearInterval(i)
  }, [timer, settings])

  return <TimerCtx.Provider value={{ timer, start, adjust, stop }}>{children}</TimerCtx.Provider>
}

export const useRestTimer = () => useContext(TimerCtx)

/** Barra flutuante do cronômetro. "Usar" grava o tempo decorrido no descanso do exercício. */
export function RestTimerBar({ sessionId, onUse }: { sessionId: string; onUse: (entryId: string, seconds: number) => void }) {
  const { timer, adjust, stop } = useRestTimer()
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    if (!timer) return
    setNow(Date.now())
    const i = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(i)
  }, [timer])

  if (!timer || timer.sessionId !== sessionId) return null
  const elapsed = Math.max(0, (now - timer.startedAt) / 1000)
  const reached = elapsed >= timer.target
  const roundedUse = Math.min(300, Math.max(30, Math.round(elapsed / 15) * 15))
  const pct = Math.min(100, (elapsed / timer.target) * 100)
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className={cx('mx-auto max-w-2xl overflow-hidden rounded-2xl shadow-lg ring-1', reached ? 'bg-emerald-600 text-white ring-emerald-700' : 'bg-zinc-900 text-white ring-zinc-700')}>
        <div className="h-1 bg-white/20">
          <div className="h-full bg-white/80 transition-[width]" style={{ width: `${pct}%` }} />
        </div>
        <div className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3">
          <div className="flex min-w-0 flex-1 items-baseline justify-between gap-2 sm:block">
            <div className="truncate text-xs opacity-80">Descanso · {timer.label}</div>
            <div className="shrink-0 text-xl font-bold tabular-nums sm:text-2xl">
              {fmtSec(elapsed)} <span className="text-xs font-medium opacity-70 sm:text-sm">/ {fmtSec(timer.target)}</span>
            </div>
          </div>
          <div className="flex shrink-0 items-center justify-end gap-1.5">
            <Button size="sm" className="bg-white/15 px-2.5 text-xs text-white active:bg-white/25" onClick={() => adjust(-15)} aria-label="Menos 15 segundos">
              −15s
            </Button>
            <Button size="sm" className="bg-white/15 px-2.5 text-xs text-white active:bg-white/25" onClick={() => adjust(15)} aria-label="Mais 15 segundos">
              +15s
            </Button>
            <Button
              size="sm"
              className="flex-1 bg-white/15 px-2.5 text-xs text-white active:bg-white/25 sm:flex-none"
              onClick={() => {
                onUse(timer.entryId, roundedUse)
                stop()
              }}
            >
              Usar {fmtSec(roundedUse)}
            </Button>
            <Button size="sm" className="bg-white/15 px-2.5 text-xs text-white active:bg-white/25" onClick={stop}>
              Parar
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
