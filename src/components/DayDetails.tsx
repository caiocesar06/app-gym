import { useEffect, useState, type ReactNode } from 'react'
import { isAssistedExercise } from '../data/exercises'
import { getExerciseGuide } from '../data/exerciseGuides'
import type { Day, Exercise, Session } from '../lib/db'
import { exName } from '../lib/hooks'
import { fmtSec, fmtSet, fmtShortDate, lastEntryFor, shouldIncrease, workingSets } from '../lib/workout'
import { Badge, Card, cx, Icons } from './ui'

export function estimateDayMinutes(day: Day): number {
  const totalSec = day.slots.reduce((a, sl) => a + sl.sets * (sl.rest + 45), 0)
  return Math.max(10, Math.round(totalSec / 60))
}

export function DayDetails({
  day,
  exMap,
  doneSessions,
  exerciseNotes,
  badge,
  subtitle,
  action,
  defaultExpanded = true,
  collapsible = false,
}: {
  day: Day
  exMap: Map<string, Exercise>
  doneSessions: Session[]
  exerciseNotes?: Record<string, string>
  badge?: { label: string; tone?: 'emerald' | 'zinc' | 'sky' | 'amber' }
  subtitle?: string
  action?: ReactNode
  defaultExpanded?: boolean
  collapsible?: boolean
}) {
  const [expanded, setExpanded] = useState(defaultExpanded)
  const [previewOptionBySlot, setPreviewOptionBySlot] = useState<Record<string, string>>({})

  // Ao trocar de dia, limpa seleções de prévia de troca e respeita o padrão do card.
  useEffect(() => {
    setPreviewOptionBySlot({})
  }, [day.id])

  const totalSets = day.slots.reduce((a, sl) => a + sl.sets, 0)
  const estMin = estimateDayMinutes(day)
  const muscles = [...new Set(day.slots.map((sl) => (sl.options[0] ? exMap.get(sl.options[0])?.muscle : undefined)).filter(Boolean) as string[])]

  return (
    <Card className="space-y-3.5">
      <div className="space-y-2">
        {(subtitle || badge) && (
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-zinc-500">{subtitle}</span>
            {badge && <Badge tone={badge.tone ?? 'emerald'}>{badge.label}</Badge>}
          </div>
        )}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-2xl font-bold leading-tight">{day.name}</h3>
            <div className="mt-1 text-xs font-medium text-zinc-500">
              {day.slots.length} exercício{day.slots.length === 1 ? '' : 's'} · {totalSets} série{totalSets === 1 ? '' : 's'} · ~{estMin} min
            </div>
          </div>
          {collapsible && day.slots.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 active:bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <span>{expanded ? 'Ocultar detalhes' : 'Ver detalhes'}</span>
              <span className="text-zinc-400">{expanded ? Icons.up : Icons.down}</span>
            </button>
          )}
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
      ) : !expanded ? (
        /* ---------- Modo compacto ---------- */
        <ol className="divide-y divide-zinc-100 rounded-xl border border-zinc-200/80 bg-zinc-50/50 dark:divide-zinc-800/80 dark:border-zinc-800 dark:bg-zinc-950/40">
          {day.slots.map((sl, i) => {
            const mainId = sl.options[0]
            const mainName = mainId ? exName(exMap, mainId) : sl.label || 'Sem exercício'
            const muscle = mainId ? exMap.get(mainId)?.muscle : undefined
            const guide = mainId ? getExerciseGuide(mainId, muscle) : null
            return (
              <li key={sl.id} className="flex items-center gap-2.5 px-3 py-2">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md bg-zinc-200/80 text-[11px] font-bold tabular-nums text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-medium">{mainName}</span>
                    {sl.heavy && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" title="Exercício pesado" />}
                  </div>
                  {guide?.target && <div className="truncate text-[11px] text-zinc-500">{guide.target}</div>}
                </div>
                <span className="shrink-0 text-xs font-semibold tabular-nums text-zinc-500">
                  {sl.sets}×{sl.reps}
                </span>
              </li>
            )
          })}
        </ol>
      ) : (
        /* ---------- Modo detalhado ---------- */
        <ol className="space-y-2.5">
          {day.slots.map((sl, i) => {
            const defaultId = sl.options[0]
            const picked = previewOptionBySlot[sl.id]
            const shownId = picked && sl.options.includes(picked) ? picked : defaultId
            const isAlt = shownId !== defaultId
            const shownName = shownId ? exName(exMap, shownId) : sl.label || 'Sem exercício'
            const muscle = shownId ? exMap.get(shownId)?.muscle : undefined
            const guide = shownId ? getExerciseGuide(shownId, muscle) : null
            const assisted = shownId ? isAssistedExercise(shownId) : false
            const last = shownId ? lastEntryFor(doneSessions, shownId) : null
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
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold leading-snug">{shownName}</span>
                        {isAlt && <Badge tone="sky">troca</Badge>}
                        {sl.heavy && <Badge tone="amber">pesado</Badge>}
                        {up && <Badge tone="emerald">{assisted ? '↓ reduzir ajuda' : '↑ subir carga'}</Badge>}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                        <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                          {sl.sets} × {sl.reps}
                        </span>
                        <span className="text-zinc-400">·</span>
                        <span className="tabular-nums">descanso {fmtSec(sl.rest)}</span>
                      </div>
                    </div>

                    {guide && (
                      <div className="space-y-1.5 rounded-lg border border-zinc-200/70 bg-white/80 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/70">
                        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-xs">
                          <span className="inline-flex items-center rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            Alvo: {guide.target}
                          </span>
                          {guide.secondary && (
                            <span className="text-[11px] text-zinc-500">· Sec.: {guide.secondary}</span>
                          )}
                        </div>
                        {guide.how && (
                          <p className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                            {guide.how}
                          </p>
                        )}
                        {guide.tip && (
                          <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                            <b className="font-semibold text-zinc-600 dark:text-zinc-300">Dica:</b> {guide.tip}
                          </p>
                        )}
                      </div>
                    )}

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

                    {sl.note && (
                      <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-2 text-xs leading-relaxed text-amber-900 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-200">
                        <span className="font-semibold">🎯 Próximo passo:</span> {sl.note}
                      </div>
                    )}

                    {shownId && exerciseNotes?.[shownId]?.trim() && (
                      <div className="rounded-lg border border-sky-500/25 bg-sky-500/10 px-2.5 py-2 text-xs leading-relaxed text-sky-900 dark:border-sky-400/25 dark:bg-sky-400/10 dark:text-sky-200">
                        <span className="font-semibold">Nota pessoal:</span> {exerciseNotes[shownId].trim()}
                      </div>
                    )}

                    {sl.options.length > 1 && (
                      <div className="space-y-1 pt-0.5">
                        <div className="text-[11px] font-medium text-zinc-500">
                          Aparelho cheio? Toque para ver a troca:
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {sl.options.map((optId, idx) => {
                            const activeOpt = optId === shownId
                            return (
                              <button
                                key={optId}
                                type="button"
                                onClick={() =>
                                  setPreviewOptionBySlot((cur) => ({
                                    ...cur,
                                    [sl.id]: optId,
                                  }))
                                }
                                className={cx(
                                  'rounded-full px-2.5 py-1 text-[11px] font-medium transition',
                                  activeOpt
                                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-zinc-950'
                                    : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800',
                                )}
                              >
                                {idx === 0 ? `1ª · ${exName(exMap, optId)}` : exName(exMap, optId)}
                              </button>
                            )
                          })}
                        </div>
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
