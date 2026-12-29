import { beforeEach, describe, expect, it } from 'vitest'
import { clearLocalData, db, getMeta, setMeta } from '../lib/db'
import { mutate } from '../lib/repo'
import { isPermanentPushError, mergeRemoteRows, pushTableRows, reconcileLinks, resetSync } from '../lib/sync'
import { toMs } from '../lib/time'

describe('sincronização, vínculos e mutações concorrentes', () => {
  beforeEach(async () => {
    await clearLocalData()
    resetSync()
  })

  it('reconcileLinks zera cursores quando surge novo vínculo (regressão do histórico antigo do aluno)', async () => {
    await setMeta('cursor:profiles', '2026-12-29T10:00:00Z')
    await setMeta('cursor:exercises', '2026-12-29T10:00:00Z')
    await setMeta('cursor:plans', '2026-12-29T10:00:00Z')
    await setMeta('cursor:sessions', '2026-12-29T10:00:00Z')

    const res = await reconcileLinks('coach-1', [
      { id: 'link-1', coach_id: 'coach-1', trainee_id: 'trainee-1', coach_name: 'Ana' },
    ])

    expect(res.added).toBe(true)
    expect(res.removedPartners).toEqual([])
    expect(await getMeta('cursor:profiles')).toBeUndefined()
    expect(await getMeta('cursor:exercises')).toBeUndefined()
    expect(await getMeta('cursor:plans')).toBeUndefined()
    expect(await getMeta('cursor:sessions')).toBeUndefined()
    expect((await db.links.get('link-1'))?.coach_name).toBe('Ana')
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

  it('mergeRemoteRows compara datas com toMs (Z vs +00:00) corretamente', async () => {
    expect(toMs('2026-12-29T17:00:00.5+00:00')).toBe(toMs('2026-12-29T17:00:00.500Z'))

    await db.plans.put({
      id: 'p-1',
      owner_id: 'u-1',
      name: 'Versão Local',
      active: true,
      days: [],
      updated_at: '2026-12-29T17:00:00.500Z',
      deleted: false,
    })
    await db.outbox.put({ key: 'plans:p-1', table: 'plans', id: 'p-1' })

    // Mesmo instante com formato Postgres (+00:00) deve ser reconhecido como igual e limpar a outbox.
    await mergeRemoteRows('plans', [
      { id: 'p-1', owner_id: 'u-1', name: 'Remoto Mesmo Instante', active: true, days: [], updated_at: '2026-12-29T17:00:00.5+00:00', deleted: false },
    ])
    expect((await db.plans.get('p-1'))?.name).toBe('Remoto Mesmo Instante')
    expect(await db.outbox.get('plans:p-1')).toBeUndefined()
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

    await mergeRemoteRows('plans', [
      { id: 'p-1', owner_id: 'u-1', name: 'Remoto Antigo', active: true, days: [], updated_at: '2026-12-29T11:00:00Z', deleted: false },
    ])
    expect((await db.plans.get('p-1'))?.name).toBe('Versão Local Nova')
    expect(await db.outbox.get('plans:p-1')).toBeDefined()

    await mergeRemoteRows('plans', [
      { id: 'p-1', owner_id: 'u-1', name: 'Remoto Novo', active: true, days: [], updated_at: '2026-12-29T13:00:00Z', deleted: false },
    ])
    expect((await db.plans.get('p-1'))?.name).toBe('Remoto Novo')
    expect(await db.outbox.get('plans:p-1')).toBeUndefined()
  })

  it('pushTableRows isola poison pills sem travar os demais itens e propaga erros transitórios', async () => {
    expect(isPermanentPushError({ code: '42501', message: 'row-level security policy' })).toBe(true)
    expect(isPermanentPushError({ status: 503, message: 'Service Unavailable' })).toBe(false)

    const rows = [
      { id: 'ok-1', name: 'Bom 1' },
      { id: 'bad-1', name: 'Ruim' },
      { id: 'ok-2', name: 'Bom 2' },
    ]

    const res = await pushTableRows('plans', rows, async (payload) => {
      if (payload.some((r) => r.id === 'bad-1')) {
        return { error: { code: '42501', message: 'new row violates row-level security policy' } }
      }
      return { error: null }
    })

    expect(res.sent.map((r) => r.id)).toEqual(['ok-1', 'ok-2'])
    expect(res.quarantined.map((q) => q.id)).toEqual(['bad-1'])

    await expect(
      pushTableRows('plans', [{ id: 'net-1' }], async () => ({
        error: { status: 503, message: 'Service Unavailable' },
      })),
    ).rejects.toThrow(/plans:/i)
  })

  it('isPermanentPushError classifica corretamente matriz de erros permanentes vs transitórios', () => {
    for (const err of [
      { code: '23505' },
      { code: '23514' },
      { code: '23502' },
      { code: '23503' },
      { code: '22P02' },
      { code: '42501' },
      { code: 'PGRST204' },
      { status: 400 },
      { status: 403 },
      { status: 409 },
      { status: 422 },
      { message: 'owner_id não pode ser alterado' },
      { message: 'permission denied for table plans' },
    ]) {
      expect(isPermanentPushError(err), `Deveria ser permanente: ${JSON.stringify(err)}`).toBe(true)
    }

    for (const err of [
      { status: 401, message: 'JWT expired' },
      { status: 429, message: 'Too Many Requests' },
      { status: 500, message: 'Internal Server Error' },
      { status: 503, message: 'Service Unavailable' },
      { message: 'TypeError: Failed to fetch' },
      null,
      undefined,
    ]) {
      expect(isPermanentPushError(err), `Deveria ser transitório: ${JSON.stringify(err)}`).toBe(false)
    }
  })

  it('reconcileLinks com vínculo duplo preserva dados do aluno A e do próprio usuário ao remover treinador B', async () => {
    const linkTrainee = { id: 'l-trainee', coach_id: 'me', trainee_id: 'aluno-a' }
    const linkCoach = { id: 'l-coach', coach_id: 'coach-b', trainee_id: 'me', coach_name: 'Treinador B' }
    await db.links.bulkPut([linkTrainee, linkCoach])

    await db.profiles.bulkPut([
      { id: 'me', email: 'me@x.com', name: 'Eu', notes: '', settings: {}, updated_at: '2026-12-29T10:00:00Z', deleted: false },
      { id: 'aluno-a', email: 'a@x.com', name: 'Aluno A', notes: '', settings: {}, updated_at: '2026-12-29T10:00:00Z', deleted: false },
      { id: 'coach-b', email: 'b@x.com', name: 'Coach B', notes: '', settings: {}, updated_at: '2026-12-29T10:00:00Z', deleted: false },
    ])
    await db.exercises.bulkPut([
      { id: 'c-me', owner_id: 'me', name: 'Ex Eu', muscle: 'Peito', updated_at: '2026-12-29T10:00:00Z', deleted: false },
      { id: 'c-a', owner_id: 'aluno-a', name: 'Ex A', muscle: 'Costas', updated_at: '2026-12-29T10:00:00Z', deleted: false },
      { id: 'c-b', owner_id: 'coach-b', name: 'Ex B', muscle: 'Ombros', updated_at: '2026-12-29T10:00:00Z', deleted: false },
    ])
    await db.outbox.bulkPut([
      { key: 'exercises:c-me', table: 'exercises', id: 'c-me' },
      { key: 'exercises:c-a', table: 'exercises', id: 'c-a' },
      { key: 'exercises:c-b', table: 'exercises', id: 'c-b' },
    ])

    const res = await reconcileLinks('me', [linkTrainee])
    expect(res.removedPartners).toEqual(['coach-b'])
    expect(await db.profiles.get('me')).toBeDefined()
    expect(await db.profiles.get('aluno-a')).toBeDefined()
    expect(await db.profiles.get('coach-b')).toBeUndefined()
    expect(await db.exercises.get('c-me')).toBeDefined()
    expect(await db.exercises.get('c-a')).toBeDefined()
    expect(await db.exercises.get('c-b')).toBeUndefined()
    expect(await db.outbox.get('exercises:c-me')).toBeDefined()
    expect(await db.outbox.get('exercises:c-a')).toBeDefined()
    expect(await db.outbox.get('exercises:c-b')).toBeUndefined()
  })

  it('resetSync invalida envio em voo (simulação de logout)', async () => {
    const staleFlag = { value: false }
    const res = await pushTableRows(
      'plans',
      [{ id: '1' }, { id: '2' }],
      async () => {
        staleFlag.value = true
        return { error: { code: '42501', message: 'denied' } }
      },
      { isStale: () => staleFlag.value },
    )
    expect(res.sent).toEqual([])
    expect(res.quarantined).toEqual([])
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
