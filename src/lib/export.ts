import { GLOBAL_EXERCISES } from '../data/exercises'
import { db, type Exercise, type Plan, type Profile, type Session } from './db'
import { toMs } from './time'
import { durationMin, fmtDate, fmtSec, fmtSet, weekStart } from './workout'

export function buildExerciseMap(custom: Exercise[]): Map<string, Exercise> {
  const map = new Map<string, Exercise>()
  for (const e of GLOBAL_EXERCISES) map.set(e.id, e)
  for (const e of custom) if (!e.deleted) map.set(e.id, e)
  return map
}

function resolveName(map: Map<string, Exercise>, id: string): string {
  return map.get(id)?.name ?? id
}

function escapeCell(s: string): string {
  return s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim()
}

function todayStamp(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function slugFile(s: string): string {
  return (
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'ficha'
  )
}

export type OwnerSnapshot = {
  profile: Profile | undefined
  plans: Plan[]
  sessions: Session[]
  customExercises: Exercise[]
  exMap: Map<string, Exercise>
  stats: { thisWeek: number; last7Days: number; totalDone: number }
}

export async function loadOwnerSnapshot(ownerId: string): Promise<OwnerSnapshot> {
  const [profile, allPlans, allSessions, allExercises] = await Promise.all([
    db.profiles.get(ownerId),
    db.plans.where('owner_id').equals(ownerId).filter((p) => !p.deleted).toArray(),
    db.sessions.where('owner_id').equals(ownerId).filter((s) => !s.deleted && s.status === 'done').toArray(),
    db.exercises.filter((e) => !e.deleted).toArray(),
  ])
  const plans = allPlans.sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name))
  const sessions = allSessions.sort((a, b) => toMs(b.started_at) - toMs(a.started_at))
  const exMap = buildExerciseMap(allExercises)

  const referencedIds = new Set<string>()
  for (const p of plans) for (const d of p.days) for (const sl of d.slots) for (const id of sl.options) referencedIds.add(id)
  for (const s of sessions) for (const e of s.entries) referencedIds.add(e.exerciseId)
  const customExercises = allExercises.filter((e) => e.owner_id === ownerId || referencedIds.has(e.id))

  const ws = weekStart()
  const sevenDaysAgo = new Date(Date.now() - 7 * 86_400_000)
  const thisWeek = sessions.filter((s) => new Date(s.started_at) >= ws).length
  const last7Days = sessions.filter((s) => new Date(s.started_at) >= sevenDaysAgo).length

  return {
    profile,
    plans,
    sessions,
    customExercises,
    exMap,
    stats: { thisWeek, last7Days, totalDone: sessions.length },
  }
}

export function formatPlanMarkdown(
  plan: Plan,
  exMap: Map<string, Exercise>,
  opts?: { ownerName?: string; notes?: string; headingLevel?: 1 | 2 },
): string {
  const h1 = opts?.headingLevel === 2 ? '##' : '#'
  const h2 = opts?.headingLevel === 2 ? '###' : '##'
  const lines: string[] = []

  lines.push(`${h1} ${plan.name}${plan.active ? ' (ativa)' : ''}`)
  if (opts?.headingLevel !== 2) {
    const meta = [`Exportado em ${new Date().toLocaleDateString('pt-BR')}`]
    if (opts?.ownerName) meta.unshift(`Aluno: ${opts.ownerName}`)
    lines.push('', `> ${meta.join(' · ')}`)
  }

  if (opts?.notes?.trim()) {
    lines.push('', `${h2} Restrições e observações`, '', opts.notes.trim())
  }

  for (const day of plan.days) {
    lines.push('', `${h2} ${day.name} (${day.rotation ? 'rotação' : 'avulso'})`, '')
    if (!day.slots.length) {
      lines.push('_Sem exercícios._')
      continue
    }
    lines.push('| # | Exercício | Séries × reps | Descanso | Trocas | Observação |')
    lines.push('|---|---|---|---|---|---|')
    day.slots.forEach((slot, i) => {
      const main = slot.options[0] ? resolveName(exMap, slot.options[0]) : slot.label || 'Sem exercício'
      const swaps = slot.options.slice(1).map((id) => resolveName(exMap, id))
      const mainCell = `${escapeCell(main)}${slot.heavy ? ' **(pesado)**' : ''}`
      const repsCell = `${slot.sets} × ${escapeCell(slot.reps)}`
      const restCell = fmtSec(slot.rest)
      const swapsCell = swaps.length ? escapeCell(swaps.join('; ')) : '—'
      const noteCell = slot.note ? escapeCell(slot.note) : '—'
      lines.push(`| ${i + 1} | ${mainCell} | ${repsCell} | ${restCell} | ${swapsCell} | ${noteCell} |`)
    })
  }

  return lines.join('\n') + '\n'
}

export function formatHistoryMarkdown(
  sessions: Session[],
  exMap: Map<string, Exercise>,
  opts?: { ownerName?: string; limit?: number; includeHeader?: boolean },
): string {
  const lines: string[] = []
  const ws = weekStart()
  const sevenDaysAgo = new Date(Date.now() - 7 * 86_400_000)
  const thisWeek = sessions.filter((s) => new Date(s.started_at) >= ws).length
  const last7Days = sessions.filter((s) => new Date(s.started_at) >= sevenDaysAgo).length

  if (opts?.includeHeader !== false) {
    lines.push(`# Histórico de treinos${opts?.ownerName ? ` — ${opts.ownerName}` : ''}`)
    lines.push('', `> Exportado em ${new Date().toLocaleDateString('pt-BR')}`)
  }

  lines.push(
    '',
    `- **Treinos nesta semana (desde seg.):** ${thisWeek}`,
    `- **Treinos nos últimos 7 dias:** ${last7Days}`,
    `- **Total registrado:** ${sessions.length}`,
  )

  const list = opts?.limit ? sessions.slice(0, opts.limit) : sessions
  if (!list.length) {
    lines.push('', '_Nenhum treino finalizado ainda._')
    return lines.join('\n') + '\n'
  }

  for (const s of list) {
    const dur = durationMin(s)
    lines.push('', `## ${fmtDate(s.started_at)} — ${s.day_name}${dur != null ? ` (${dur} min)` : ''}`, '')
    if (s.entries.length) {
      lines.push('| Exercício | Séries feitas (kg × reps) | Descanso |')
      lines.push('|---|---|---|')
      for (const e of s.entries) {
        const name = `${escapeCell(resolveName(exMap, e.exerciseId))}${e.heavy ? ' *(pesado)*' : ''}`
        const sets = e.sets
          .filter((x) => x.kg != null || x.reps != null)
          .map((x) => `${x.w ? 'aquec. ' : ''}${fmtSet(x)}`)
        lines.push(`| ${name} | ${sets.length ? sets.join(', ') : '—'} | ${fmtSec(e.rest)} |`)
      }
    }
    if (s.cardio) {
      const mins = s.cardio.minutes != null ? ` — ${s.cardio.minutes} min` : ''
      const note = s.cardio.note ? ` (${s.cardio.note})` : ''
      lines.push('', `- **Cardio:** ${s.cardio.kind}${mins}${note}`)
    }
    if (s.notes.trim()) {
      lines.push(`- **Observações:** ${s.notes.trim().replace(/\r?\n/g, ' ')}`)
    }
  }

  if (opts?.limit && sessions.length > opts.limit) {
    lines.push('', `_Mostrando os ${opts.limit} treinos mais recentes de ${sessions.length} no total._`)
  }

  return lines.join('\n') + '\n'
}

export async function buildFullMarkdown(ownerId: string, opts?: { sessionLimit?: number }): Promise<string> {
  const snap = await loadOwnerSnapshot(ownerId)
  const ownerName = snap.profile?.name || snap.profile?.email || ''
  const lines: string[] = []

  lines.push(`# Ficha de Treino${ownerName ? ` — ${ownerName}` : ''}`)
  lines.push('', `> Exportado em ${new Date().toLocaleDateString('pt-BR')} · Semana atual: ${snap.stats.thisWeek} treino(s) · Últimos 7 dias: ${snap.stats.last7Days} · Total: ${snap.stats.totalDone}`)

  if (snap.profile?.settings?.coachNote?.trim()) {
    lines.push('', '## Orientações', '', snap.profile.settings.coachNote.trim())
  }

  if (snap.profile?.notes?.trim()) {
    lines.push('', '## Restrições e observações', '', snap.profile.notes.trim())
  }

  if (snap.plans.length) {
    for (const plan of snap.plans) {
      lines.push('', formatPlanMarkdown(plan, snap.exMap, { headingLevel: 2 }).trimEnd())
    }
  } else {
    lines.push('', '## Fichas', '', '_Nenhuma ficha cadastrada._')
  }

  lines.push('', '## Histórico de treinos')
  lines.push(formatHistoryMarkdown(snap.sessions, snap.exMap, { includeHeader: false, limit: opts?.sessionLimit }).trimEnd())

  return lines.join('\n') + '\n'
}

export async function buildBackupJson(ownerId: string): Promise<string> {
  const snap = await loadOwnerSnapshot(ownerId)
  const activePlan = snap.plans.find((p) => p.active) ?? snap.plans[0]

  const referencedIds = new Set<string>()
  for (const p of snap.plans) for (const d of p.days) for (const sl of d.slots) for (const id of sl.options) referencedIds.add(id)
  for (const s of snap.sessions) for (const e of s.entries) referencedIds.add(e.exerciseId)

  const exerciseCatalog: Record<string, { name: string; muscle: string }> = {}
  for (const id of referencedIds) {
    const found = snap.exMap.get(id)
    if (found) exerciseCatalog[id] = { name: found.name, muscle: found.muscle }
  }

  const payload = {
    exportedAt: new Date().toISOString(),
    summary: {
      ownerId,
      ownerName: snap.profile?.name ?? '',
      email: snap.profile?.email ?? '',
      activePlanName: activePlan?.name ?? null,
      ...snap.stats,
    },
    profile: snap.profile ?? null,
    plans: snap.plans.map((p) => ({
      ...p,
      days: p.days.map((d) => ({
        ...d,
        slots: d.slots.map((sl) => ({
          ...sl,
          optionNames: sl.options.map((id) => resolveName(snap.exMap, id)),
        })),
      })),
    })),
    sessions: snap.sessions.map((s) => ({
      ...s,
      entries: s.entries.map((e) => ({
        ...e,
        exerciseName: resolveName(snap.exMap, e.exerciseId),
      })),
    })),
    exercises: snap.customExercises,
    exerciseCatalog,
  }

  return JSON.stringify(payload, null, 2)
}

export function downloadText(filename: string, content: string, mime = 'text/markdown;charset=utf-8') {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(ta)
      return ok
    } catch {
      return false
    }
  }
}

export function planExportFilename(planName: string): string {
  return `${slugFile(planName)}-${todayStamp()}.md`
}

export function fullExportFilename(ext: 'md' | 'json'): string {
  return `ficha-treino-${todayStamp()}.${ext}`
}

export function historyExportFilename(): string {
  return `treinos-${todayStamp()}.md`
}
