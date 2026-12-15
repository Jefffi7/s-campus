-- Moves an existing sample college to the new reference campus. People, attendance and stock are kept.
-- Every update matches the old sample names, so a real college is left alone.
set local search_path = campusiq, public;
update settings set latitude = 10.0601, longitude = 76.4596 where college_name = 'Sample College' and latitude = 12.9716 and longitude = 77.5946;
update settings set timezone = 'Asia/Kolkata', college_name = 'Jai Bharath Arts and Science College' where college_name = 'Sample College';
update buildings b set name = n.name, code = n.code, description = n.description, pos_x = n.x, pos_z = n.z, width = n.w, depth = 8 from (values
  ('Newton Block', 'Academic Block', 'A', 'Four floors of lecture classrooms behind blue glass corners.', -10, -9, 17),
  ('Turing Block', 'Main Block', 'M', 'The columned entrance, with laboratories and teaching rooms.', 9, 9, 14),
  ('The Commons', 'Palm Court Block', 'P', 'Library, seminar hall and student space beside the paved court.', 11, -9, 14)
) n(old, name, code, description, x, z, w) where b.name = n.old;
update classrooms set name = replace(name, 'Classroom T-', 'Classroom M-') where name like 'Classroom T-%' and building_id in (select id from buildings where code = 'M');
update classrooms set name = 'Forensics Laboratory' where name = 'Physics Laboratory' and building_id in (select id from buildings where name = 'Main Block');
create temp table dep (old text, new text) on commit drop;
insert into dep values ('Physics', 'Cyber Forensics'), ('Electronics', 'Computer Science'), ('Mechanical', 'Computer Applications'), ('Mathematics', 'Management Studies');
update classrooms c set department = d.new from dep d, buildings b where c.department = d.old and b.id = c.building_id and b.name in ('Academic Block', 'Main Block', 'Palm Court Block');

create temp table grp (old text, new text, dept text, prefix text) on commit drop;
insert into grp values ('CSE-3A', 'BCA-S5', 'Computer Applications', 'BCA'), ('ECE-3A', 'CS-S5', 'Computer Science', 'CS'), ('MEC-3A', 'CF-S5', 'Cyber Forensics', 'CF');
create temp table sub (grp text, old text, new text) on commit drop;
insert into sub values
  ('CSE-3A', 'Data Structures', 'Operating Systems'), ('CSE-3A', 'Database Systems', 'Linux Administration'), ('CSE-3A', 'Operating Systems', 'C Programming'), ('CSE-3A', 'Discrete Mathematics', 'Machine Learning'), ('CSE-3A', 'Engineering Physics', 'Data Science'),
  ('ECE-3A', 'Signals and Systems', 'Data Structures'), ('ECE-3A', 'Digital Electronics', 'Database Management Systems'), ('ECE-3A', 'Mathematics III', 'Data Analytics'), ('ECE-3A', 'Programming in C', 'Computer Networks'), ('ECE-3A', 'Applied Physics', 'Web Technologies'),
  ('MEC-3A', 'Thermodynamics', 'Ethical Hacking'), ('MEC-3A', 'Engineering Mechanics', 'Cryptography'), ('MEC-3A', 'Mathematics III', 'Cyber Law'), ('MEC-3A', 'Materials Physics', 'Digital Forensics'), ('MEC-3A', 'Programming Basics', 'Network Security');
update timetables t set subject = s.new from class_groups g, sub s where g.id = t.class_group_id and s.grp = g.name and s.old = t.subject;
update users u set department = m.dept from students s, class_groups g, grp m where s.user_id = u.id and g.id = s.class_group_id and m.old = g.name;
update students s set student_number = 'JB-' || m.prefix || '-' || substring(s.student_number from '[0-9]+$') from class_groups g, grp m where g.id = s.class_group_id and m.old = g.name and s.student_number like 'SC-%';
update class_groups g set name = m.new, department = m.dept from grp m where g.name = m.old;
create temp table tea (name text, dept text) on commit drop;
insert into tea values ('Elena Marchetti', 'Computer Applications'), ('Samuel Okoro', 'Computer Science'), ('Priya Raman', 'Management Studies'), ('Jonas Feldt', 'Cyber Forensics'), ('Mei-Ling Zhao', 'Computer Science'), ('Tomás Herrera', 'Cyber Forensics');
update teachers t set department = x.dept from users u, tea x where u.id = t.user_id and u.is_demo and x.name = u.name;
update users u set department = x.dept from tea x where u.is_demo and u.role = 'teacher' and x.name = u.name;
update resource_requests set reason = 'Three lab groups share machines during the disk imaging practical.' where reason = 'Three lab groups share machines during the data logging experiment.';
