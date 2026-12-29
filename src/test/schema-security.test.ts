import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const schema = readFileSync(resolve(process.cwd(), 'supabase/schema.sql'), 'utf8')

describe('segurança e RLS do supabase/schema.sql', () => {
  it('habilita RLS em todas as tabelas e revoga acesso direto de anon', () => {
    for (const table of ['profiles', 'coach_links', 'exercises', 'plans', 'sessions']) {
      expect(schema).toMatch(new RegExp(`alter table public\\.${table}\\s+enable row level security;`, 'i'))
    }
    expect(schema).toMatch(/revoke all on public\.profiles, public\.coach_links, public\.exercises, public\.plans, public\.sessions from anon;/i)
  })

  it('mantém helpers SECURITY DEFINER no schema private e revoga execução de anon/public', () => {
    expect(schema).toMatch(/create schema if not exists private;/i)
    expect(schema).toMatch(/private\.is_coach_of\(owner uuid\)/i)
    expect(schema).toMatch(/private\.can_manage\(owner uuid\)/i)
    expect(schema).toMatch(/private\.is_linked\(owner uuid\)/i)
    expect(schema).toMatch(/revoke all on function private\.is_coach_of\(uuid\), private\.can_manage\(uuid\), private\.is_linked\(uuid\) from public, anon;/i)
    expect(schema).toMatch(/drop function if exists public\.is_coach_of\(uuid\);/i)
    expect(schema).toMatch(/drop function if exists public\.can_manage\(uuid\);/i)
    expect(schema).toMatch(/drop function if exists public\.is_linked\(uuid\);/i)
  })

  it('permite treinador gerenciar notas do perfil e exercícios do aluno com proteção de identidade', () => {
    expect(schema).toMatch(/create policy profiles_update on public\.profiles for update using \(private\.can_manage\(id\)\) with check \(private\.can_manage\(id\)\);/i)
    expect(schema).toMatch(/create or replace function public\.guard_profile_coach_update\(\)/i)
    expect(schema).toMatch(/create trigger guard_profile_coach_update before update on public\.profiles/i)
    expect(schema).toMatch(/create policy exercises_insert on public\.exercises for insert with check \(private\.can_manage\(owner_id\)\);/i)
    expect(schema).toMatch(/create policy exercises_update on public\.exercises for update using \(private\.can_manage\(owner_id\)\) with check \(private\.can_manage\(owner_id\)\);/i)
  })

  it('mantém treinos (sessions) somente-leitura para treinadores e cria índices de FK', () => {
    expect(schema).toMatch(/create policy sessions_insert on public\.sessions for insert with check \(owner_id = \(select auth\.uid\(\)\)\);/i)
    expect(schema).toMatch(/create policy sessions_update on public\.sessions for update using \(owner_id = \(select auth\.uid\(\)\)\) with check \(owner_id = \(select auth\.uid\(\)\)\);/i)
    expect(schema).toMatch(/create index if not exists coach_links_trainee_idx on public\.coach_links \(trainee_id\);/i)
    expect(schema).toMatch(/create index if not exists exercises_owner_idx\s+on public\.exercises \(owner_id\);/i)
  })

  it('não usa auth.uid() nu em políticas RLS (exige select auth.uid())', () => {
    const policyLines = schema.split(/\r?\n/).filter((l) => /^create policy /i.test(l.trim()))
    expect(policyLines.length).toBeGreaterThanOrEqual(12)
    for (const line of policyLines) {
      const bareCalls = line.replace(/\(select auth\.uid\(\)\)/gi, '')
      expect(bareCalls, `Política com auth.uid() nu: ${line}`).not.toMatch(/auth\.uid\(\)/i)
    }
  })
})
