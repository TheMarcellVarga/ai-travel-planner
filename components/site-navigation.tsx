"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useRef, useState } from "react";

const navItems = [
  { href: "/", label: "Overview" },
  { href: "/planner", label: "Planner" },
  { href: "/saved", label: "Saved" },
] as const;

export function SiteNavigation() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  return (
    <nav
      className="main-links"
      aria-label="Primary"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <button
        ref={toggle}
        type="button"
        aria-label="Menu"
        aria-controls="page-links"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? <X /> : <Menu />}
      </button>
      <div id="page-links" className="main-links__items">
        {navItems.map(({ href, label }) => (
          <Link href={href} key={href} aria-current={path === href ? "page" : undefined} onClick={() => setOpen(false)}>
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
