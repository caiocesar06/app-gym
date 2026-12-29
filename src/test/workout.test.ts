import { describe, expect, it } from 'vitest'
import type { Entry, Exercise, Plan, Session } from '../lib/db'
import {
  cleanEntries,
  defaultRest,
  durationMin,
  e1rm,
  entryStats,
  fmtKg,
  fmtSec,
  fmtSet,
  lastEntryFor,
  newSession,
  nextDay,
  parseRepRange,
  shiftSessionDate,
  shouldIncrease,
  weeklyMuscleSets,
  workingSets,
} from '../lib/workout'

function makeSession(overrides: Partial<Session>): Session {
  return {
    id: overrides.id ?? 's-1',
    owner_id: overrides.owner_id ?? 'u-1',
    plan_id: overrides.plan_id ?? 'p-1',
    day_id: overrides.day_id ?? 'd-1',
    day_name: overrides.day_name ?? 'Dia A',
    status: overrides.status ?? 'done',
    started_at: overrides.started_at ?? '2026-12-28T12:00:00Z',
    finished_at: 'finished_at' in overrides ? (overrides.finished_at ?? null) : '2026-12-28T13:00:00Z',
    entries: overrides.entries ?? [],
    cardio: overrides.cardio ?? null,
    notes: overrides.notes ?? '',
    updated_at: overrides.updated_at ?? '2026-12-28T13:00:00Z',
    deleted: overrides.deleted ?? false,
  }
}

describe('lógica de treino', () => {
  it('filtra séries válidas e calcula 1RM / volume ignorando aquecimento e vazias', () => {
    const entry: Entry = {
      id: 'e-1',
      slotId: null,
      exerciseId: 'g-supino-maquina',
      heavy: true,
      restTarget: 120,
      rest: null,
      sets: [
        { kg: 40, reps: 10, w: true, done: true },
        { kg: 80, reps: 10, done: true },
        { kg: 80, reps: 8, done: true },
        { kg: 80, reps: null },
        { kg: null, reps: 10 },
        { kg: 80, reps: 0 },
      ],
    }

    expect(workingSets(entry)).toHaveLength(2)
    expect(e1rm(100, 1)).toBe(100)
    expect(e1rm(80, 10)).toBeCloseTo(80 * (1 + 10 / 30), 5)

    const stats = entryStats(entry)
    expect(stats).not.toBeNull()
    expect(stats!.topKg).toBe(80)
    expect(stats!.sets).toBe(2)
    expect(stats!.volume).toBe(80 * 10 + 80 * 8)
    expect(stats!.best1rm).toBeCloseTo(e1rm(80, 10), 5)
  })

  it('shouldIncrease funciona para exercício normal e assistido (graviton)', () => {
    const normalReady: Entry = {
      id: 'e-1',
      slotId: null,
      exerciseId: 'g-supino-maquina',
      heavy: true,
      restTarget: 120,
      rest: null,
      targetSets: 3,
      sets: [
        { kg: 60, reps: 12 },
        { kg: 60, reps: 12 },
        { kg: 60, reps: 13 },
      ],
    }
    expect(shouldIncrease(normalReady, '8-12')).toBe(true)

    const normalNotReady: Entry = {
      ...normalReady,
      sets: [
        { kg: 60, reps: 12 },
        { kg: 60, reps: 10 },
      ],
    }
    expect(shouldIncrease(normalNotReady, '8-12')).toBe(false)

    // No graviton, a referência de dificuldade é o MENOR contrapeso de ajuda.
    const assistedReady: Entry = {
      id: 'e-2',
      slotId: null,
      exerciseId: 'g-barra-fixa-assistida',
      heavy: false,
      restTarget: 90,
      rest: null,
      targetSets: 2,
      sets: [
        { kg: 20, reps: 12 },
        { kg: 20, reps: 12 },
      ],
    }
    expect(shouldIncrease(assistedReady, '8-12')).toBe(true)

    const assistedMixed: Entry = {
      ...assistedReady,
      sets: [
        { kg: 20, reps: 12 },
        { kg: 25, reps: 12 },
      ],
    }
    expect(shouldIncrease(assistedMixed, '8-12')).toBe(false)
  })

  it('nextDay avança rotação circular e ignora dias avulsos e outras fichas', () => {
    const plan: Plan = {
      id: 'p-1',
      owner_id: 'u-1',
      name: 'Teste',
      active: true,
      updated_at: '2026-12-01T00:00:00Z',
      deleted: false,
      days: [
        { id: 'd-a', name: 'A', rotation: true, slots: [{ id: 's-1', label: 'A', options: ['g-supino-maquina'], heavy: true, rest: 120, sets: 3, reps: '8-12' }] },
        { id: 'd-b', name: 'B', rotation: true, slots: [{ id: 's-2', label: 'B', options: ['g-puxada-frontal'], heavy: true, rest: 120, sets: 3, reps: '8-12' }] },
        { id: 'd-extra', name: 'Extra', rotation: false, slots: [{ id: 's-3', label: 'E', options: ['g-rosca-martelo'], heavy: false, rest: 90, sets: 2, reps: '10-12' }] },
      ],
    }

    expect(nextDay(plan, [])?.id).toBe('d-a')

    const done: Session[] = [
      makeSession({ id: 's-extra', plan_id: 'p-1', day_id: 'd-extra', started_at: '2026-12-29T12:00:00Z' }),
      makeSession({ id: 's-other', plan_id: 'p-outro', day_id: 'd-a', started_at: '2026-12-28T12:00:00Z' }),
      makeSession({ id: 's-last-b', plan_id: 'p-1', day_id: 'd-b', started_at: '2026-12-27T12:00:00Z' }),
    ]
    expect(nextDay(plan, done)?.id).toBe('d-a')

    const afterA = [makeSession({ id: 's-a', plan_id: 'p-1', day_id: 'd-a', started_at: '2026-12-29T12:00:00Z' })]
    expect(nextDay(plan, afterA)?.id).toBe('d-b')
  })

  it('newSession lembra última troca válida, faz fallback se removida e preserva metadados', () => {
    const plan: Plan = {
      id: 'p-1',
      owner_id: 'u-1',
      name: 'Teste',
      active: true,
      updated_at: '2026-12-01T00:00:00Z',
      deleted: false,
      days: [
        {
          id: 'd-1',
          name: 'Push',
          rotation: true,
          slots: [
            {
              id: 'slot-1',
              label: 'Peito',
              options: ['g-supino-maquina', 'g-supino-reto-com-halteres'],
              heavy: true,
              rest: 120,
              sets: 3,
              reps: '6-10',
              note: 'Banco ajustado',
            },
            {
              id: 'slot-2',
              label: 'Tríceps',
              options: ['g-triceps-na-polia-corda'],
              heavy: false,
              rest: 90,
              sets: 2,
              reps: '12-15',
            },
          ],
        },
      ],
    }

    const done: Session[] = [
      makeSession({
        id: 'prev',
        entries: [
          {
            id: 'e-1',
            slotId: 'slot-1',
            exerciseId: 'g-supino-reto-com-halteres',
            heavy: true,
            restTarget: 120,
            rest: 120,
            sets: [{ kg: 24, reps: 10 }],
          },
          {
            id: 'e-2',
            slotId: 'slot-2',
            exerciseId: 'g-triceps-removido',
            heavy: false,
            restTarget: 90,
            rest: 90,
            sets: [{ kg: 30, reps: 12 }],
          },
        ],
      }),
    ]

    const session = newSession('u-1', plan, plan.days[0], done)
    expect(session.entries).toHaveLength(2)
    expect(session.entries[0].exerciseId).toBe('g-supino-reto-com-halteres')
    expect(session.entries[0].heavy).toBe(true)
    expect(session.entries[0].restTarget).toBe(120)
    expect(session.entries[0].note).toBe('Banco ajustado')
    expect(session.entries[0].sets).toHaveLength(3)
    expect(session.entries[0].sets.every((s) => typeof s.id === 'string' && s.id.length > 0)).toBe(true)
    expect(session.entries[1].exerciseId).toBe('g-triceps-na-polia-corda')
  })

  it('shiftSessionDate preserva segundos/ms e ignora datas inválidas', () => {
    const base = makeSession({
      started_at: '2026-12-20T14:30:45.123Z',
      finished_at: '2026-12-20T15:30:45.123Z',
    })
    const moved = shiftSessionDate(base, '2026-12-25')
    expect(new Date(moved.started_at).getSeconds()).toBe(45)
    expect(new Date(moved.started_at).getMilliseconds()).toBe(123)
    expect(new Date(moved.finished_at!).getTime() - new Date(moved.started_at).getTime()).toBe(3600_000)

    expect(shiftSessionDate(base, 'invalid')).toEqual(base)
    expect(shiftSessionDate(base, '2026-02-31')).toEqual(base)
  })

  it('lastEntryFor compara timestamps Z vs +00:00 corretamente no filtro before', () => {
    const done: Session[] = [
      makeSession({
        id: 's-exact',
        started_at: '2026-12-29T17:00:00.5+00:00',
        entries: [
          {
            id: 'e-1',
            slotId: null,
            exerciseId: 'g-supino-maquina',
            heavy: true,
            restTarget: 120,
            rest: 120,
            sets: [{ kg: 70, reps: 10 }],
          },
        ],
      }),
      makeSession({
        id: 's-older',
        started_at: '2026-12-28T17:00:00+00:00',
        entries: [
          {
            id: 'e-2',
            slotId: null,
            exerciseId: 'g-supino-maquina',
            heavy: true,
            restTarget: 120,
            rest: 120,
            sets: [{ kg: 60, reps: 10 }],
          },
        ],
      }),
    ]

    // Mesmo instante em formato Z não pode incluir s-exact.
    expect(lastEntryFor(done, 'g-supino-maquina', undefined, '2026-12-29T17:00:00.500Z')?.session.id).toBe('s-older')
    // Instante anterior exclui ambos.
    expect(lastEntryFor(done, 'g-supino-maquina', undefined, '2026-12-28T16:59:59Z')).toBeNull()
  })

  it('parseRepRange, formatadores, durationMin, defaultRest e treino livre funcionam', () => {
    expect(parseRepRange('8-12')).toEqual({ min: 8, max: 12 })
    expect(parseRepRange('8–12')).toEqual({ min: 8, max: 12 })
    expect(parseRepRange('8 a 12')).toEqual({ min: 8, max: 12 })
    expect(parseRepRange('1')).toEqual({ min: 1, max: 1 })
    expect(parseRepRange(undefined)).toBeNull()

    expect(fmtSec(90)).toBe('1:30')
    expect(fmtSec(null)).toBe('—')
    expect(fmtKg(60)).toBe('60')
    expect(fmtKg(62.5)).toBe('62,5')
    expect(fmtSet({ kg: 62.5, reps: 10 })).toBe('62,5×10')
    expect(fmtSet({ kg: null, reps: null })).toBe('–×–')

    expect(durationMin(makeSession({ started_at: '2026-12-29T10:00:00Z', finished_at: '2026-12-29T10:55:00Z' }))).toBe(55)
    expect(durationMin(makeSession({ finished_at: null }))).toBeNull()

    expect(defaultRest(true, { restHeavy: 150 })).toBe(150)
    expect(defaultRest(false, { restNormal: 75 })).toBe(75)

    const free = newSession('u-1', null, null, [])
    expect(free.day_name).toBe('Treino livre')
    expect(free.plan_id).toBeNull()
    expect(free.day_id).toBeNull()
    expect(free.status).toBe('active')
    expect(free.entries).toEqual([])
  })

  it('cleanEntries remove séries vazias e weeklyMuscleSets agrega desde a data', () => {
    const cleaned = cleanEntries([
      {
        id: 'e-1',
        slotId: null,
        exerciseId: 'g-supino-maquina',
        heavy: true,
        restTarget: 120,
        rest: null,
        sets: [
          { kg: null, reps: null },
          { kg: 50, reps: 10 },
        ],
      },
      {
        id: 'e-2',
        slotId: null,
        exerciseId: 'g-rosca-martelo',
        heavy: false,
        restTarget: 90,
        rest: null,
        sets: [{ kg: null, reps: null }],
      },
    ])
    expect(cleaned).toHaveLength(1)
    expect(cleaned[0].sets).toHaveLength(1)

    const exMap = new Map<string, Exercise>([
      ['g-supino-maquina', { id: 'g-supino-maquina', owner_id: '', name: 'Supino', muscle: 'Peito', updated_at: '', deleted: false }],
    ])
    const sessions: Session[] = [
      makeSession({ id: 'old', started_at: '2026-12-01T10:00:00Z', entries: cleaned }),
      makeSession({ id: 'new', started_at: '2026-12-28T10:00:00Z', entries: cleaned }),
    ]
    const result = weeklyMuscleSets(sessions, exMap, new Date('2026-12-25T00:00:00Z'))
    expect(result).toEqual([{ muscle: 'Peito', sets: 1 }])
  })
})
