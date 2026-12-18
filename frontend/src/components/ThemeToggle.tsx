"use client";

import { DarkModeIcon, LightModeIcon } from "./Icons";
import { useTheme } from "./ThemeProvider";

export function ThemeToggle() {
  const { theme, mounted, toggleTheme } = useTheme();
  const isDark = mounted && theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={isDark}
      className="inline-flex items-center justify-center w-[36px] h-[36px] md:w-[40px] md:h-[40px] rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container text-on-surface hover:bg-surface-container-low dark:hover:bg-surface-container-high transition-colors duration-state-change focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary cursor-pointer"
    >
      {isDark ? (
        <LightModeIcon className="w-[18px] h-[18px] md:w-[20px] md:h-[20px]" />
      ) : (
        <DarkModeIcon className="w-[18px] h-[18px] md:w-[20px] md:h-[20px]" />
      )}
    </button>
  );
}
