-- On a public site anyone can press a demo button, so demo accounts there see sample people only, never real ones.
set local search_path = campusiq, public;
create function demo_viewer() returns boolean language sql stable as $$ select coalesce(current_setting('app.demo_viewer', true), '') = 'on' $$;
create or replace view people as select id, name, role from users where is_demo or not demo_viewer();

create policy hide_real_users on users as restrictive for all to campus_app using (is_demo or not demo_viewer());
create policy hide_real_students on students as restrictive for all to campus_app using (not demo_viewer() or exists (select from people p where p.id = user_id));
create policy hide_real_teachers on teachers as restrictive for all to campus_app using (not demo_viewer() or exists (select from people p where p.id = user_id));
-- Log details can hold names.
create policy hide_real_log on audit_logs as restrictive for select to campus_app using (not demo_viewer() or exists (select from people p where p.id = user_id));
