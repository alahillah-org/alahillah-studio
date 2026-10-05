-- P1-04 · Text rules for every free-text column, and agency staff kept out of company memberships.
--
-- Text rules (P0-02 follow-ups, research note docs/research/2026-10-05-P1-04-supabase-schema.md):
--   * localized text (ADR-0007) is {"en", "ar"}: at least one key, each value non-blank and capped,
--     so a blank Arabic value can't render as an empty item instead of hiding it;
--   * no control characters (newline and tab only where a field is multi-line), and never bidi
--     embeddings, overrides or isolates (U+202A–U+202E, U+2066–U+2069), which spoof how text reads;
--   * visitor-typed single-line fields (requests) also refuse zero-width and direction marks.
-- The patterns are written with explicit code points, so they don't depend on the database locale.
-- @alahillah/data mirrors them in Zod (packages/data/src/schemas.ts).
--
-- Check constraints call these helpers as the writing role, so authenticated and service_role
-- need EXECUTE on them (and service_role needs USAGE on private). They read no data.

grant usage on schema private to service_role;

-- Unicode white space, as explicit code points (the regex class \s depends on the locale).
-- Used by trim_text and the blank check below.
create function private.trim_text(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(
    p_value,
    E'^[\\t\\n\\v\\f\\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+|[\\t\\n\\v\\f\\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+$',
    '',
    'g'
  );
$$;

-- Plain text: 1..p_max_length characters, not blank, no control characters (newline and tab
-- allowed when p_multiline), no bidi embeddings, overrides or isolates. Null is not plain text.
create function private.is_plain_text(p_value text, p_max_length integer, p_multiline boolean)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    length(p_value) between 1 and p_max_length
    and p_value !~ E'^[\\t\\n\\v\\f\\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$'
    and p_value !~ E'[\u202a-\u202e\u2066-\u2069]'
    and case
      when p_multiline then p_value !~ E'[\u0001-\u0008\u000b-\u001f\u007f-\u009f]'
      else p_value !~ E'[\u0001-\u001f\u007f-\u009f]'
    end,
    false
  );
$$;

-- Zero-width characters and direction marks (ZWSP, ZWNJ, ZWJ, LRM, RLM, word joiner and
-- invisible operators, BOM, Arabic letter mark, Mongolian vowel separator). Refused in the
-- single-line fields website visitors type (names, phone, email), which are shown to owners and
-- used in email headers.
create function private.has_format_chars(p_value text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_value ~ E'[\u200b-\u200f\u2060-\u2064\ufeff\u061c\u180e]', false);
$$;

-- Localized text: an object whose only keys are "en"/"ar", at least one present, each a plain
-- text string of at most p_max_length characters.
create function private.is_localized_text(p_value jsonb, p_max_length integer, p_multiline boolean)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(p_value) = 'object'
    and p_value - array['en', 'ar'] = '{}'::jsonb
    and (p_value ? 'en' or p_value ? 'ar')
    and (
      not p_value ? 'en'
      or (
        jsonb_typeof(p_value -> 'en') = 'string'
        and private.is_plain_text(p_value ->> 'en', p_max_length, p_multiline)
      )
    )
    and (
      not p_value ? 'ar'
      or (
        jsonb_typeof(p_value -> 'ar') = 'string'
        and private.is_plain_text(p_value ->> 'ar', p_max_length, p_multiline)
      )
    ),
    false
  );
$$;

revoke execute on function private.trim_text(text) from public;
revoke execute on function private.is_plain_text(text, integer, boolean) from public;
revoke execute on function private.has_format_chars(text) from public;
revoke execute on function private.is_localized_text(jsonb, integer, boolean) from public;

grant execute on function private.is_plain_text(text, integer, boolean) to authenticated, service_role;
grant execute on function private.has_format_chars(text) to authenticated, service_role;
grant execute on function private.is_localized_text(jsonb, integer, boolean) to authenticated, service_role;
-- The photo key check is used by a check constraint on public.photos from now on.
grant execute on function private.is_valid_photo_path(text) to service_role;

-- Company names: non-blank and at most 200 characters per language.
alter table public.companies
  drop constraint companies_name_localized,
  add constraint companies_name_localized check (private.is_localized_text(name, 200, false));

-- Agency staff never hold company memberships ------------------------------------------------
-- A membership would let a staff password without 2FA (aal1) reach that company through the member
-- branch of every policy. Checked in both directions; staff_profiles is written only with the
-- secret key. security definer: the check reads both tables past RLS. AFTER triggers, so RLS
-- refuses an unauthorised insert first and the error can't tell anyone who is agency staff.

do $$
begin
  if exists (
    select 1 from public.memberships m join public.staff_profiles s on s.user_id = m.user_id
  ) then
    raise exception 'agency staff hold company memberships: remove them before this migration';
  end if;
end;
$$;

create function private.guard_staff_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'memberships' then
    if exists (select 1 from public.staff_profiles s where s.user_id = new.user_id) then
      raise exception using
        errcode = '23514',
        message = 'memberships: agency staff cannot be company members';
    end if;
  elsif exists (select 1 from public.memberships m where m.user_id = new.user_id) then
    raise exception using
      errcode = '23514',
      message = 'staff_profiles: company members cannot be agency staff';
  end if;
  return null;
end;
$$;

revoke execute on function private.guard_staff_membership() from public;

create trigger memberships_guard_staff
  after insert or update of user_id on public.memberships
  for each row execute function private.guard_staff_membership();

create trigger staff_profiles_guard_members
  after insert or update of user_id on public.staff_profiles
  for each row execute function private.guard_staff_membership();
