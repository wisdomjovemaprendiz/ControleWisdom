begin;

alter table public.students
  add column in_leveling boolean not null default false,
  add constraint students_leveling_in_class_mode
    check (not in_leveling or enrollment_mode = 'class');

create or replace function public.save_lesson_attendance(lesson_data jsonb,attendance_data jsonb) returns void language plpgsql security invoker set search_path='' as $$
declare l public.lessons; row public.attendance; eligible uuid[]; roster_count integer; total integer; occurrence jsonb; occurrence_ids uuid[] := array[]::uuid[];
begin
 l:=jsonb_populate_record(null::public.lessons,lesson_data);
 if not public.can_teach_context(l.class_id,l.student_id) or not public.can_access(l.unit_id) or l.teacher_id<>auth.uid() then raise exception 'Sem permissão para esta chamada.';end if;
 if l.student_id is not null and l.duration_minutes is null then raise exception 'Informe a duração da aula individual.';end if;
 if exists(select 1 from public.lessons x where x.id=l.id and (x.class_id is distinct from l.class_id or x.student_id is distinct from l.student_id or x.unit_id<>l.unit_id or x.date<>l.date)) then raise exception 'Não altere o vínculo de uma aula existente.';end if;
 if l.date>current_date then raise exception 'Data futura não permitida.';end if;
 select count(*), coalesce(array_agg(s.id) filter (where not s.in_leveling), '{}')
 into roster_count, eligible
 from public.students s
 where ((l.class_id is not null and s.class_id=l.class_id)
   or (l.class_id is null and s.id=l.student_id and s.enrollment_mode='individual'))
   and s.unit_id=l.unit_id and s.archived_at is null and s.status='ativo';

 total:=cardinality(eligible);
 if roster_count=0 or jsonb_typeof(attendance_data) is distinct from 'array'
   or jsonb_array_length(attendance_data)<>total then
   raise exception 'Registre a situação de todos os alunos fora do nivelamento. Atualize a chamada se a turma mudou.';
 end if;
 if (select count(distinct x.student_id) from jsonb_populate_recordset(null::public.attendance,attendance_data) x)<>total then raise exception 'Alunos duplicados.';end if;
 insert into public.lessons select l.* on conflict(id) do update set topic=excluded.topic,teacher=excluded.teacher,teacher_id=excluded.teacher_id,closed=excluded.closed,duration_minutes=excluded.duration_minutes;
 for row in select * from jsonb_populate_recordset(null::public.attendance,attendance_data) loop
 if row.lesson_id is distinct from l.id or row.unit_id is distinct from l.unit_id
   or row.student_id is null or not(row.student_id=any(eligible)) then
   raise exception 'Presença inválida. Atualize a chamada se a turma mudou.';
 end if;
 insert into public.attendance(id,unit_id,lesson_id,student_id,status,arrival_time,justification) values(row.id,row.unit_id,row.lesson_id,row.student_id,row.status,coalesce(row.arrival_time,''),coalesce(row.justification,'')) on conflict(lesson_id,student_id) do update set status=excluded.status,arrival_time=excluded.arrival_time,justification=excluded.justification;
 end loop;
 if lesson_data ? 'occurrences' then
  if jsonb_typeof(lesson_data->'occurrences') <> 'array' or jsonb_array_length(lesson_data->'occurrences')>501 then raise exception 'Ocorrências inválidas.';end if;
  for occurrence in select * from jsonb_array_elements(lesson_data->'occurrences') loop
   if (occurrence->>'id')::uuid=any(occurrence_ids) then raise exception 'Ocorrência duplicada.';end if;
   if exists(select 1 from public.occurrences o where o.id=(occurrence->>'id')::uuid and (o.lesson_id<>l.id or o.student_id is distinct from nullif(occurrence->>'student_id','')::uuid)) then raise exception 'Não altere o vínculo de uma ocorrência.';end if;
   occurrence_ids:=array_append(occurrence_ids,(occurrence->>'id')::uuid);
   insert into public.occurrences(id,unit_id,lesson_id,student_id,codes,notes,author_id,author_name)
   values((occurrence->>'id')::uuid,l.unit_id,l.id,nullif(occurrence->>'student_id','')::uuid,array(select jsonb_array_elements_text(occurrence->'codes')),coalesce(occurrence->>'notes',''),auth.uid(),(select name from public.profiles where id=auth.uid()))
   on conflict(id) do update set codes=excluded.codes,notes=excluded.notes;
  end loop;
  delete from public.occurrences where lesson_id=l.id and not(id=any(occurrence_ids));
 end if;
end $$;
notify pgrst,'reload schema';
commit;
