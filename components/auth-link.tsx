import Link from "next/link";
import { UserRound } from "lucide-react";

import type { AppUser } from "@/lib/types";

export function AuthLink({ user }: { user: AppUser | null }) {
  const label = user?.authMode === "demo" ? "Demo" : user?.name ?? "Sign in";
  return (
    <Link href={user ? "/account" : "/auth"} className="account-link">
      <UserRound size={17} strokeWidth={1.8} aria-hidden="true" />
      <span>{label}</span>
    </Link>
  );
}
