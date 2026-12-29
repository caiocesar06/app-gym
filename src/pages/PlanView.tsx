import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { DayDetails } from '../components/DayDetails'
import { useRestTimer } from '../components/RestTimer'
import { Badge, Button, Card, cx, Empty, Page } from '../components/ui'
import { useAuth } from '../lib/auth'
import { db, type Day, type Session } from '../lib/db'
import { useExercises, usePlan, useProfile, useSessions } from '../lib/hooks'
import { remove, save } from '../lib/repo'
import { newSession, nextDay } from '../lib/workout'

function hasProgress(s: Session) {
  return s.entries.some((e) => e.sets.some((x) => x.done || x.kg != null || x.reps != null)) || !!s.cardio || !!s.notes.trim()
}

export default function PlanView() {
  const { id } = useParams()
  const { me, viewing } = useAuth()
  const plan = usePlan(id)
  const ownerId = plan?.owner_id ?? viewing
  const profile = useProfile(ownerId)
  const sessions = useSessions(ownerId)
  const ex = useExercises()
  const nav = useNavigate()
  const timer = useRestTimer()
  const [filterDayId, setFilterDayId] = useState<string>('all')

  const done = useMemo(() => sessions?.filter((s) => s.status === 'done') ?? [], [sessions])
  const active = sessions?.find((s) => s.status === 'active')

  const rotDays = useMemo(() => plan?.days.filter((d) => d.rotation) ?? [], [plan])
  const extraDays = useMemo(() => plan?.days.filter((d) => !d.rotation) ?? [], [plan])

  const rotSets = useMemo(
    () => rotDays.reduce((a, d) => a + d.slots.reduce((b, sl) => b + sl.sets, 0), 0),
    [rotDays],
  )

  const plannedVolume = useMemo(() => {
    const map = new Map<string, number>()
    for (const d of rotDays) {
      for (const sl of d.slots) {
        const muscle = (sl.options[0] ? ex.get(sl.options[0])?.muscle : undefined) ?? 'Outros'
        map.set(muscle, (map.get(muscle) ?? 0) + sl.sets)
      }
    }
    return [...map.entries()].map(([muscle, sets]) => ({ muscle, sets })).sort((a, b) => b.sets - a.sets || a.muscle.localeCompare(b.muscle))
  }, [rotDays, ex])

  if (plan === undefined) return <Page title="Ficha" back="/fichas"><p className="text-zinc-500">Carregando…</p></Page>
  if (!plan || plan.deleted) return <Page title="Ficha" back="/fichas"><Empty>Ficha não encontrada.</Empty></Page>

  const mine = plan.owner_id === me
  const suggested = nextDay(plan, done)
  const maxMuscle = Math.max(10, ...plannedVolume.map((m) => m.sets))
  const visibleDays = filterDayId === 'all' ? plan.days : plan.days.filter((d) => d.id === filterDayId)

  async function activate() {
    if (!plan) return
    const others = await db.plans.where('owner_id').equals(plan.owner_id).filter((x) => x.active && x.id !== plan.id && !x.deleted).toArray()
    for (const o of others) await save('plans', { ...o, active: false, updated_by: me })
    await save('plans', { ...plan, active: true, updated_by: me })
  }

  async function start(d: Day) {
    if (!plan || !mine) return
    if (active) {
      if (active.day_id === d.id && active.plan_id === plan.id) {
        nav(`/treino/${active.id}`)
        return
      }
      if (hasProgress(active) && !confirm(`Você tem “${active.day_name}” em andamento. Descartar esse treino e começar “${d.name}”?`)) {
        return
      }
      timer.stop()
      await remove('sessions', active.id)
    }
    const s = newSession(me, plan, d, done)
    await save('sessions', s)
    nav(`/treino/${s.id}`)
  }

  return (
    <Page
      title={plan.name}
      back="/fichas"
      actions={<Button size="sm" onClick={() => nav(`/fichas/${plan.id}`)}>Editar</Button>}
    >
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {plan.active ? (
              <Badge tone="emerald">ativa</Badge>
            ) : (
              <Button size="sm" variant="primary" onClick={() => void activate()}>
                Ativar ficha
              </Button>
            )}
          </div>
          <span className="text-xs font-medium text-zinc-500">
            {rotDays.length} na rotação · {extraDays.length} avulso{extraDays.length === 1 ? '' : 's'} · {rotSets} séries/sem
          </span>
        </div>

        {plannedVolume.length > 0 && (
          <div className="space-y-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-zinc-700 dark:text-zinc-300">Volume semanal planejado (rotação)</span>
              <span className="text-zinc-400">séries diretas</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {plannedVolume.map((m) => (
                <div key={m.muscle} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{m.muscle}</span>
                    <span className="tabular-nums text-zinc-500">{m.sets}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                    <div
                      className={cx('h-full rounded-full', m.sets >= 10 ? 'bg-emerald-500' : m.sets >= 6 ? 'bg-sky-500' : 'bg-zinc-400 dark:bg-zinc-500')}
                      style={{ width: `${Math.min(100, (m.sets / maxMuscle) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {plan.days.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setFilterDayId('all')}
            className={cx(
              'rounded-full px-3 py-1.5 text-xs font-semibold transition',
              filterDayId === 'all'
                ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-zinc-950'
                : 'bg-zinc-200/80 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
            )}
          >
            Todos ({plan.days.length})
          </button>
          {plan.days.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setFilterDayId(d.id)}
              className={cx(
                'rounded-full px-3 py-1.5 text-xs font-semibold transition',
                filterDayId === d.id
                  ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-zinc-950'
                  : d.rotation
                    ? 'bg-zinc-200/80 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                    : 'border border-dashed border-zinc-300 text-zinc-600 dark:border-zinc-700 dark:text-zinc-400',
              )}
            >
              {d.name}
            </button>
          ))}
        </div>
      )}

      {visibleDays.map((d) => {
        const isNext = suggested?.id === d.id && d.rotation
        return (
          <DayDetails
            key={d.id}
            day={d}
            exMap={ex}
            doneSessions={done}
            exerciseNotes={profile?.settings?.exerciseNotes}
            collapsible
            defaultExpanded={true}
            badge={
              isNext
                ? { label: 'próximo da rotação', tone: 'emerald' }
                : d.rotation
                  ? { label: 'rotação', tone: 'sky' }
                  : { label: 'avulso', tone: 'zinc' }
            }
            action={
              mine && d.slots.length > 0 ? (
                <Button variant={isNext ? 'primary' : 'secondary'} size="lg" className="w-full" onClick={() => void start(d)}>
                  Começar {d.name}
                </Button>
              ) : undefined
            }
          />
        )
      })}
    </Page>
  )
}
