-- =====================================================================
-- Ficha de Treino — esquema do banco (Supabase / Postgres)
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run".
-- Pode ser executado de novo sem problemas (é idempotente).
-- =====================================================================

-- ---------- Tabelas -------------------------------------------------

-- Perfil de cada usuário (criado automaticamente no primeiro login).
create table if not exists public.profiles (
  id          uuid primary key references auth.users on delete cascade,
  email       text not null default '',
  name        text not null default '',
  notes       text not null default '',          -- restrições / observações
  settings    jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now(), -- relógio do cliente (resolve conflitos)
  synced_at   timestamptz not null default now(), -- relógio do servidor (cursor de sincronização)
  deleted     boolean not null default false
);

-- E-mail único em profiles (ignorando strings vazias).
create unique index if not exists profiles_email_lower_uidx
  on public.profiles (lower(email)) where email <> '';

-- Vínculo treinador → aluno (criado apenas via accept_coach_invite).
create table if not exists public.coach_links (
  id          uuid primary key default gen_random_uuid(),
  coach_id    uuid not null references auth.users on delete cascade,
  trainee_id  uuid not null references auth.users on delete cascade,
  created_at  timestamptz not null default now(),
  unique (coach_id, trainee_id),
  check (coach_id <> trainee_id)
);

-- Convites de uso único com expiração gerados pelo treinador (armazenamos apenas o hash SHA-256).
create table if not exists public.coach_invites (
  token_hash  text primary key,
  coach_id    uuid not null references auth.users on delete cascade,
  expires_at  timestamptz not null default (now() + interval '24 hours'),
  used_at     timestamptz,
  used_by     uuid references auth.users on delete set null,
  created_at  timestamptz not null default now()
);

-- Exercícios personalizados (o catálogo padrão fica no próprio app).
create table if not exists public.exercises (
  id          text primary key,
  owner_id    uuid not null references auth.users on delete cascade,
  name        text not null,
  muscle      text not null default 'Outros',
  updated_at  timestamptz not null default now(),
  synced_at   timestamptz not null default now(),
  deleted     boolean not null default false
);

-- Fichas. Os dias e slots ficam em "days" (JSON ordenado), o que mantém a
-- ordem da ficha e torna a sincronização offline simples e atômica.
create table if not exists public.plans (
  id          uuid primary key,
  owner_id    uuid not null references auth.users on delete cascade,
  name        text not null default 'Minha ficha',
  active      boolean not null default false,
  days        jsonb not null default '[]'::jsonb,
  updated_by  uuid,
  updated_at  timestamptz not null default now(),
  synced_at   timestamptz not null default now(),
  deleted     boolean not null default false
);

-- Treinos (em andamento ou finalizados). "entries" segue a ordem da ficha.
create table if not exists public.sessions (
  id          uuid primary key,
  owner_id    uuid not null references auth.users on delete cascade,
  plan_id     uuid,
  day_id      text,
  day_name    text not null default '',
  status      text not null default 'active' check (status in ('active', 'done')),
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  entries     jsonb not null default '[]'::jsonb,
  cardio      jsonb,
  notes       text not null default '',
  updated_at  timestamptz not null default now(),
  synced_at   timestamptz not null default now(),
  deleted     boolean not null default false
);

-- ---------- Limites de tamanho (CHECK constraints) ------------------

alter table public.profiles drop constraint if exists profiles_name_len;
alter table public.profiles drop constraint if exists profiles_notes_len;
alter table public.profiles drop constraint if exists profiles_settings_size;
alter table public.profiles
  add constraint profiles_name_len      check (length(name) <= 200),
  add constraint profiles_notes_len     check (length(notes) <= 5000),
  add constraint profiles_settings_size check (octet_length(settings::text) <= 50000);

alter table public.exercises drop constraint if exists exercises_name_len;
alter table public.exercises drop constraint if exists exercises_muscle_len;
alter table public.exercises
  add constraint exercises_name_len   check (length(name) <= 200),
  add constraint exercises_muscle_len check (length(muscle) <= 100);

alter table public.plans drop constraint if exists plans_name_len;
alter table public.plans drop constraint if exists plans_days_size;
alter table public.plans
  add constraint plans_name_len  check (length(name) <= 200),
  add constraint plans_days_size check (octet_length(days::text) <= 200000);

alter table public.sessions drop constraint if exists sessions_day_name_len;
alter table public.sessions drop constraint if exists sessions_notes_len;
alter table public.sessions drop constraint if exists sessions_entries_size;
alter table public.sessions drop constraint if exists sessions_cardio_size;
alter table public.sessions
  add constraint sessions_day_name_len check (length(day_name) <= 200),
  add constraint sessions_notes_len    check (length(notes) <= 5000),
  add constraint sessions_entries_size check (octet_length(entries::text) <= 200000),
  add constraint sessions_cardio_size  check (cardio is null or octet_length(cardio::text) <= 5000);

create index if not exists exercises_sync_idx     on public.exercises (synced_at);
create index if not exists plans_sync_idx         on public.plans (synced_at);
create index if not exists sessions_sync_idx      on public.sessions (synced_at);
create index if not exists profiles_sync_idx      on public.profiles (synced_at);
create index if not exists plans_owner_idx        on public.plans (owner_id);
create index if not exists sessions_owner_idx     on public.sessions (owner_id);
create index if not exists coach_links_trainee_idx on public.coach_links (trainee_id);
create index if not exists exercises_owner_idx    on public.exercises (owner_id);
create index if not exists coach_invites_coach_idx on public.coach_invites (coach_id);

-- ---------- Sincronização --------------------------------------------
-- synced_at sempre recebe a hora do servidor; updated_at no futuro é
-- limitado a +5 min do servidor; e escritas mais antigas não sobrescrevem
-- registros mais novos.

create or replace function public.touch_synced_at() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.updated_at > clock_timestamp() + interval '5 minutes' then
    new.updated_at := clock_timestamp();
  end if;
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return null; -- ignora a escrita desatualizada
  end if;
  new.synced_at := clock_timestamp();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles', 'exercises', 'plans', 'sessions'] loop
    execute format('drop trigger if exists touch_synced_at on public.%I', t);
    execute format('create trigger touch_synced_at before insert or update on public.%I
                    for each row execute function public.touch_synced_at()', t);
  end loop;
end $$;

-- Cria o perfil no primeiro login.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, coalesce(new.email, ''))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Mantém profiles.email sincronizado quando auth.users.email muda.
create or replace function public.handle_user_email_updated() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('app.allow_email_sync', 'on', true);
  update public.profiles
     set email = coalesce(new.email, ''),
         updated_at = clock_timestamp()
   where id = new.id;
  return new;
end $$;

drop trigger if exists on_auth_user_email_updated on auth.users;
create trigger on_auth_user_email_updated after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.handle_user_email_updated();

-- Impede alteração de id/email/deleted via API; quando editado pelo treinador,
-- também trava name e restringe settings às chaves coachNote e exerciseNotes.
create or replace function public.guard_profile_coach_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if (select auth.uid()) is not null and coalesce(current_setting('app.allow_email_sync', true), '') <> 'on' then
    new.id := old.id;
    new.email := old.email;
    new.deleted := old.deleted;
    if (select auth.uid()) <> old.id then
      new.name := old.name;
      new.settings := coalesce(old.settings, '{}'::jsonb)
        - 'coachNote' - 'exerciseNotes'
        || jsonb_strip_nulls(jsonb_build_object(
             'coachNote', new.settings -> 'coachNote',
             'exerciseNotes', new.settings -> 'exerciseNotes'
           ));
    end if;
  end if;
  return new;
end $$;

drop trigger if exists guard_profile_coach_update on public.profiles;
create trigger guard_profile_coach_update before update on public.profiles
  for each row execute function public.guard_profile_coach_update();

-- Impede transferência de propriedade (owner_id) em exercises, plans e sessions.
create or replace function public.guard_owner_immutable() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.owner_id is distinct from old.owner_id then
    raise exception 'owner_id não pode ser alterado';
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['exercises', 'plans', 'sessions'] loop
    execute format('drop trigger if exists guard_owner_immutable on public.%I', t);
    execute format('create trigger guard_owner_immutable before update on public.%I
                    for each row execute function public.guard_owner_immutable()', t);
  end loop;
end $$;

-- Funções de trigger não devem ser executáveis pela API.
revoke all on function
  public.handle_new_user(),
  public.handle_user_email_updated(),
  public.touch_synced_at(),
  public.guard_profile_coach_update(),
  public.guard_owner_immutable()
from public, anon, authenticated;

-- ---------- Permissões -----------------------------------------------

-- Funções auxiliares SECURITY DEFINER em schema privado (fora do PostgREST).
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

-- Eu sou treinador de "owner"?
create or replace function private.is_coach_of(owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from coach_links
    where coach_id = (select auth.uid()) and trainee_id = owner
  )
$$;

-- Posso gerenciar dados de "owner"? (é meu, ou sou treinador dele)
create or replace function private.can_manage(owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select owner = (select auth.uid()) or private.is_coach_of(owner)
$$;

-- Tenho vínculo com "owner"? (eu, meu aluno ou meu treinador)
create or replace function private.is_linked(owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select owner = (select auth.uid()) or exists (
    select 1 from coach_links
    where (coach_id = (select auth.uid()) and trainee_id = owner)
       or (trainee_id = (select auth.uid()) and coach_id = owner)
  )
$$;

revoke all on function private.is_coach_of(uuid), private.can_manage(uuid), private.is_linked(uuid) from public, anon;
grant execute on function private.is_coach_of(uuid), private.can_manage(uuid), private.is_linked(uuid) to authenticated;

-- Acesso pela API só para usuários logados (as linhas visíveis são filtradas pelas políticas abaixo).
revoke all on public.profiles, public.coach_links, public.exercises, public.plans, public.sessions from anon;
revoke all on public.coach_invites from public, anon, authenticated;
grant select, insert, update on public.profiles, public.exercises, public.plans, public.sessions to authenticated;
grant select, delete on public.coach_links to authenticated;

alter table public.profiles      enable row level security;
alter table public.coach_links   enable row level security;
alter table public.coach_invites enable row level security;
alter table public.exercises     enable row level security;
alter table public.plans         enable row level security;
alter table public.sessions      enable row level security;

-- profiles: vejo apenas o meu e os dos meus alunos (aluno não lê PII/notas do treinador).
drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_insert on public.profiles;
drop policy if exists profiles_update on public.profiles;
create policy profiles_select on public.profiles for select using (private.can_manage(id));
create policy profiles_insert on public.profiles for insert with check (id = (select auth.uid()));
create policy profiles_update on public.profiles for update using (private.can_manage(id)) with check (private.can_manage(id));

-- coach_links: as duas pontas veem e podem desfazer; criação só via accept_coach_invite().
drop policy if exists links_select on public.coach_links;
drop policy if exists links_delete on public.coach_links;
create policy links_select on public.coach_links for select using (coach_id = (select auth.uid()) or trainee_id = (select auth.uid()));
create policy links_delete on public.coach_links for delete using (coach_id = (select auth.uid()) or trainee_id = (select auth.uid()));

-- exercises: visíveis entre pessoas vinculadas; dono e treinador podem criar/editar.
drop policy if exists exercises_select on public.exercises;
drop policy if exists exercises_insert on public.exercises;
drop policy if exists exercises_update on public.exercises;
create policy exercises_select on public.exercises for select using (private.is_linked(owner_id));
create policy exercises_insert on public.exercises for insert with check (private.can_manage(owner_id));
create policy exercises_update on public.exercises for update using (private.can_manage(owner_id)) with check (private.can_manage(owner_id));

-- plans: dono e treinador do dono leem e editam.
drop policy if exists plans_select on public.plans;
drop policy if exists plans_insert on public.plans;
drop policy if exists plans_update on public.plans;
create policy plans_select on public.plans for select using (private.can_manage(owner_id));
create policy plans_insert on public.plans for insert with check (private.can_manage(owner_id));
create policy plans_update on public.plans for update using (private.can_manage(owner_id)) with check (private.can_manage(owner_id));

-- sessions: dono lê e escreve; treinador só lê.
drop policy if exists sessions_select on public.sessions;
drop policy if exists sessions_insert on public.sessions;
drop policy if exists sessions_update on public.sessions;
create policy sessions_select on public.sessions for select using (private.can_manage(owner_id));
create policy sessions_insert on public.sessions for insert with check (owner_id = (select auth.uid()));
create policy sessions_update on public.sessions for update using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Remove helpers/funções antigas expostas no schema public.
drop function if exists public.is_coach_of(uuid);
drop function if exists public.can_manage(uuid);
drop function if exists public.is_linked(uuid);
drop function if exists public.link_coach(text);

-- ---------- Funções chamadas pelo app --------------------------------

-- Treinador gera um código de convite aleatório (128 bits) válido por 24h e uso único.
create or replace function public.create_coach_invite() returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid   uuid := (select auth.uid());
  v_token text;
  v_hash  text;
  v_exp   timestamptz := now() + interval '24 hours';
begin
  if v_uid is null then raise exception 'Não autenticado'; end if;

  delete from coach_invites
   where coach_id = v_uid and (used_at is not null or expires_at <= now());

  delete from coach_invites
   where token_hash in (
     select token_hash from coach_invites
      where coach_id = v_uid
      order by created_at desc
      offset 9
   );

  v_token := encode(extensions.gen_random_bytes(16), 'hex');
  v_hash  := encode(sha256(convert_to(v_token, 'utf8')), 'hex');

  insert into coach_invites (token_hash, coach_id, expires_at)
  values (v_hash, v_uid, v_exp);

  return jsonb_build_object('code', v_token, 'expires_at', v_exp);
end $$;

-- Aluno aceita um código de convite válido (uso único, sem enumeração).
create or replace function public.accept_coach_invite(invite_code text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_uid      uuid := (select auth.uid());
  v_raw      text := lower(trim(coalesce(invite_code, '')));
  v_hash     text;
  v_coach_id uuid;
  v_name     text;
begin
  if v_uid is null then raise exception 'Não autenticado'; end if;
  if v_raw = '' then raise exception 'Código de convite inválido ou expirado.'; end if;

  v_hash := encode(sha256(convert_to(v_raw, 'utf8')), 'hex');

  update coach_invites
     set used_at = now(),
         used_by = v_uid
   where token_hash = v_hash
     and used_at is null
     and expires_at > now()
     and coach_id <> v_uid
   returning coach_id into v_coach_id;

  if v_coach_id is null then
    raise exception 'Código de convite inválido ou expirado.';
  end if;

  insert into coach_links (coach_id, trainee_id)
  values (v_coach_id, v_uid)
  on conflict do nothing;

  select coalesce(nullif(name, ''), 'Treinador') into v_name
    from profiles where id = v_coach_id;

  return coalesce(v_name, 'Treinador');
end $$;

-- Lista apenas link_id, coach_id e nome de exibição dos treinadores do usuário (sem PII/notas).
create or replace function public.get_my_coaches()
returns table (link_id uuid, coach_id uuid, coach_name text)
language sql stable security definer set search_path = public as $$
  select cl.id as link_id,
         cl.coach_id,
         coalesce(nullif(p.name, ''), 'Treinador') as coach_name
    from coach_links cl
    left join profiles p on p.id = cl.coach_id
   where cl.trainee_id = (select auth.uid())
$$;

-- Exclui a conta e todos os dados do usuário (cascata).
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.create_coach_invite() from public, anon;
revoke all on function public.accept_coach_invite(text) from public, anon;
revoke all on function public.get_my_coaches() from public, anon;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.create_coach_invite() to authenticated;
grant execute on function public.accept_coach_invite(text) to authenticated;
grant execute on function public.get_my_coaches() to authenticated;
grant execute on function public.delete_my_account() to authenticated;

-- Ping mínimo para manter o projeto Supabase ativo no plano gratuito (usado pelo GitHub Actions).
create or replace function public.keepalive() returns timestamptz
language sql stable security invoker set search_path = public as $$
  select now()
$$;

revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
