-- Schéma initial — V1 Suivi des frais de scolarité
-- À exécuter dans l'éditeur SQL Supabase ou via la CLI Supabase.

create extension if not exists pgcrypto;

create type subscription_status as enum ('trial', 'active', 'suspended');
create type user_role as enum ('director', 'secretary');
create type student_status as enum ('active', 'left');
create type payment_method as enum ('cash', 'mobile_money', 'other');
create type payment_status as enum ('valid', 'reversed');
create type reminder_rule as enum ('before_due', 'due_day', 'late');

create table schools (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  phone text not null default '',
  city text not null default '',
  subscription_status subscription_status not null default 'trial',
  trial_ends_at date,
  settings jsonb not null default '{
    "reminderRules": {"daysBefore": 3, "dueDay": true, "repeatEveryDays": 7, "maxLateReminders": 3},
    "templates": {
      "before_due": "Bonjour {parent}, rappel de l''école {ecole} : la tranche de {montant} FCFA pour {eleve} ({classe}) est due le {echeance}. Merci.",
      "due_day": "Bonjour {parent}, la tranche de {montant} FCFA pour {eleve} ({classe}) est due aujourd''hui à l''école {ecole}. Merci.",
      "late": "Bonjour {parent}, sauf erreur de notre part, il reste {montant} FCFA à régler pour {eleve} ({classe}) à l''école {ecole}. Merci de passer régulariser ou de nous contacter.",
      "receipt": "École {ecole} : paiement de {montant} FCFA reçu le {date} pour {eleve}. Solde restant : {solde} FCFA. Merci."
    }
  }'::jsonb,
  created_at timestamptz not null default now()
);

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  school_id uuid not null references schools(id) on delete cascade,
  full_name text not null,
  email text not null default '',
  role user_role not null,
  created_at timestamptz not null default now()
);

create table platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  created_at timestamptz not null default now()
);

create table academic_years (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  label text not null,
  start_date date not null,
  end_date date not null,
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  check (end_date >= start_date),
  unique (school_id, label)
);

create table classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  academic_year_id uuid not null references academic_years(id),
  name text not null,
  created_at timestamptz not null default now(),
  unique (school_id, academic_year_id, name)
);

create table students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  first_name text not null,
  last_name text not null,
  class_id uuid not null references classes(id),
  status student_status not null default 'active',
  created_at timestamptz not null default now()
);

create table guardians (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  full_name text not null,
  phone_raw text not null default '',
  phone_e164 text,
  is_primary boolean not null default false,
  whatsapp_consent boolean not null default false,
  consent_date date,
  created_at timestamptz not null default now()
);

create table fee_items (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  class_id uuid not null references classes(id) on delete cascade,
  label text not null,
  amount_xof integer not null check (amount_xof > 0 and amount_xof <= 1000000000),
  created_at timestamptz not null default now(),
  unique (school_id, class_id, label)
);

create table installments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  label text not null,
  due_date date not null,
  amount_xof integer not null check (amount_xof > 0 and amount_xof <= 1000000000),
  position integer not null check (position between 1 and 10),
  created_at timestamptz not null default now()
);

create table adjustments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  amount_xof integer not null check (amount_xof <> 0 and amount_xof between -1000000000 and 1000000000),
  reason text not null check (char_length(reason) >= 3),
  created_at timestamptz not null default now()
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  paid_at date not null,
  amount_xof integer not null check (amount_xof > 0 and amount_xof <= 1000000000),
  method payment_method not null,
  reference text,
  recorded_by uuid not null references profiles(id),
  status payment_status not null default 'valid',
  reversed_of uuid references payments(id),
  reversal_reason text,
  created_at timestamptz not null default now()
);

create table reminders (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  installment_id uuid not null references installments(id) on delete cascade,
  rule_key reminder_rule not null,
  message_text text not null,
  opened_at timestamptz,
  confirmed_sent_at timestamptz,
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now()
);

create table audit_log (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references schools(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  entity text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);

create index students_school_idx on students (school_id);
create index classes_school_idx on classes (school_id);
create index installments_student_idx on installments (student_id);
create index installments_school_due_idx on installments (school_id, due_date);
create index payments_student_idx on payments (student_id);
create index payments_school_date_idx on payments (school_id, paid_at);
create index reminders_school_idx on reminders (school_id);
create index audit_log_school_at_idx on audit_log (school_id, at desc);
