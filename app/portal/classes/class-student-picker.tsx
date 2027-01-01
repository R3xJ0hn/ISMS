"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Plus, RotateCcw, Search, UserRoundPlus, UsersRound, X } from "lucide-react";
import { StudentIdentity } from "@/components/portal/student-identity";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { classRosterImportMaxRows, type ClassRosterStudent } from "@/lib/classes/roster-import";
import { filterTableRows } from "@/lib/table";
import { ClassRosterImportDialog } from "./class-roster-import-dialog";

type ClassStudentOption = ClassRosterStudent & { name: string; userImage?: string | null };

type Props = {
  students: readonly ClassStudentOption[];
  selectedIds: readonly string[];
  originalIds: readonly string[];
  disabled?: boolean;
  error?: string;
  onChange: (ids: string[]) => void;
};

const resultLimit = 20;

function RosterIdentity({ student }: { student: ClassStudentOption }) {
  return (
    <StudentIdentity
      id={student.id}
      name={student.name}
      imageUrl={student.userImage}
      nameClassName="block text-sm font-medium"
      secondary={<span className="block text-xs text-muted-foreground tabular-nums">{student.studentNumber || "No student number"}</span>}
    />
  );
}

export function ClassStudentPicker({ students, selectedIds, originalIds, disabled = false, error, onChange }: Props) {
  const id = useId();
  const listId = `${id}-results`;
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const rosterRef = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const original = useMemo(() => new Set(originalIds), [originalIds]);
  const added = selectedIds.filter((id) => !original.has(id));
  const retained = originalIds.filter((id) => selectedSet.has(id));
  const removedCount = originalIds.length - retained.length;
  const changes = [
    added.length > 0 && `${added.length} added`,
    removedCount > 0 && `${removedCount} removed`,
  ].filter(Boolean).join(" · ");
  const studentById = useMemo(() => new Map(students.map((student) => [student.id, student])), [students]);
  const matches = useMemo(() => query.trim() ? filterTableRows(students.filter((student) => !selectedSet.has(student.id)), query,
    (student) => `${student.name} ${student.studentNumber ?? ""}`) : [], [students, selectedSet, query]);
  const options = matches.slice(0, resultLimit);
  const atLimit = selectedIds.length >= classRosterImportMaxRows;
  const searchDisabled = disabled || atLimit || students.length === 0;
  const open = expanded && Boolean(query.trim()) && !searchDisabled;
  const currentIndex = Math.min(activeIndex, options.length - 1);
  const activeId = open && currentIndex >= 0 ? `${id}-option-${currentIndex}` : undefined;

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setExpanded(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  useEffect(() => {
    if (open && currentIndex >= 0) listRef.current?.children.item(currentIndex)?.scrollIntoView?.({ block: "nearest" });
  }, [open, currentIndex, query]);

  function addStudents(ids: string[]) {
    if (searchDisabled) return;
    onChange([...ids, ...selectedIds]);
    rosterRef.current?.scrollTo({ top: 0 });
    setQuery("");
    setExpanded(false);
    setActiveIndex(0);
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      if (open && options[currentIndex]) addStudents([options[currentIndex].id]);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setExpanded(false);
      setActiveIndex(0);
    } else if (event.key === "Tab") {
      setExpanded(false);
    } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && query.trim() && !searchDisabled) {
      event.preventDefault();
      setExpanded(true);
      const direction = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex(!open ? (direction === 1 ? 0 : Math.max(options.length - 1, 0))
        : Math.max(0, Math.min(currentIndex + direction, options.length - 1)));
    } else if (open && (event.key === "Home" || event.key === "End")) {
      event.preventDefault();
      setActiveIndex(event.key === "Home" ? 0 : Math.max(options.length - 1, 0));
    }
  }

  return (
    <section aria-labelledby="class-roster" className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-card shadow-sm">
      <div className="flex min-h-16 flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 @sm:px-5">
        <h2 id="class-roster" className="flex items-center gap-2.5 font-semibold tracking-tight">
          <span className="grid size-9 place-items-center rounded-xl bg-violet-50 text-violet-700 max-[380px]:hidden">
            <UsersRound aria-hidden="true" className="size-[18px]" />
          </span>
          Students
          <span role="status" className="rounded-md bg-violet-50 px-2 py-0.5 text-xs font-semibold text-violet-700 tabular-nums">
            {selectedIds.length}<span className="sr-only"> selected</span>
          </span>
        </h2>
        <ClassRosterImportDialog
          students={students}
          selectedIds={selectedIds}
          disabled={disabled}
          onApply={addStudents}
        />
      </div>
      <input type="hidden" name="studentIds" value="" />
      {selectedIds.map((id) => <input key={id} type="hidden" name="studentIds" value={id} />)}
      <div ref={rootRef} className="relative mx-4 my-4 @sm:mx-5" onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setExpanded(false);
      }}>
        <label htmlFor={id} className="sr-only">Add students</label>
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input ref={inputRef} id={id} type="text" role="combobox" value={query} disabled={searchDisabled}
            autoComplete="off" placeholder="Add by name or student number" className="h-10 rounded-lg pl-9 max-sm:text-sm"
            aria-autocomplete="list" aria-expanded={open} aria-controls={open ? listId : undefined}
            aria-activedescendant={activeId} aria-describedby={`${id}-help`}
            onChange={(event) => { setQuery(event.target.value); setExpanded(true); setActiveIndex(0); }}
            onFocus={() => { if (query.trim()) setExpanded(true); }} onKeyDown={keyDown} />
        </div>
        <p id={`${id}-help`} className={atLimit || !students.length ? "mt-2 text-xs text-muted-foreground" : "sr-only"}>{atLimit ? "This class has reached the limit of 1,000 students. Remove a student to add another."
          : students.length === 0 ? "No saved students are available yet. Add a student through Manage Students."
            : "Search and select a saved student to add them to this class."}</p>
        {open && <div className="absolute top-full right-0 left-0 z-20 mt-1 overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-lg">
          <ul ref={listRef} id={listId} role="listbox" aria-label="Students matching your search" className="max-h-72 overflow-y-auto overscroll-contain p-1">
            {options.map((student, index) => <li key={student.id} id={`${id}-option-${index}`} role="option"
              aria-selected={currentIndex === index} className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 ${currentIndex === index ? "bg-accent text-accent-foreground" : "hover:bg-accent"}`}
              onPointerDown={(event) => event.preventDefault()} onPointerMove={() => setActiveIndex(index)}
              onClick={() => {
                addStudents([student.id]);
                inputRef.current?.focus();
              }}>
                <RosterIdentity student={student} />
                <Plus className="size-4 shrink-0 text-violet-600" aria-hidden="true" />
              </li>)}
          </ul>
          {options.length === 0 && <p role="status" className="px-3 py-4 text-sm text-muted-foreground">No students match your search, or they are already in this class.</p>}
          {matches.length > resultLimit && <p role="status" className="border-t px-3 py-2 text-xs text-muted-foreground">Showing the first {resultLimit} matches. Refine your search to find another student.</p>}
        </div>}
      </div>

      {error && <p id="class-studentIds-error" role="alert" className="px-4 pb-3 text-sm text-destructive @sm:px-5">{error}</p>}
      {changes && (
        <div className="flex flex-wrap items-center justify-between gap-1 bg-violet-50/80 px-4 py-1.5 text-xs text-violet-800 @sm:px-5">
          <span role="status">Unsaved · {changes}</span>
          <Button type="button" size="sm" variant="ghost" disabled={disabled} onClick={() => onChange([...originalIds])}
            className="h-7 gap-1 rounded-md px-2 text-xs hover:bg-violet-100 hover:text-violet-900">
            <RotateCcw aria-hidden="true" className="size-3.5" />Reset roster
          </Button>
        </div>
      )}
      <div className="relative flex-1 border-t border-slate-100 @[48rem]:min-h-64">
        {selectedIds.length ? (
          <ul ref={rosterRef} aria-label="Students in this class" className="max-h-96 divide-y divide-slate-100 overflow-y-auto rounded-b-2xl @[48rem]:absolute @[48rem]:inset-0 @[48rem]:max-h-none">
            {[...added, ...retained].map((studentId) => {
              const student = studentById.get(studentId);
              return (
                <li key={studentId} className="flex min-w-0 items-center gap-3 px-4 py-2.5 hover:bg-slate-50 @sm:px-5">
                  {student ? <RosterIdentity student={student} /> : <span className="text-sm">Unavailable student</span>}
                  <div className="ml-auto flex shrink-0 items-center gap-2">
                    {!original.has(studentId) && <span className="text-xs font-medium text-violet-700">Added</span>}
                    <Button type="button" variant="ghost" size="icon-sm" disabled={disabled}
                      className="rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                      aria-label={`Remove ${student?.name ?? "unavailable student"} from this class`}
                      onClick={() => onChange(selectedIds.filter((id) => id !== studentId))}>
                      <X aria-hidden="true" className="size-4" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="flex h-full flex-col items-center justify-center px-6 py-10 text-center">
            <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-violet-50 text-violet-600">
              <UserRoundPlus aria-hidden="true" className="size-6" />
            </span>
            <p className="text-sm font-semibold">No students added yet</p>
            <p className="mt-1 max-w-64 text-sm leading-5 text-muted-foreground">Search for a student above or upload an Excel roster to add several at once.</p>
          </div>
        )}
      </div>
    </section>
  );
}
