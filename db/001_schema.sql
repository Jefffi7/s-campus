-- S.Campus schema. Lives in its own schema so that Supabase's public REST API never exposes it.
create schema if not exists campusiq;
set local search_path = campusiq, public;

create type user_role as enum ('student','teacher','admin');
create type room_kind as enum ('classroom','laboratory','computer_lab','library','seminar_hall','facility');
create type attendance_status as enum ('present','late','absent');
create type verification_status as enum ('verified','simulated','manual','pending_review','not_marked');
create type report_status as enum ('reported','under_review','assigned','in_progress','resolved');
create type transfer_status as enum ('pending','completed','rejected');
create type request_status as enum ('pending','fulfilled','partially_fulfilled','rejected');

create table settings (
  id int primary key default 1 check (id = 1),
  college_name text not null,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  radius_m int not null default 300 check (radius_m between 25 and 10000),
  max_accuracy_m int not null default 150 check (max_accuracy_m between 10 and 5000),
  timezone text not null default 'UTC',
  open_early_min int not null default 10 check (open_early_min between 0 and 60),
  late_after_min int not null default 10 check (late_after_min between 0 and 120),
  window_min int not null default 30 check (window_min between 5 and 240),
  threshold_pct int not null default 75 check (threshold_pct between 0 and 100),
  require_session_code boolean not null default false,
  demo_mode boolean not null default false,
  check (late_after_min <= window_min)
);

create table users (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 2 and 80),
  email text not null unique check (email = lower(email)),
  role user_role not null,
  department text not null default '',
  active boolean not null default true,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
-- Kept apart from users so the application role can never read password hashes.
create table user_credentials (
  user_id uuid primary key references users on delete cascade,
  password_hash text not null
);
create table login_sessions (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  expires_at timestamptz not null
);
create index on login_sessions (user_id);
create table rate_limits (
  key text primary key,
  hits int not null,
  resets_at timestamptz not null
);

create table class_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  department text not null,
  semester int not null check (semester between 1 and 12)
);
create table students (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references users on delete cascade,
  student_number text not null unique,
  class_group_id uuid not null references class_groups,
  consent_status text not null default 'not_given' check (consent_status in ('not_given','given','withdrawn')),
  consent_at timestamptz
);
create index on students (class_group_id);
-- Holds only an opaque reference issued by a verification provider. Never photographs or raw templates.
create table biometric_references (
  student_id uuid primary key references students on delete cascade,
  provider text not null,
  face_reference_id text not null,
  created_at timestamptz not null default now()
);
create table teachers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references users on delete cascade,
  department text not null
);

create table buildings (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text not null unique check (length(code) between 1 and 6),
  description text not null default '',
  number_of_floors int not null check (number_of_floors between 1 and 12),
  pos_x real not null default 0 check (pos_x between -40 and 40),
  pos_z real not null default 0 check (pos_z between -40 and 40),
  width real not null default 12 check (width between 6 and 24),
  depth real not null default 8 check (depth between 6 and 24)
);
create table classrooms (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references buildings on delete restrict,
  name text not null,
  kind room_kind not null default 'classroom',
  floor int not null check (floor >= 1),
  capacity int not null check (capacity between 1 and 2000),
  department text not null default '',
  available boolean not null default true,
  unavailable_reason text,
  unique (building_id, name)
);
create index on classrooms (building_id, floor);
create table teacher_classrooms (
  teacher_id uuid not null references teachers on delete cascade,
  classroom_id uuid not null references classrooms on delete cascade,
  primary key (teacher_id, classroom_id)
);

create table resources (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  category text not null,
  model text not null default 'generic'
);
create sequence inventory_code_seq;
create table classroom_inventory (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default 'INV-' || lpad(nextval('campusiq.inventory_code_seq')::text, 4, '0'),
  classroom_id uuid not null references classrooms on delete cascade,
  resource_id uuid not null references resources on delete restrict,
  required_quantity int not null default 0 check (required_quantity >= 0),
  working_quantity int not null default 0 check (working_quantity >= 0),
  damaged_quantity int not null default 0 check (damaged_quantity >= 0),
  maintenance_quantity int not null default 0 check (maintenance_quantity >= 0),
  unavailable_quantity int not null default 0 check (unavailable_quantity >= 0),
  reserved_quantity int not null default 0 check (reserved_quantity >= 0),
  quantity int generated always as (working_quantity + damaged_quantity + maintenance_quantity + unavailable_quantity) stored,
  updated_at timestamptz not null default now(),
  unique (classroom_id, resource_id),
  check (reserved_quantity <= working_quantity)
);
create index on classroom_inventory (resource_id);

create table timetables (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references classrooms on delete restrict,
  teacher_id uuid not null references teachers on delete restrict,
  class_group_id uuid not null references class_groups on delete restrict,
  subject text not null,
  day_of_week int not null check (day_of_week between 1 and 7),
  start_time time not null,
  end_time time not null,
  check (end_time > start_time)
);
create index on timetables (day_of_week, class_group_id);
create index on timetables (teacher_id, day_of_week);
create index on timetables (classroom_id, day_of_week);

create table attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  timetable_id uuid not null references timetables on delete restrict,
  session_date date not null,
  status text not null default 'open' check (status in ('open','closed')),
  opened_at timestamptz not null default now(),
  late_after timestamptz not null,
  closes_at timestamptz not null,
  opened_by uuid references users on delete set null,
  unique (timetable_id, session_date)
);
create index on attendance_sessions (session_date);
create sequence attendance_code_seq;
create table attendance_records (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default 'ATT-' || lpad(nextval('campusiq.attendance_code_seq')::text, 6, '0'),
  session_id uuid not null references attendance_sessions on delete cascade,
  student_id uuid not null references students on delete cascade,
  attendance_status attendance_status not null,
  verification_status verification_status not null,
  distance_m int,
  marked_at timestamptz,
  unique (session_id, student_id)
);
create index on attendance_records (student_id);
create table verification_attempts (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references attendance_sessions on delete cascade,
  student_id uuid not null references students on delete cascade,
  step text not null check (step in ('location','code','identity')),
  passed boolean not null,
  simulated boolean not null default false,
  reason text not null default '',
  distance_m int,
  created_at timestamptz not null default now()
);
create index on verification_attempts (session_id, student_id, created_at desc);
create table attendance_corrections (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references attendance_sessions on delete cascade,
  student_id uuid not null references students on delete cascade,
  kind text not null check (kind in ('correction','manual_verification')),
  requested_status attendance_status not null default 'present',
  reason text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_by uuid references users on delete set null,
  decision_note text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index one_pending_correction on attendance_corrections (session_id, student_id) where status = 'pending';

create sequence request_code_seq;
create table resource_requests (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default 'REQ-' || lpad(nextval('campusiq.request_code_seq')::text, 4, '0'),
  requested_by uuid not null references users on delete cascade,
  classroom_id uuid not null references classrooms on delete cascade,
  resource_id uuid not null references resources on delete restrict,
  quantity int not null check (quantity between 1 and 500),
  fulfilled_quantity int not null default 0 check (fulfilled_quantity >= 0),
  priority text not null default 'normal' check (priority in ('low','normal','high')),
  reason text not null default '',
  status request_status not null default 'pending',
  decided_by uuid references users on delete set null,
  decision_note text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index on resource_requests (status);
create sequence transfer_code_seq;
create table resource_transfers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default 'TRF-' || lpad(nextval('campusiq.transfer_code_seq')::text, 4, '0'),
  request_id uuid references resource_requests on delete set null,
  source_classroom uuid not null references classrooms on delete cascade,
  destination_classroom uuid not null references classrooms on delete cascade,
  resource_id uuid not null references resources on delete restrict,
  quantity int not null check (quantity > 0),
  requested_by uuid references users on delete set null,
  approved_by uuid references users on delete set null,
  status transfer_status not null,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (source_classroom <> destination_classroom)
);
create index on resource_transfers (status, created_at desc);

create table maintenance_images (
  id uuid primary key default gen_random_uuid(),
  mime text not null check (mime in ('image/jpeg','image/png','image/webp')),
  bytes bytea not null check (octet_length(bytes) <= 3145728),
  uploaded_by uuid not null references users on delete cascade,
  created_at timestamptz not null default now()
);
create sequence report_code_seq;
create table maintenance_reports (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default 'MNT-' || lpad(nextval('campusiq.report_code_seq')::text, 4, '0'),
  classroom_id uuid not null references classrooms on delete cascade,
  resource_id uuid not null references resources on delete restrict,
  quantity int not null default 1 check (quantity between 1 and 200),
  reported_by uuid not null references users on delete cascade,
  description text not null,
  image_id uuid references maintenance_images on delete set null,
  status report_status not null default 'reported',
  -- true while these units are held out of working inventory
  confirmed boolean not null default false,
  assigned_to text,
  outcome text check (outcome in ('repaired','retired','dismissed')),
  resolution_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on maintenance_reports (status);
create index on maintenance_reports (classroom_id);

create table audit_logs (
  id bigint generated always as identity primary key,
  user_id uuid references users on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on audit_logs (entity_type, entity_id, created_at desc);

-- Names only, so any signed-in user can see who teaches a class without reading the users table.
create view people as select id, name, role from users;

-- Change notifications. The payload is only the table name, so it carries no data.
create function notify_change() returns trigger language plpgsql as $$
begin perform pg_notify('campusiq', tg_table_name); return null; end $$;
do $$ declare t text; begin
  foreach t in array array['settings','users','students','buildings','classrooms','teacher_classrooms','resources',
    'classroom_inventory','timetables','attendance_sessions','attendance_records','attendance_corrections',
    'verification_attempts','resource_requests','resource_transfers','maintenance_reports'] loop
    execute format('create trigger notify_%1$s after insert or update or delete on %1$s for each statement execute function notify_change()', t);
  end loop;
end $$;
