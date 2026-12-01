-- Initial schema for the AI job application agent.
-- Every table is user-owned and protected by row-level security.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- enums
create type provenance as enum ('verified', 'user_provided', 'ai_suggested');
create type document_kind as enum ('cv', 'certificate', 'transcript', 'portfolio', 'linkedin_export', 'other');
create type application_status as enum ('draft', 'applied', 'interview', 'rejected', 'offer');
create type answer_status as enum ('draft', 'edited', 'approved', 'filled', 'needs_input');

-- ------------------------------------------------------- helper trigger
create function set_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ------------------------------------------------------------- profiles
create table profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  email text,
  phone text,
  location text,
  headline text,
  summary text,
  links jsonb not null default '{}'::jsonb,   -- {linkedin, github, portfolio, website, ...}
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated before update on profiles
  for each row execute function set_updated_at();

-- ------------------------------------------------------------ documents
create table documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind document_kind not null,
  filename text not null,
  mime_type text not null,
  storage_path text not null,                 -- '<user_id>/<uuid>-<filename>' in bucket 'documents'
  extracted_text text,
  created_at timestamptz not null default now()
);
create index documents_user_idx on documents (user_id);

create table cv_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null,
  document_id uuid references documents (id) on delete set null,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index cv_versions_user_idx on cv_versions (user_id);
create unique index cv_versions_one_default on cv_versions (user_id) where is_default;

-- ------------------------------------------------ structured career data
-- Every record carries provenance. Only 'verified' and 'user_provided' rows
-- are ever used as answer evidence (enforced in packages/core).
create table experiences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  company text not null,
  title text not null,
  location text,
  start_date text,                            -- 'YYYY-MM' or 'YYYY'
  end_date text,                              -- null = current
  is_current boolean not null default false,
  description text,
  bullets text[] not null default '{}',
  provenance provenance not null default 'user_provided',
  source_document_id uuid references documents (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index experiences_user_idx on experiences (user_id);
create trigger experiences_updated before update on experiences
  for each row execute function set_updated_at();

create table education (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  institution text not null,
  degree text,
  field_of_study text,
  start_date text,
  end_date text,
  grade text,
  description text,
  provenance provenance not null default 'user_provided',
  source_document_id uuid references documents (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index education_user_idx on education (user_id);
create trigger education_updated before update on education
  for each row execute function set_updated_at();

create table skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  category text,
  years_experience numeric(4,1),
  provenance provenance not null default 'user_provided',
  source_document_id uuid references documents (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);
create index skills_user_idx on skills (user_id);

create table projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  role text,
  url text,
  description text,
  bullets text[] not null default '{}',
  technologies text[] not null default '{}',
  provenance provenance not null default 'user_provided',
  source_document_id uuid references documents (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index projects_user_idx on projects (user_id);
create trigger projects_updated before update on projects
  for each row execute function set_updated_at();

create table achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  description text,
  kind text,                                  -- award, certification, publication, extracurricular, volunteering
  date text,
  provenance provenance not null default 'user_provided',
  source_document_id uuid references documents (id) on delete set null,
  created_at timestamptz not null default now()
);
create index achievements_user_idx on achievements (user_id);

-- ------------------------------------------- reusable answers + sensitive
create table saved_answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  question text not null,
  question_type text,
  answer text not null,
  provenance provenance not null default 'user_provided',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index saved_answers_user_idx on saved_answers (user_id);
create trigger saved_answers_updated before update on saved_answers
  for each row execute function set_updated_at();

-- Answers to sensitive questions, only ever used when the user set them.
create table user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  work_authorization jsonb not null default '{}'::jsonb,  -- {"US": "yes", "requires_sponsorship": false}
  salary_expectation text,
  notice_period text,
  willing_to_relocate boolean,
  eeo jsonb not null default '{}'::jsonb,                 -- gender, ethnicity, veteran, disability: user-entered only
  updated_at timestamptz not null default now()
);
create trigger user_preferences_updated before update on user_preferences
  for each row execute function set_updated_at();

-- ------------------------------------------------------ jobs + tracking
create table jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  url text not null,
  title text,
  company text,
  description text,
  analysis jsonb,                             -- structured job profile (see packages/core JobProfile)
  created_at timestamptz not null default now()
);
create index jobs_user_idx on jobs (user_id);

create table applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  job_id uuid references jobs (id) on delete set null,
  company text not null,
  job_title text not null,
  url text,
  status application_status not null default 'draft',
  applied_at date,
  cv_version_id uuid references cv_versions (id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index applications_user_idx on applications (user_id, status);
create trigger applications_updated before update on applications
  for each row execute function set_updated_at();

create table application_answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  application_id uuid not null references applications (id) on delete cascade,
  question text not null,
  question_type text not null,
  answer text,
  status answer_status not null default 'draft',
  confidence text,                            -- 'high' | 'medium' | 'low' | 'none'
  evidence jsonb not null default '[]'::jsonb, -- [{id, label, provenance}]
  missing_info text[] not null default '{}',
  ungrounded_claims text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index application_answers_app_idx on application_answers (application_id);
create trigger application_answers_updated before update on application_answers
  for each row execute function set_updated_at();

-- --------------------------------------------------- row level security
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','documents','cv_versions','experiences','education','skills',
    'projects','achievements','saved_answers','user_preferences','jobs',
    'applications','application_answers'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy %I on %I for all using (user_id = auth.uid()) with check (user_id = auth.uid())',
      t || '_owner', t);
  end loop;
end $$;

-- A user may only attach their own documents / CV versions / jobs to a row.
-- (Foreign keys alone would allow referencing another user's id.)
create function assert_same_owner() returns trigger language plpgsql as $$
declare ref_user uuid;
begin
  if tg_table_name = 'application_answers' then
    select user_id into ref_user from applications where id = new.application_id;
    if ref_user is distinct from new.user_id then
      raise exception 'application belongs to a different user';
    end if;
  elsif tg_table_name = 'applications' then
    if new.cv_version_id is not null then
      select user_id into ref_user from cv_versions where id = new.cv_version_id;
      if ref_user is distinct from new.user_id then
        raise exception 'cv_version belongs to a different user';
      end if;
    end if;
    if new.job_id is not null then
      select user_id into ref_user from jobs where id = new.job_id;
      if ref_user is distinct from new.user_id then
        raise exception 'job belongs to a different user';
      end if;
    end if;
  elsif tg_table_name = 'cv_versions' then
    if new.document_id is not null then
      select user_id into ref_user from documents where id = new.document_id;
      if ref_user is distinct from new.user_id then
        raise exception 'document belongs to a different user';
      end if;
    end if;
  end if;
  return new;
end $$;

create trigger application_answers_owner before insert or update on application_answers
  for each row execute function assert_same_owner();
create trigger applications_owner before insert or update on applications
  for each row execute function assert_same_owner();
create trigger cv_versions_owner before insert or update on cv_versions
  for each row execute function assert_same_owner();

-- ------------------------------------------------------------- storage
insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do nothing;

create policy documents_objects_owner on storage.objects
  for all to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
