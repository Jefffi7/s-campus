-- Only the teacher who takes a class can open its attendance session. Administrators cannot.
set local search_path = campusiq, public;
drop policy teacher_sessions on attendance_sessions;
create policy teacher_sessions on attendance_sessions for insert to campus_app with check (
  urole() = 'teacher' and exists (select from timetables t where t.id = timetable_id and t.teacher_id = my_teacher_id()));
