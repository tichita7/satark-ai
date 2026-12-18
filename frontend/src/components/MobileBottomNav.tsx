"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HomeIcon, MenuBookIcon, SearchCheckIcon, SettingsIcon } from "./Icons";
import { usePreferences } from "./PreferencesProvider";

export function MobileBottomNav() {
  const pathname = usePathname();
  const { t } = usePreferences();

  const items = [
    { href: "/", label: t.nav.home, Icon: HomeIcon },
    { href: "/analyze", label: t.nav.analyze, Icon: SearchCheckIcon },
    { href: "/awareness", label: t.nav.guidesMobile, Icon: MenuBookIcon },
    { href: "/settings", label: t.nav.settings, Icon: SettingsIcon },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 h-[68px] border-t border-outline-variant bg-chrome-surface grid grid-cols-4"
    >
      {items.map(({ href, label, Icon }) => {
        const isActive =
          href === "/"
            ? pathname === "/"
            : pathname === href || pathname.startsWith(`${href}/`);

        return (
          <Link
            key={href}
            href={href}
            aria-current={isActive ? "page" : undefined}
            className={`flex flex-col items-center justify-center gap-1 transition-colors duration-state-change focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-primary ${
              isActive
                ? "text-primary"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <Icon className="w-[22px] h-[22px]" />
            <span className="font-label text-label-sm">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
