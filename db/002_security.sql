-- Row-level security. Requests run as campus_app with the caller's id and role set for the transaction.
set local search_path = campusiq, public;
do $$ begin
  if not exists (select from pg_roles where rolname = 'campus_app') then create role campus_app nologin; end if;
  execute format('grant campus_app to %I', current_user);
end $$;

create function uid() returns uuid language sql stable as $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;
create function urole() returns text language sql stable as $$ select coalesce(current_setting('app.role', true), '') $$;
-- security definer: these look up the caller's own rows without recursing into policies
create function my_student_id() returns uuid language sql stable security definer set search_path = campusiq as
  $$ select id from students where user_id = uid() $$;
create function my_group_id() returns uuid language sql stable security definer set search_path = campusiq as
  $$ select class_group_id from students where user_id = uid() $$;
create function my_teacher_id() returns uuid language sql stable security definer set search_path = campusiq as
  $$ select id from teachers where user_id = uid() $$;
create function teaches_session(s uuid) returns boolean language sql stable security definer set search_path = campusiq as
  $$ select exists (select from attendance_sessions a join timetables t on t.id = a.timetable_id
       where a.id = s and t.teacher_id = my_teacher_id()) $$;
create function teaches_group(g uuid) returns boolean language sql stable security definer set search_path = campusiq as
  $$ select exists (select from timetables where class_group_id = g and teacher_id = my_teacher_id()) $$;
create function teaches_user(u uuid) returns boolean language sql stable security definer set search_path = campusiq as
  $$ select exists (select from students where user_id = u and teaches_group(class_group_id)) $$;

grant usage on schema campusiq to campus_app;
grant select on all tables in schema campusiq to campus_app;
revoke all on user_credentials, login_sessions, rate_limits from campus_app;
grant usage on all sequences in schema campusiq to campus_app;
-- No update or delete on audit_logs for anyone but the owner: the trail is append-only.
grant insert on audit_logs to campus_app;
grant insert, update on settings, users, students, teachers, classroom_inventory, attendance_records,
  attendance_corrections, resource_requests, resource_transfers, maintenance_reports, attendance_sessions to campus_app;
grant insert, update, delete on buildings, classrooms, resources, timetables, class_groups, teacher_classrooms to campus_app;
grant delete on classroom_inventory, biometric_references to campus_app;
grant insert on maintenance_images, biometric_references to campus_app;

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'campusiq' loop
    execute format('alter table %I enable row level security', t);
  end loop;
  -- Shared campus information: everyone signed in reads, only administrators write.
  foreach t in array array['settings','buildings','classrooms','resources','classroom_inventory','timetables','class_groups','teacher_classrooms'] loop
    execute format('create policy read_all on %I for select to campus_app using (uid() is not null)', t);
    execute format('create policy admin_write on %I for all to campus_app using (urole() = ''admin'') with check (urole() = ''admin'')', t);
  end loop;
end $$;

create policy read_users on users for select to campus_app using (id = uid() or urole() = 'admin' or (urole() = 'teacher' and teaches_user(id)));
create policy admin_users on users for all to campus_app using (urole() = 'admin') with check (urole() = 'admin');
create policy read_students on students for select to campus_app using (user_id = uid() or urole() = 'admin' or (urole() = 'teacher' and teaches_group(class_group_id)));
create policy admin_students on students for all to campus_app using (urole() = 'admin') with check (urole() = 'admin');
create policy own_consent on students for update to campus_app using (user_id = uid()) with check (user_id = uid() and class_group_id = my_group_id());
create policy read_teachers on teachers for select to campus_app using (uid() is not null);
create policy admin_teachers on teachers for all to campus_app using (urole() = 'admin') with check (urole() = 'admin');
-- Biometric references: the student only. Not teachers, not administrators.
create policy own_biometric on biometric_references for all to campus_app using (student_id = my_student_id()) with check (student_id = my_student_id());

create policy read_sessions on attendance_sessions for select to campus_app using (
  urole() = 'admin' or exists (select from timetables t where t.id = timetable_id and (t.teacher_id = my_teacher_id() or t.class_group_id = my_group_id())));
create policy teacher_sessions on attendance_sessions for insert to campus_app with check (
  urole() = 'admin' or exists (select from timetables t where t.id = timetable_id and t.teacher_id = my_teacher_id()));
create policy teacher_sessions_upd on attendance_sessions for update to campus_app using (urole() = 'admin' or teaches_session(id));

-- Students can read but never write attendance: marking goes through the verified server path.
create policy read_records on attendance_records for select to campus_app using (student_id = my_student_id() or urole() = 'admin' or teaches_session(session_id));
create policy staff_records_ins on attendance_records for insert to campus_app with check (urole() = 'admin' or teaches_session(session_id));
create policy staff_records_upd on attendance_records for update to campus_app using (urole() = 'admin' or teaches_session(session_id));
create policy read_attempts on verification_attempts for select to campus_app using (student_id = my_student_id() or urole() = 'admin' or teaches_session(session_id));
create policy read_corrections on attendance_corrections for select to campus_app using (student_id = my_student_id() or urole() = 'admin' or teaches_session(session_id));
create policy ask_correction on attendance_corrections for insert to campus_app with check (student_id = my_student_id() and status = 'pending' and decided_by is null);
create policy decide_correction on attendance_corrections for update to campus_app using (urole() = 'admin' or teaches_session(session_id));

create policy read_requests on resource_requests for select to campus_app using (requested_by = uid() or urole() = 'admin');
create policy ask_resource on resource_requests for insert to campus_app with check (requested_by = uid() and status = 'pending' and urole() in ('teacher','admin'));
create policy decide_request on resource_requests for update to campus_app using (urole() = 'admin');
create policy read_transfers on resource_transfers for select to campus_app using (urole() in ('teacher','admin'));
create policy admin_transfers_ins on resource_transfers for insert to campus_app with check (urole() = 'admin');
create policy admin_transfers_upd on resource_transfers for update to campus_app using (urole() = 'admin');

create policy read_reports on maintenance_reports for select to campus_app using (reported_by = uid() or urole() in ('teacher','admin'));
create policy file_report on maintenance_reports for insert to campus_app with check (reported_by = uid() and status = 'reported' and not confirmed);
create policy admin_reports on maintenance_reports for update to campus_app using (urole() = 'admin');
create policy read_images on maintenance_images for select to campus_app using (uploaded_by = uid() or urole() in ('teacher','admin'));
create policy add_image on maintenance_images for insert to campus_app with check (uploaded_by = uid());

create policy read_audit on audit_logs for select to campus_app using (urole() = 'admin');
create policy write_audit on audit_logs for insert to campus_app with check (user_id = uid());
-- Twin status needs a per-room count of open reports without exposing who reported what.
create view open_issues as select classroom_id, resource_id, count(*)::int as reports, sum(quantity)::int as units
  from maintenance_reports where status <> 'resolved' group by 1, 2;
grant select on open_issues, people to campus_app;
