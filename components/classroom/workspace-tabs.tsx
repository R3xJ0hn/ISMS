"use client";

import type { ReactNode } from "react";
import { Tabs } from "radix-ui";

const triggerClassName =
  "relative shrink-0 border-b-2 border-transparent py-4 text-sm font-medium text-muted-foreground transition hover:bg-muted/50 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring data-[state=active]:border-primary data-[state=active]:text-primary";

export function WorkspaceTabs({
  overview,
  classwork,
  students,
  grades,
  defaultTab = "overview",
  classInfo,
}: {
  overview: ReactNode;
  classwork?: ReactNode;
  students?: ReactNode;
  grades: ReactNode;
  defaultTab?: "overview" | "classwork" | "students" | "grades";
  classInfo?: { subjectName: string; classCode: string; sectionName?: string };
}) {
  const tabs = [
    { value: "overview", label: "Overview", content: overview },
    ...(classwork !== undefined
      ? [{ value: "classwork", label: "Classwork", content: classwork }]
      : []),
    ...(students !== undefined
      ? [{ value: "students", label: "Students", content: students }]
      : []),
    { value: "grades", label: "Grades", content: grades },
  ];
  return (
    <Tabs.Root
      defaultValue={
        tabs.some((tab) => tab.value === defaultTab) ? defaultTab : "overview"
      }
      className="min-w-0"
    >
      <div className="sticky top-16 z-20 mb-6 border-b border-border bg-background">
        <div
          className={
            classInfo
              ? "flex min-w-0 flex-col sm:flex-row sm:items-center sm:gap-6"
              : undefined
          }
        >
          {classInfo && (
            <div className="min-w-0 flex-1 pb-1 pt-2 sm:py-3">
              <p
                className="line-clamp-2 text-sm font-semibold leading-5 text-violet-800 dark:text-violet-300"
                title={classInfo.subjectName}
              >
                {classInfo.subjectName}
              </p>
              <div className="mt-1 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                <span className="shrink-0 rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground">
                  {classInfo.classCode}
                </span>
                {classInfo.sectionName && (
                  <span className="min-w-0 truncate" title={classInfo.sectionName}>{classInfo.sectionName}</span>
                )}
              </div>
            </div>
          )}
          <Tabs.List
            aria-label="Class workspace"
            className="flex min-w-0 shrink-0 overflow-x-auto"
          >
            {tabs.map(({ value, label }) => (
              <Tabs.Trigger
                key={value}
                value={value}
                className={`${triggerClassName} ${classInfo ? "px-4 sm:px-5" : "px-5"}`}
              >
                {label}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
        </div>
      </div>
      {tabs.map(({ value, content }) => (
        <Tabs.Content
          key={value}
          value={value}
          className="min-w-0 space-y-6 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {content}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}
