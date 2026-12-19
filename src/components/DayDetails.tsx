import type { ReactNode } from 'react'
import { isAssistedExercise } from '../data/exercises'
import type { Day, Exercise, Session } from '../lib/db'
import { exName } from '../lib/hooks'
import { fmtSec, fmtSet, fmtShortDate, lastEntryFor, shouldIncrease, workingSets } from '../lib/workout'
import { Badge, Card } from './ui'

export function estimateDayMinutes(day: Day): number {
  const totalSec = day.slots.reduce((a, sl) => a + sl.sets * (sl.rest + 45), 0)
  return Math.max(10, Math.round(totalSec / 60))
}

export function DayDetails({
  day,
  exMap,
  doneSessions,
  badge,
  subtitle,
  action,
}: {
  day: Day
  exMap: Map<string, Exercise>
  doneSessions: Session[]
  badge?: { label: string; tone?: 'emerald' | 'zinc' | 'sky' | 'amber' }
  subtitle?: string
  action?: ReactNode
}) {
  const totalSets = day.slots.reduce((a, sl) => a + sl.sets, 0)
  const estMin = estimateDayMinutes(day)
  const muscles = [...new Set(day.slots.map((sl) => (sl.options[0] ? exMap.get(sl.options[0])?.muscle : undefined)).filter(Boolean) as string[])]

  return (
    <Card className="space-y-4">
      <div className="space-y-2">
        {(subtitle || badge) && (
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-zinc-500">{subtitle}</span>
            {badge && <Badge tone={badge.tone ?? 'emerald'}>{badge.label}</Badge>}
          </div>
        )}
        <div>
          <h3 className="text-2xl font-bold leading-tight">{day.name}</h3>
          <div className="mt-1 text-xs font-medium text-zinc-500">
            {day.slots.length} exercício{day.slots.length === 1 ? '' : 's'} · {totalSets} série{totalSets === 1 ? '' : 's'} · ~{estMin} min
          </div>
        </div>
        {muscles.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {muscles.map((m) => (
              <span
                key={m}
                className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
              >
                {m}
              </span>
            ))}
          </div>
        )}
      </div>

      {day.slots.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-center text-sm text-zinc-500 dark:border-zinc-800">
          Nenhum exercício neste dia ainda.
        </p>
      ) : (
        <ol className="space-y-2.5">
          {day.slots.map((sl, i) => {
            const mainId = sl.options[0]
            const mainName = mainId ? exName(exMap, mainId) : sl.label || 'Sem exercício'
            const muscle = mainId ? exMap.get(mainId)?.muscle : undefined
            const assisted = mainId ? isAssistedExercise(mainId) : false
            const swaps = sl.options.slice(1).map((id) => exName(exMap, id))
            const last = mainId ? lastEntryFor(doneSessions, mainId) : null
            const up = last ? shouldIncrease(last.entry, sl.reps) : false

            return (
              <li
                key={sl.id}
                className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/50"
              >
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-zinc-200/80 text-xs font-bold tabular-nums text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold leading-snug">{mainName}</span>
                      {sl.heavy && <Badge tone="amber">pesado</Badge>}
                      {up && <Badge tone="emerald">{assisted ? '↓ reduzir ajuda' : '↑ subir carga'}</Badge>}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                      <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                        {sl.sets} × {sl.reps}
                      </span>
                      <span className="text-zinc-400">·</span>
                      <span className="tabular-nums">descanso {fmtSec(sl.rest)}</span>
                      {muscle && (
                        <>
                          <span className="text-zinc-400">·</span>
                          <span className="text-[11px] text-zinc-500">{muscle}</span>
                        </>
                      )}
                    </div>

                    {last && (
                      <div className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg bg-white px-2 py-1 text-[11px] text-zinc-600 ring-1 ring-zinc-200/70 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-800">
                        <span className="text-zinc-400">Última ({fmtShortDate(last.session.started_at)}):</span>
                        <span className="font-medium tabular-nums">{workingSets(last.entry).map(fmtSet).join(' · ')}</span>
                      </div>
                    )}

                    {assisted && (
                      <div className="text-[11px] text-sky-600 dark:text-sky-400">
                        Contrapeso de ajuda (menor = mais difícil)
                      </div>
                    )}

                    {swaps.length > 0 && (
                      <div className="text-xs leading-relaxed text-zinc-500">
                        <span className="font-medium text-zinc-600 dark:text-zinc-400">Trocas:</span> {swaps.join(' · ')}
                      </div>
                    )}

                    {sl.note && (
                      <div className="text-xs leading-relaxed text-zinc-500">
                        📝 {sl.note}
                      </div>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      )}

      {action && <div className="pt-1">{action}</div>}
    </Card>
  )
}
