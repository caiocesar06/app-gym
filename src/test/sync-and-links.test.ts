import { beforeEach, describe, expect, it } from 'vitest'
import { clearLocalData, db, getMeta, setMeta } from '../lib/db'
import { mutate } from '../lib/repo'
import { mergeRemoteRows, reconcileLinks } from '../lib/sync'

describe('sincronização, vínculos e mutações concorrentes', () => {
  beforeEach(async () => {
    await clearLocalData()
  })

  it('reconcileLinks zera cursores quando surge novo vínculo (regressão do histórico antigo do aluno)', async () => {
    await setMeta('cursor:profiles', '2026-12-29T10:00:00Z')
    await setMeta('cursor:exercises', '2026-12-29T10:00:00Z')
    await setMeta('cursor:plans', '2026-12-29T10:00:00Z')
    await setMeta('cursor:sessions', '2026-12-29T10:00:00Z')

    const res = await reconcileLinks('coach-1', [
      { id: 'link-1', coach_id: 'coach-1', trainee_id: 'trainee-1' },
    ])

    expect(res.added).toBe(true)
    expect(res.removedPartners).toEqual([])
    expect(await getMeta('cursor:profiles')).toBeUndefined()
    expect(await getMeta('cursor:exercises')).toBeUndefined()
    expect(await getMeta('cursor:plans')).toBeUndefined()
    expect(await getMeta('cursor:sessions')).toBeUndefined()
  })

  it('reconcileLinks preserva cursores quando o conjunto de vínculos não mudou', async () => {
    const link = { id: 'link-1', coach_id: 'coach-1', trainee_id: 'trainee-1' }
    await db.links.put(link)
    await setMeta('cursor:plans', '2026-12-29T12:00:00Z')
    await setMeta('cursor:sessions', '2026-12-29T12:00:00Z')

    const res = await reconcileLinks('coach-1', [link])
    expect(res.added).toBe(false)
    expect(res.removedPartners).toEqual([])
    expect(await getMeta('cursor:plans')).toBe('2026-12-29T12:00:00Z')
    expect(await getMeta('cursor:sessions')).toBe('2026-12-29T12:00:00Z')
  })

  it('reconcileLinks remove cache e outbox órfã de ex-parceiro sem afetar meus dados', async () => {
    await db.links.put({ id: 'link-1', coach_id: 'coach-1', trainee_id: 'trainee-1' })

    await db.profiles.bulkPut([
      { id: 'coach-1', email: 'c@x.com', name: 'Coach', notes: '', settings: {}, updated_at: '2026-12-29T10:00:00Z', deleted: false },
      { id: 'trainee-1', email: 't@x.com', name: 'Aluno', notes: '', settings: {}, updated_at: '2026-12-29T10:00:00Z', deleted: false },
    ])
    await db.plans.bulkPut([
      { id: 'p-me', owner_id: 'coach-1', name: 'Minha', active: true, days: [], updated_at: '2026-12-29T10:00:00Z', deleted: false },
      { id: 'p-aluno', owner_id: 'trainee-1', name: 'Do Aluno', active: true, days: [], updated_at: '2026-12-29T10:00:00Z', deleted: false },
    ])
    await db.sessions.bulkPut([
      { id: 's-me', owner_id: 'coach-1', plan_id: 'p-me', day_id: null, day_name: 'A', status: 'done', started_at: '2026-12-29T10:00:00Z', finished_at: '2026-12-29T11:00:00Z', entries: [], cardio: null, notes: '', updated_at: '2026-12-29T11:00:00Z', deleted: false },
      { id: 's-aluno', owner_id: 'trainee-1', plan_id: 'p-aluno', day_id: null, day_name: 'B', status: 'done', started_at: '2026-12-29T10:00:00Z', finished_at: '2026-12-29T11:00:00Z', entries: [], cardio: null, notes: '', updated_at: '2026-12-29T11:00:00Z', deleted: false },
    ])
    await db.exercises.bulkPut([
      { id: 'c-me', owner_id: 'coach-1', name: 'Meu', muscle: 'Peito', updated_at: '2026-12-29T10:00:00Z', deleted: false },
      { id: 'c-aluno', owner_id: 'trainee-1', name: 'Aluno', muscle: 'Costas', updated_at: '2026-12-29T10:00:00Z', deleted: false },
    ])
    await db.outbox.bulkPut([
      { key: 'plans:p-me', table: 'plans', id: 'p-me' },
      { key: 'plans:p-aluno', table: 'plans', id: 'p-aluno' },
      { key: 'profiles:trainee-1', table: 'profiles', id: 'trainee-1' },
      { key: 'exercises:c-aluno', table: 'exercises', id: 'c-aluno' },
    ])

    const res = await reconcileLinks('coach-1', [])
    expect(res.removedPartners).toEqual(['trainee-1'])

    expect(await db.profiles.get('coach-1')).toBeDefined()
    expect(await db.profiles.get('trainee-1')).toBeUndefined()
    expect(await db.plans.get('p-me')).toBeDefined()
    expect(await db.plans.get('p-aluno')).toBeUndefined()
    expect(await db.sessions.get('s-me')).toBeDefined()
    expect(await db.sessions.get('s-aluno')).toBeUndefined()
    expect(await db.exercises.get('c-me')).toBeDefined()
    expect(await db.exercises.get('c-aluno')).toBeUndefined()
    expect(await db.outbox.get('plans:p-me')).toBeDefined()
    expect(await db.outbox.get('plans:p-aluno')).toBeUndefined()
    expect(await db.outbox.get('profiles:trainee-1')).toBeUndefined()
    expect(await db.outbox.get('exercises:c-aluno')).toBeUndefined()
  })

  it('mergeRemoteRows preserva edição local pendente mais nova e aplica remoto mais novo', async () => {
    await db.plans.put({
      id: 'p-1',
      owner_id: 'u-1',
      name: 'Versão Local Nova',
      active: true,
      days: [],
      updated_at: '2026-12-29T12:00:00Z',
      deleted: false,
    })
    await db.outbox.put({ key: 'plans:p-1', table: 'plans', id: 'p-1' })

    // Remoto mais antigo não pode sobrescrever nem limpar outbox.
    await mergeRemoteRows('plans', [
      { id: 'p-1', owner_id: 'u-1', name: 'Remoto Antigo', active: true, days: [], updated_at: '2026-12-29T11:00:00Z', deleted: false },
    ])
    expect((await db.plans.get('p-1'))?.name).toBe('Versão Local Nova')
    expect(await db.outbox.get('plans:p-1')).toBeDefined()

    // Remoto mais novo vence e limpa a outbox.
    await mergeRemoteRows('plans', [
      { id: 'p-1', owner_id: 'u-1', name: 'Remoto Novo', active: true, days: [], updated_at: '2026-12-29T13:00:00Z', deleted: false },
    ])
    expect((await db.plans.get('p-1'))?.name).toBe('Remoto Novo')
    expect(await db.outbox.get('plans:p-1')).toBeUndefined()
  })

  it('mutate serializa edições concorrentes no mesmo perfil sem perder campos', async () => {
    await db.profiles.put({
      id: 'u-1',
      email: 'a@b.com',
      name: 'Ana',
      notes: '',
      settings: {},
      updated_at: '2026-12-29T10:00:00Z',
      deleted: false,
    })

    await Promise.all([
      mutate('profiles', 'u-1', (p) => ({ ...p, notes: 'Evitar supino reto com barra' })),
      mutate('profiles', 'u-1', (p) => ({ ...p, settings: { ...p.settings, coachNote: 'Foco em cadência 3 s' } })),
    ])

    const finalProfile = await db.profiles.get('u-1')
    expect(finalProfile?.notes).toBe('Evitar supino reto com barra')
    expect(finalProfile?.settings.coachNote).toBe('Foco em cadência 3 s')
  })
})
