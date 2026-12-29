import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const schema = readFileSync(resolve(process.cwd(), 'supabase/schema.sql'), 'utf8')

describe('segurança e RLS do supabase/schema.sql', () => {
  it('habilita RLS em todas as tabelas e revoga acesso direto de anon', () => {
    for (const table of ['profiles', 'coach_links', 'coach_invites', 'exercises', 'plans', 'sessions']) {
      expect(schema).toMatch(new RegExp(`alter table public\\.${table}\\s+enable row level security;`, 'i'))
    }
    expect(schema).toMatch(/revoke all on public\.profiles, public\.coach_links, public\.exercises, public\.plans, public\.sessions from anon;/i)
    expect(schema).toMatch(/revoke all on public\.coach_invites from public, anon, authenticated;/i)
  })

  it('garante unicidade e imutabilidade de profiles.email e sync com auth.users', () => {
    expect(schema).toMatch(/create unique index if not exists profiles_email_lower_uidx/i)
    expect(schema).toMatch(/create or replace function public\.handle_user_email_updated\(\)/i)
    expect(schema).toMatch(/create trigger on_auth_user_email_updated after update of email on auth\.users/i)
    expect(schema).toMatch(/new\.email := old\.email;/i)
    expect(schema).toMatch(/new\.deleted := old\.deleted;/i)
  })

  it('usa convite de uso único (coach_invites) e remove link_coach inseguro', () => {
    expect(schema).toMatch(/create table if not exists public\.coach_invites/i)
    expect(schema).toMatch(/create or replace function public\.create_coach_invite\(\)/i)
    expect(schema).toMatch(/create or replace function public\.accept_coach_invite\(invite_code text\)/i)
    expect(schema).toMatch(/create or replace function public\.get_my_coaches\(\)/i)
    expect(schema).toMatch(/drop function if exists public\.link_coach\(text\);/i)
    expect(schema).not.toMatch(/create or replace function public\.link_coach\(/i)
  })

  it('mantém helpers SECURITY DEFINER no schema private e restringe profiles_select', () => {
    expect(schema).toMatch(/create schema if not exists private;/i)
    expect(schema).toMatch(/private\.is_coach_of\(owner uuid\)/i)
    expect(schema).toMatch(/private\.can_manage\(owner uuid\)/i)
    expect(schema).toMatch(/private\.is_linked\(owner uuid\)/i)
    expect(schema).toMatch(/revoke all on function private\.is_coach_of\(uuid\), private\.can_manage\(uuid\), private\.is_linked\(uuid\) from public, anon;/i)
    expect(schema).toMatch(/create policy profiles_select on public\.profiles for select using \(private\.can_manage\(id\)\);/i)
  })

  it('protege owner_id, restringe settings do treinador e limita updated_at no futuro', () => {
    expect(schema).toMatch(/create or replace function public\.guard_owner_immutable\(\)/i)
    expect(schema).toMatch(/if new\.owner_id is distinct from old\.owner_id then/i)
    expect(schema).toMatch(/'coachNote'/i)
    expect(schema).toMatch(/'exerciseNotes'/i)
    expect(schema).toMatch(/interval '5 minutes'/i)
  })

  it('aplica CHECK constraints de tamanho em todas as colunas text/jsonb críticas', () => {
    for (const name of [
      'profiles_name_len',
      'profiles_notes_len',
      'profiles_settings_size',
      'exercises_name_len',
      'exercises_muscle_len',
      'plans_name_len',
      'plans_days_size',
      'sessions_day_name_len',
      'sessions_notes_len',
      'sessions_entries_size',
      'sessions_cardio_size',
    ]) {
      expect(schema, `Constraint ausente: ${name}`).toMatch(new RegExp(`add constraint ${name}\\s+check`, 'i'))
    }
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
