import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { DayDetails } from '../components/DayDetails'
import { useRestTimer } from '../components/RestTimer'
import { Button, Card, cx, Empty, Input, Label, LazyInput, Page } from '../components/ui'
import { useAuth } from '../lib/auth'
import type { Day, Plan, Session } from '../lib/db'
import { useExercises, usePlans, useProfile, useSessions } from '../lib/hooks'
import { mutate, remove, save } from '../lib/repo'
import { durationMin, fmtDate, newSession, nextDay, weekStart } from '../lib/workout'

function hasProgress(s: Session) {
  return s.entries.some((e) => e.sets.some((x) => x.done || x.kg != null || x.reps != null)) || !!s.cardio || !!s.notes.trim()
}

export default function Home() {
  const { me, viewing } = useAuth()
  const nav = useNavigate()
  const timer = useRestTimer()
  const mine = viewing === me
  const profile = useProfile(viewing)
  const myProfile = useProfile(me)
  const plans = usePlans(viewing)
  const sessions = useSessions(viewing)
  const ex = useExercises()
  const [selectedDayId, setSelectedDayId] = useState<string | null>(null)

  const plan = plans?.find((p) => p.active) ?? plans?.[0]
  const done = sessions?.filter((s) => s.status === 'done') ?? []
  const active = sessions?.find((s) => s.status === 'active')
  const suggested = plan ? nextDay(plan, done) : undefined
  const previewDay = (plan && selectedDayId ? plan.days.find((d) => d.id === selectedDayId) : undefined) ?? suggested
  const rotationDays = plan?.days.filter((d) => d.rotation && d.slots.length) ?? []
  const extraDays = plan?.days.filter((d) => !d.rotation && d.slots.length) ?? []
  const thisWeek = done.filter((s) => new Date(s.started_at) >= weekStart()).length
  const weeklyGoal = profile?.settings?.weeklyGoal ?? 4
  const name = profile?.name || (mine ? '' : profile?.email?.split('@')[0])

  async function discardActive() {
    if (!active) return
    if (hasProgress(active) && !confirm(`Descartar o treino “${active.day_name}” em andamento? Tudo que foi registrado nele será apagado.`)) {
      return
    }
    timer.stop()
    await remove('sessions', active.id)
  }

  async function start(p: Plan | null, d: Day | null) {
    if (active) {
      if (d && active.day_id === d.id && active.plan_id === p?.id) {
        nav(`/treino/${active.id}`)
        return
      }
      const nextName = d?.name ?? 'Treino livre'
      if (hasProgress(active) && !confirm(`Você tem “${active.day_name}” em andamento. Descartar esse treino e começar “${nextName}”?`)) {
        return
      }
      timer.stop()
      await remove('sessions', active.id)
    }
    const s = newSession(me, p, d, done)
    await save('sessions', s)
    nav(`/treino/${s.id}`)
  }

  return (
    <Page title={mine ? (name ? `Olá, ${name.split(' ')[0]}!` : 'Início') : `Ficha de ${name}`}>
      {mine && myProfile && !myProfile.name && <NamePrompt />}

      {mine && active && (
        <Card className="border-emerald-500 bg-emerald-50 dark:border-emerald-500/50 dark:bg-emerald-500/10">
          <div className="text-sm text-emerald-700 dark:text-emerald-400">Treino em andamento</div>
          <div className="mt-0.5 text-xl font-bold">{active.day_name}</div>
          <div className="text-sm text-zinc-500">
            Começou {new Date(active.started_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
          </div>
          <div className="mt-3 flex gap-2">
            <Button variant="primary" size="lg" className="flex-1" onClick={() => nav(`/treino/${active.id}`)}>
              Continuar treino
            </Button>
            <Button variant="danger" size="lg" onClick={() => void discardActive()}>
              Descartar
            </Button>
          </div>
        </Card>
      )}

      {plans && !plan && (
        <Empty>
          <p className="mb-3">{mine ? 'Você ainda não tem uma ficha.' : 'Nenhuma ficha ainda.'}</p>
          <Button variant="primary" onClick={() => nav('/fichas')}>Montar ficha</Button>
        </Empty>
      )}

      {plan && previewDay && !(mine && active) && (
        <div className="space-y-3">
          {(rotationDays.length > 0 || extraDays.length > 0) && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-zinc-500">
                <span>Toque em um dia para ver os exercícios</span>
                <Link to={`/fichas/${plan.id}/ver`} className="font-semibold text-emerald-600 dark:text-emerald-400">
                  Ver ficha completa
                </Link>
              </div>
              {rotationDays.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {rotationDays.map((d) => {
                    const selected = d.id === previewDay.id
                    const isNext = d.id === suggested?.id
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setSelectedDayId(d.id)}
                        className={cx(
                          'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition',
                          selected
                            ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-zinc-950'
                            : 'bg-zinc-200/80 text-zinc-700 hover:bg-zinc-300/80 dark:bg-zinc-800 dark:text-zinc-300',
                        )}
                      >
                        {isNext && !selected && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />}
                        {d.name}
                      </button>
                    )
                  })}
                </div>
              )}
              {extraDays.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {extraDays.map((d) => {
                    const selected = d.id === previewDay.id
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setSelectedDayId(d.id)}
                        className={cx(
                          'rounded-full border border-dashed px-3 py-1.5 text-xs font-semibold transition',
                          selected
                            ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950'
                            : 'border-zinc-300 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800',
                        )}
                      >
                        {d.name}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          <DayDetails
            day={previewDay}
            exMap={ex}
            doneSessions={done}
            exerciseNotes={profile?.settings?.exerciseNotes}
            subtitle={plan.name}
            collapsible
            defaultExpanded={false}
            badge={
              previewDay.id === suggested?.id && previewDay.rotation
                ? { label: 'próximo da rotação', tone: 'emerald' }
                : previewDay.rotation
                  ? { label: 'rotação', tone: 'sky' }
                  : { label: 'avulso', tone: 'zinc' }
            }
            action={
              mine ? (
                <div className="space-y-2">
                  <Button variant="primary" size="lg" className="w-full" onClick={() => void start(plan, previewDay)}>
                    Começar {previewDay.name}
                  </Button>
                  <div className="flex gap-2">
                    <Button size="sm" className="flex-1 whitespace-nowrap" onClick={() => nav(`/fichas/${plan.id}/ver`)}>
                      Ficha completa
                    </Button>
                    <Button size="sm" variant="ghost" className="flex-1 whitespace-nowrap" onClick={() => void start(null, null)}>
                      + Treino livre
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Button className="flex-1" onClick={() => nav(`/fichas/${plan.id}/ver`)}>Ficha completa</Button>
                  <Button className="flex-1" onClick={() => nav(`/fichas/${plan.id}`)}>Editar ficha</Button>
                </div>
              )
            }
          />
        </div>
      )}

      {mine && active && plan && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm font-semibold text-zinc-500">
            <span>Ou trocar para outro treino</span>
            <Link to={`/fichas/${plan.id}/ver`} className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              Ver ficha
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {rotationDays
              .filter((d) => d.id !== active.day_id)
              .map((d) => (
                <Button key={d.id} size="sm" onClick={() => void start(plan, d)}>{d.name}</Button>
              ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {extraDays
              .filter((d) => d.id !== active.day_id)
              .map((d) => (
                <Button
                  key={d.id}
                  size="sm"
                  variant="ghost"
                  className="border border-dashed border-zinc-300 dark:border-zinc-700"
                  onClick={() => void start(plan, d)}
                >
                  {d.name}
                </Button>
              ))}
            <Button size="sm" variant="ghost" onClick={() => void start(null, null)}>+ Treino livre</Button>
          </div>
        </div>
      )}

      {mine && profile?.settings?.coachNote?.trim() && (
        <Card className="border-sky-300 bg-sky-50 dark:border-sky-500/30 dark:bg-sky-500/10">
          <div className="text-sm font-semibold text-sky-700 dark:text-sky-400">Orientações</div>
          <p className="mt-1 whitespace-pre-line text-sm">{profile.settings.coachNote.trim()}</p>
        </Card>
      )}

      {mine && profile?.notes && (
        <Card className="border-amber-300 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10">
          <div className="text-sm font-semibold text-amber-700 dark:text-amber-400">Restrições e observações</div>
          <p className="mt-1 whitespace-pre-line text-sm">{profile.notes}</p>
        </Card>
      )}

      {!mine && profile && (
        <Card className="space-y-3 border-sky-300/70 bg-sky-50/50 dark:border-sky-500/30 dark:bg-sky-500/5">
          <div className="font-bold">Textos pessoais de {name || 'aluno'}</div>
          <label className="block">
            <Label>Orientações para o Início</Label>
            <LazyInput
              multiline
              value={profile.settings?.coachNote ?? ''}
              placeholder="Recado, foco da fase, metas ou lembretes para aparecer no Início do aluno…"
              onCommit={(v) =>
                mutate('profiles', viewing, (cur) => ({
                  ...cur,
                  settings: { ...cur.settings, coachNote: v.trim() || undefined },
                }))
              }
            />
          </label>
          <label className="block">
            <Label>Restrições e observações</Label>
            <LazyInput
              multiline
              value={profile.notes}
              placeholder="Ex.: dor no joelho, evitar barra reta, cuidados específicos…"
              onCommit={(v) =>
                mutate('profiles', viewing, (cur) => ({
                  ...cur,
                  notes: v.trim(),
                }))
              }
            />
          </label>
          <p className="text-xs text-zinc-500">Salvo no perfil do aluno — aparece na tela inicial dele.</p>
        </Card>
      )}

      <div className="flex items-center justify-between pt-2">
        <h2 className="font-bold">Últimos treinos</h2>
        <span className="text-sm text-zinc-500">
          Esta semana:{' '}
          <b className={thisWeek >= weeklyGoal ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-900 dark:text-zinc-100'}>
            {thisWeek} / {weeklyGoal}
          </b>
        </span>
      </div>
      {done.length === 0 && <p className="text-sm text-zinc-500">Nenhum treino finalizado ainda.</p>}
      {done.slice(0, 4).map((s) => (
        <Link key={s.id} to={`/historico/${s.id}`} className="block">
          <Card className="flex items-center justify-between py-3">
            <div>
              <div className="font-semibold">{s.day_name}</div>
              <div className="text-sm text-zinc-500">{fmtDate(s.started_at)}</div>
            </div>
            <div className="text-right text-sm text-zinc-500">
              {s.entries.length} exercício{s.entries.length === 1 ? '' : 's'}
              {durationMin(s) != null && <div>{durationMin(s)} min</div>}
            </div>
          </Card>
        </Link>
      ))}
      {done.length > 4 && (
        <Link to="/historico" className="block text-center text-sm font-semibold text-emerald-600 dark:text-emerald-400">Ver histórico completo</Link>
      )}
    </Page>
  )
}

function NamePrompt() {
  const { me } = useAuth()
  const profile = useProfile(me)
  const [name, setName] = useState('')
  if (!profile) return null
  return (
    <Card>
      <form className="space-y-2" onSubmit={(e) => (e.preventDefault(), name.trim() && void save('profiles', { ...profile, name: name.trim() }))}>
        <div className="font-semibold">Como podemos te chamar?</div>
        <div className="flex gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Seu nome" />
          <Button variant="primary">Salvar</Button>
        </div>
      </form>
    </Card>
  )
}
