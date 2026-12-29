import { beforeEach, describe, expect, it } from 'vitest'
import { clearLocalData, db } from '../lib/db'
import { buildBackupJson, buildFullMarkdown } from '../lib/export'
import { importJsonData } from '../lib/import'

describe('importação e exportação', () => {
  beforeEach(async () => {
    await clearLocalData()
  })

  it('faz round-trip de backup JSON sem duplicar na reimportação e exporta textos pessoais no Markdown', async () => {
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
            { id: 'sl-1', label: 'Peito', options: ['g-supino-maquina'], heavy: true, rest: 120, sets: 3, reps: '8-12' },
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
          exerciseId: 'g-supino-maquina',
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

    const md = await buildFullMarkdown(ownerId)
    expect(md).toContain('## Orientações')
    expect(md).toContain('Subir carga só após bater 12 reps limpas.')
    expect(md).toContain('## Restrições e observações')
    expect(md).toContain('Desconforto leve no ombro esquerdo')

    const json = await buildBackupJson(ownerId)
    await clearLocalData()

    const first = await importJsonData(json, 'u-2')
    expect(first.source).toBe('app-backup')
    expect(first.importedPlans).toBe(1)
    expect(first.importedSessions).toBe(1)

    const second = await importJsonData(json, 'u-2')
    expect(second.importedPlans).toBe(0)
    expect(second.importedSessions).toBe(0)
    expect(second.skippedSessions).toBe(1)
  })

  it('importa JSON legado sem gravar texto pessoal hardcoded', async () => {
    const legacy = JSON.stringify([
      {
        id: 'old-1',
        label: 'Push',
        startedAt: '2026-10-01T10:00:00Z',
        finishedAt: '2026-10-01T11:00:00Z',
        order: ['supino-maquina'],
        heavy: ['supino-maquina'],
        rest: { 'supino-maquina': 120 },
        sets: { 'supino-maquina': [{ done: true, kg: '50', reps: '10' }] },
      },
    ])

    const res = await importJsonData(legacy, 'u-1')
    expect(res.importedSessions).toBe(1)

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
