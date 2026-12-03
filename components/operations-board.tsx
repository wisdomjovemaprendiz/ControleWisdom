"use client";
import { CompactDialog } from "./compact-dialog";
import { shiftDay } from "@/lib/management-dashboard";
import { ManagementOverview } from "./management-overview";
import { classFrame } from "@/lib/class-appearance";
import { OccupancyBar } from "./occupancy-bar";
import { studentDisplayName } from "@/lib/domain";
import { StudentAvatar } from "./student-avatar";
import { BirthdaysPanel } from "./birthdays-panel";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronRight,
  ClipboardCheck,
  Filter,
  Plus,
  Search,
} from "lucide-react";
import {
  type Store,
  type Profile,
  type Student,
  type CourseClass,
  type Lesson,
  today,
  displayDate,
  frequency,
  labels,
} from "@/lib/domain";
import { classLessons } from "@/lib/operations";
interface Props {
  store: Store;
  historyStore?: Store;
  profile: Profile;
  unit: string;
  classes: CourseClass[];
  onClass: (id: string, date?: string) => void;
  onStudent: (s: Student) => void;
  onAction: (kind: string, s?: Student) => void;
  onPage: (page: string) => void;
  onMessage: (lesson: Lesson) => void;
}
export function OperationsBoard({
  store,
  historyStore,
  profile,
  unit,
  classes,
  onClass,
  onStudent,
  onAction,
  onPage,
  onMessage,
}: Props) {
  const [selected, setSelected] = useState(""),
    [tab, setTab] = useState("all"),
    [search, setSearch] = useState(""),
    [from, setFrom] = useState(() => shiftDay(today(), -29)),
    [to, setTo] = useState(today);
  const scopeClasses = classes.filter(
    (c) => profile.role !== "professor" || c.teacher_id === profile.id,
  );
  const students = store.students.filter(
      (s) =>
        (s.enrollment_mode === "individual" &&
          (unit === "all" || s.unit_id === unit)) ||
        classes.some((c) => c.id === s.class_id),
    ),
    active = students.filter((s) => s.status === "ativo");
  const inPeriod = (date: string) => date >= from && date <= to;
  const classesWithAttendance = new Set(
    store.lessons
      .filter((lesson) => inPeriod(lesson.date))
      .map((lesson) => lesson.class_id),
  );
  const list = scopeClasses.filter(
    (c) =>
      (tab === "all" ||
        (tab === "pending"
          ? !classesWithAttendance.has(c.id)
          : active.filter((s) => s.class_id === c.id).length / c.capacity <
            0.4)) &&
      `${c.name} ${c.teacher} ${c.course}`
        .toLocaleLowerCase("pt-BR")
        .includes(search.toLocaleLowerCase("pt-BR")),
  );
  const focus = scopeClasses.find((c) => c.id === selected);
  const focusStudents = active.filter((s) => s.class_id === focus?.id);
  const lessons = focus
    ? classLessons(store, focus.id)
        .filter((lesson) => inPeriod(lesson.date))
        .reverse()
    : [];
  const record = lessons.find((lesson) => lesson.date === to);
  const lessonIds = new Set(lessons.map((lesson) => lesson.id));
  const marksByStudent = new Map<string, Store["attendance"]>();
  for (const mark of store.attendance) {
    if (!lessonIds.has(mark.lesson_id)) continue;
    const marks = marksByStudent.get(mark.student_id);
    if (marks) marks.push(mark);
    else marksByStudent.set(mark.student_id, [mark]);
  }
  const periodFields = (
    <div className="journal-period" role="group" aria-label="Período do diário">
      <label className="board-date">
        <span>De</span>
        <input
          type="date"
          value={from}
          max={today()}
          onChange={(event) => {
            const value = event.target.value;
            if (!value || value > today()) return;
            setFrom(value);
            if (value > to) setTo(value);
          }}
        />
      </label>
      <label className="board-date">
        <span>Até</span>
        <input
          type="date"
          value={to}
          max={today()}
          onChange={(event) => {
            const value = event.target.value;
            if (!value || value > today()) return;
            setTo(value);
            if (value < from) setFrom(value);
          }}
        />
      </label>
    </div>
  );
  const pendingCount = scopeClasses.filter(
    (c) => !classesWithAttendance.has(c.id),
  ).length;
  return (
    <div className="operations-board">
      <ManagementOverview
        store={store}
        historyStore={historyStore || store}
        profile={profile}
        unit={unit}
        onStudent={onStudent}
        onAction={onAction}
        onPage={onPage}
      />
      <details className="operational-class-directory">
        <summary>
          Consultar diário de turmas <span>{scopeClasses.length} turmas</span>
        </summary>
        <section className="class-register">
          <div className="section-caption">
            <span className="index-label">01 / OPERAÇÃO</span>
            <span>DIÁRIO DE CLASSE</span>
          </div>
          <div className="register-title">
            <div>
              <h2>
                {profile.role === "professor"
                  ? "Minhas turmas"
                  : "Quadro de turmas"}
              </h2>
            </div>
            {!focus && periodFields}
          </div>
          <div className="register-toolbar">
            <div
              className="board-tabs"
              role="group"
              aria-label="Filtrar quadro de turmas"
            >
              <button
                className={tab === "all" ? "selected" : ""}
                onClick={() => setTab("all")}
              >
                Todas <b>{scopeClasses.length}</b>
              </button>
              <button
                className={tab === "pending" ? "selected" : ""}
                onClick={() => setTab("pending")}
              >
                Sem chamada <b>{pendingCount}</b>
              </button>
              <button
                className={tab === "vacancies" ? "selected" : ""}
                onClick={() => setTab("vacancies")}
              >
                Baixa ocupação
              </button>
            </div>
            <label className="board-search">
              <Search size={16} />
              <input
                aria-label="Buscar turma no quadro"
                placeholder="Turma ou professor"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
          </div>
          <div className="board-table-wrap">
            <table className="board-table">
              <thead>
                <tr>
                  <th>TURMA / HORÁRIO</th>
                  <th>PROFESSOR</th>
                  <th>ALUNOS</th>
                  <th>CHAMADAS NO PERÍODO</th>
                  <th>
                    <span className="sr-only">Selecionar</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((c, i) => {
                  const count = active.filter(
                      (s) => s.class_id === c.id,
                    ).length,
                    done = classesWithAttendance.has(c.id);
                  return (
                    <tr
                      key={c.id}
                      className={`class-colored-row ${focus?.id === c.id ? "focused" : ""}`}
                      style={classFrame(c)}
                    >
                      <td>
                        <button
                          className="class-selector"
                          onClick={() => setSelected(c.id)}
                          aria-haspopup="dialog"
                        >
                          <span className="row-number">
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          <span>
                            <strong>{c.name}</strong>
                            <small>{c.schedule}</small>
                          </span>
                        </button>
                      </td>
                      <td>
                        {c.teacher}
                        <small>
                          {store.units.find((u) => u.id === c.unit_id)?.name}
                        </small>
                      </td>
                      <td>
                        <span className="roster-count">
                          {count}
                          <small> / {c.capacity}</small>
                        </span>
                        <OccupancyBar enrolled={count} capacity={c.capacity} />
                      </td>
                      <td>
                        <span
                          className={`attendance-state ${done ? "done" : "pending"}`}
                        >
                          {done ? <Check size={12} /> : <span />}
                          {done ? "Registrada" : "Sem registro"}
                        </span>
                      </td>
                      <td>
                        <button
                          className="icon-button"
                          aria-label={`Consultar diário de ${c.name}`}
                          aria-haspopup="dialog"
                          onClick={() => setSelected(c.id)}
                        >
                          <ChevronRight size={17} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!list.length && (
              <div className="empty">
                <Filter size={25} />
                <p>Nenhuma turma corresponde a este filtro.</p>
                <button
                  className="text-link"
                  onClick={() => {
                    setTab("all");
                    setSearch("");
                  }}
                >
                  Limpar filtros
                </button>
              </div>
            )}
          </div>
        </section>
      </details>
      {focus && (
        <CompactDialog
          title={`Diário — ${focus.name}`}
          className="class-journal-dialog"
          onClose={() => setSelected("")}
        >
          {periodFields}
          <div className="class-journal class-frame" style={classFrame(focus)}>
            <div className="journal-heading">
              <div>
                <p>
                  {lessons.length
                    ? `${lessons.length} ${lessons.length === 1 ? "aula registrada" : "aulas registradas"} no período`
                    : "Nenhuma aula registrada no período."}
                </p>
              </div>
              <div className="journal-actions">
                {record && (
                  <button
                    className="secondary"
                    onClick={() => {
                      setSelected("");
                      onMessage(record);
                    }}
                  >
                    Resumo da aula <ArrowUpRight size={15} />
                  </button>
                )}
                {profile.role !== "secretaria" && (
                  <button
                    className="primary"
                    onClick={() => {
                      setSelected("");
                      onClass(focus.id, to);
                    }}
                  >
                    <ClipboardCheck size={16} />
                    {record ? "Revisar chamada" : "Fazer chamada"}
                  </button>
                )}
              </div>
            </div>
            <div className="journal-table-wrap">
              <table className="journal-table">
                <thead>
                  <tr>
                    <th>ALUNO</th>
                    {lessons.map((l) => (
                      <th key={l.id}>
                        <button
                          onClick={() => {
                            setSelected("");
                            onClass(focus.id, l.date);
                          }}
                          title={l.topic}
                        >
                          {displayDate(l.date).slice(0, 5)}
                        </button>
                      </th>
                    ))}
                    <th>FREQUÊNCIA</th>
                  </tr>
                </thead>
                <tbody>
                  {focusStudents.map((s) => {
                    const marks = marksByStudent.get(s.id) || [];
                    const byLesson = new Map(
                      marks.map((mark) => [mark.lesson_id, mark.status]),
                    );
                    const rate = frequency({ ...store, attendance: marks });
                    return (
                      <tr key={s.id}>
                        <td>
                          <button
                            className="student-link with-photo"
                            onClick={() => {
                              setSelected("");
                              onStudent(s);
                            }}
                          >
                            <StudentAvatar student={s} size={25} />
                            <span>{studentDisplayName(s)}</span>
                          </button>
                        </td>
                        {lessons.map((l) => {
                          const status = byLesson.get(l.id);
                          return (
                            <td key={l.id}>
                              <span
                                className={`register-mark ${status || "none"}`}
                                aria-label={`${studentDisplayName(s)}, ${displayDate(l.date)}: ${status ? labels[status] : "Sem registro"}`}
                                title={status ? labels[status] : "Sem registro"}
                              >
                                {status
                                  ? {
                                      presente: "P",
                                      falta: "F",
                                      atrasado: "A",
                                      justificado: "J",
                                    }[status]
                                  : "—"}
                              </span>
                            </td>
                          );
                        })}
                        <td className="frequency-value">
                          {rate === null ? "—" : `${rate}%`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {!focusStudents.length && (
              <p className="journal-empty">
                Nenhum aluno ativo. Vincule matrículas a esta turma.
              </p>
            )}
            <div className="journal-legend">
              <span>
                <b className="register-mark presente">P</b> Presente
              </span>
              <span>
                <b className="register-mark falta">F</b> Falta
              </span>
              <span>
                <b className="register-mark atrasado">A</b> Atrasado
              </span>
              <span>
                <b className="register-mark justificado">J</b> Justificado
              </span>
            </div>
          </div>
        </CompactDialog>
      )}
      <details className="operational-birthdays">
        <summary>Aniversariantes</summary>
        <BirthdaysPanel
          store={store}
          students={students}
          onStudent={onStudent}
        />
      </details>
      <div className="operational-shortcuts">
        <span>ACESSO DIRETO</span>
        <button onClick={() => onAction("student")}>
          <Plus size={17} /> Matrícula expressa <ArrowRight size={16} />
        </button>
        <button onClick={() => onPage("pedagogy")}>
          <BookOpen size={17} /> Registro pedagógico <ArrowRight size={16} />
        </button>
        <button onClick={() => onPage("reports")}>
          <ArrowUpRight size={17} /> Relatórios da unidade{" "}
          <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
}
