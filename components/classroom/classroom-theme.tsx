"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { Moon, Sun } from "lucide-react";
import { classroomThemeCookie } from "@/lib/portal/theme";

const ThemeContext = createContext<{ dark: boolean; toggle: () => void } | null>(null);

function themeClass(dark: boolean) {
  return dark ? "classroom dark" : "classroom";
}

// Radix menus and dialogs render outside the classroom wrapper. Give them the
// same scope, leaving shared components in the admin portal unthemed.
export function useClassroomTheme() {
  const theme = useContext(ThemeContext);
  return theme ? themeClass(theme.dark) : "";
}

export function ClassroomThemeProvider({ initialDark, children }: { initialDark: boolean; children: ReactNode }) {
  const [dark, setDark] = useState(initialDark);

  function toggle() {
    const next = !dark;
    setDark(next);
    document.cookie = `${classroomThemeCookie}=${next ? "dark" : "light"}; Path=/portal; Max-Age=31536000; SameSite=Lax`;
  }

  return (
    <ThemeContext.Provider value={{ dark, toggle }}>
      <div className={`${themeClass(dark)} min-h-svh bg-background text-foreground`}>{children}</div>
    </ThemeContext.Provider>
  );
}

export function ClassroomThemeToggle() {
  const theme = useContext(ThemeContext);
  if (!theme) return null;
  return (
    <button
      type="button"
      role="switch"
      aria-label="Dark mode"
      aria-checked={theme.dark}
      title={theme.dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={theme.toggle}
      className="group mr-1 inline-flex h-11 shrink-0 cursor-pointer items-center rounded-full outline-none sm:mr-0"
    >
      <span
        aria-hidden="true"
        className="relative grid h-7 w-13 grid-cols-2 place-items-center rounded-full bg-slate-200 p-0.5 ring-1 ring-slate-300 ring-inset transition-colors group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-ring motion-reduce:transition-none dark:bg-accent dark:ring-muted-foreground/60"
      >
        <span className="absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out group-aria-checked:translate-x-6 motion-reduce:transition-none" />
        <Sun className="relative size-4 text-amber-700 dark:text-foreground" />
        <Moon className="relative size-4 text-slate-600 dark:fill-accent dark:text-accent" />
      </span>
    </button>
  );
}
