import { beforeEach, describe, expect, it } from 'vitest'
import { clearLocalData, db } from '../lib/db'
import { buildBackupJson, buildFullMarkdown, loadOwnerSnapshot } from '../lib/export'
import { importJsonData, MAX_IMPORT_BYTES } from '../lib/import'

describe('importação e exportação', () => {
  beforeEach(async () => {
    await clearLocalData()
  })

  it('faz round-trip de backup JSON sem duplicar na reimportação, remapeia IDs de outra conta e limpa campos extras', async () => {
    const ownerId = 'u-1'
    await db.profiles.put({
      id: ownerId,
      email: 'amigo@email.com',
      name: 'Lucas',
      notes: 'Desconforto leve no ombro esquerdo',
      settings: { coachNote: 'Subir carga só após bater 12 reps limpas.' },
      updated_at: '2026-12-29T10:00:00Z',
      deleted: false,
    })
    await db.exercises.bulkPut([
      { id: 'c-meu', owner_id: ownerId, name: 'Remada custom', muscle: 'Costas', updated_at: '2026-12-29T10:00:00Z', deleted: false },
      { id: 'c-outro', owner_id: 'u-terceiro', name: 'Ex de outro aluno', muscle: 'Peito', updated_at: '2026-12-29T10:00:00Z', deleted: false },
    ])
    await db.plans.put({
      id: '11111111-1111-4111-8111-111111111111',
      owner_id: ownerId,
      name: 'Ficha Upper/Lower',
      active: true,
      days: [
        {
          id: 'd-1',
          name: 'Upper',
          rotation: true,
          slots: [
            { id: 'sl-1', label: 'Costas', options: ['c-meu'], heavy: true, rest: 120, sets: 3, reps: '8-12' },
          ],
        },
      ],
      updated_at: '2026-12-29T10:00:00Z',
      deleted: false,
    })
    await db.sessions.put({
      id: '22222222-2222-4222-8222-222222222222',
      owner_id: ownerId,
      plan_id: '11111111-1111-4111-8111-111111111111',
      day_id: 'd-1',
      day_name: 'Upper',
      status: 'done',
      started_at: '2026-12-28T14:00:00Z',
      finished_at: '2026-12-28T15:00:00Z',
      entries: [
        {
          id: 'e-1',
          slotId: 'sl-1',
          exerciseId: 'c-meu',
          heavy: true,
          restTarget: 120,
          rest: 120,
          sets: [{ kg: 60, reps: 10, done: true }],
        },
      ],
      cardio: { kind: 'Esteira', minutes: 15 },
      notes: 'Ótimo treino',
      updated_at: '2026-12-28T15:00:00Z',
      deleted: false,
    })

    // loadOwnerSnapshot não vaza exercícios personalizados de terceiros não referenciados.
    const snap = await loadOwnerSnapshot(ownerId)
    expect(snap.customExercises.map((e) => e.id)).toEqual(['c-meu'])

    const md = await buildFullMarkdown(ownerId)
    expect(md).toContain('## Orientações')
    expect(md).toContain('Subir carga só após bater 12 reps limpas.')
    expect(md).toContain('## Restrições e observações')
    expect(md).toContain('Desconforto leve no ombro esquerdo')

    const json = await buildBackupJson(ownerId)
    // Injeta propriedade extra para garantir whitelist na importação.
    const parsed = JSON.parse(json)
    parsed.plans[0].evil_extra_col = 'should-be-dropped'
    parsed.sessions[0].evil_extra_col = 'should-be-dropped'
    const dirtyJson = JSON.stringify(parsed)

    // Importa em OUTRA conta (u-2): deve remapear todos os IDs para evitar colisão de PK.
    const first = await importJsonData(dirtyJson, 'u-2')
    expect(first.source).toBe('app-backup')
    expect(first.importedPlans).toBe(1)
    expect(first.importedSessions).toBe(1)
    expect(first.importedExercises).toBe(1)

    const u2Plans = await db.plans.where('owner_id').equals('u-2').toArray()
    expect(u2Plans[0].id).not.toBe('11111111-1111-4111-8111-111111111111')
    expect('evil_extra_col' in u2Plans[0]).toBe(false)

    const u2Sessions = await db.sessions.where('owner_id').equals('u-2').toArray()
    expect(u2Sessions[0].id).not.toBe('22222222-2222-4222-8222-222222222222')
    expect(u2Sessions[0].plan_id).toBe(u2Plans[0].id)
    expect(u2Sessions[0].entries[0].exerciseId).not.toBe('c-meu')
    expect(u2Sessions[0].entries[0].exerciseId).toBe(u2Plans[0].days[0].slots[0].options[0])
    expect('evil_extra_col' in u2Sessions[0]).toBe(false)

    // Reimportar o mesmo backup na mesma conta não duplica.
    const second = await importJsonData(dirtyJson, 'u-2')
    expect(second.importedPlans).toBe(0)
    expect(second.importedSessions).toBe(0)
    expect(second.skippedSessions).toBe(1)
  })

  it('rejeita registros malformados e arquivos acima de 5 MB', async () => {
    const huge = 'x'.repeat(MAX_IMPORT_BYTES + 10)
    await expect(importJsonData(huge, 'u-1')).rejects.toThrow(/5 MB/i)

    const malformed = JSON.stringify({
      plans: [{ id: 'bad-plan', days: 'not-an-array' }],
      sessions: [
        { id: 'bad-date', status: 'done', started_at: 'data-invalida', entries: [] },
        { id: 'bad-status', status: 'broken', started_at: '2026-12-28T14:00:00Z', entries: [] },
      ],
    })
    const res = await importJsonData(malformed, 'u-1')
    expect(res.importedPlans).toBe(0)
    expect(res.importedSessions).toBe(0)
    expect(res.skippedSessions).toBe(2)
  })

  it('importa JSON legado sem gravar texto pessoal e com IDs isolados por owner', async () => {
    const legacy = JSON.stringify([
      {
        id: 'old-1',
        label: 'Push',
        startedAt: '2026-10-01T10:00:00Z',
        finishedAt: '2026-10-01T11:00:00Z',
        order: ['custom-ex-xyz'],
        heavy: [],
        sets: { 'custom-ex-xyz': [{ done: true, kg: '50', reps: '10' }] },
      },
    ])

    await importJsonData(legacy, 'u-1')
    await importJsonData(legacy, 'u-2')

    const exercises = await db.exercises.toArray()
    expect(exercises).toHaveLength(2)
    expect(exercises[0].id).not.toBe(exercises[1].id)

    const sessions = await db.sessions.toArray()
    expect(sessions[0].notes).not.toMatch(/caio/i)
    expect(sessions[0].notes).toBe('Importado de backup legado.')
  })

  it('lança erro limpo em pt-BR para JSON inválido ou formato desconhecido', async () => {
    await expect(importJsonData('{invalido', 'u-1')).rejects.toThrow(/JSON inválido/i)
    await expect(importJsonData('{"foo":"bar"}', 'u-1')).rejects.toThrow(/não reconhecido/i)
    await expect(importJsonData('{"foo":"bar"}', 'u-1')).rejects.not.toThrow(/caio/i)
  })
})
