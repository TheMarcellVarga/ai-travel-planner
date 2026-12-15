import Link from "next/link";

import { Wordmark } from "@/components/site-header";

export function AppFooter() {
  return (
    <footer className="shell app-footer app-footer--redesign">
      <div className="footer-departure">
        <Wordmark />
        <p>Plan the route here. Confirm prices and availability with providers.</p>
        <nav className="footer-departure__links" aria-label="Footer">
          <Link href="/planner">Planner</Link>
          <Link href="/saved">Saved routes</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </nav>
      </div>
    </footer>
  );
}
