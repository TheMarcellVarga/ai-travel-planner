import Link from "next/link";
import Image from "next/image";

import { AuthLink } from "@/components/auth-link";
import { SiteNavigation } from "@/components/site-navigation";
import { getCurrentUser } from "@/lib/auth";
import { site } from "@/lib/site";

export function Wordmark() {
  return (
    <Link href="/" className="wordmark" aria-label={`${site.name} home`}>
      <Image src="/wild-route-mark.svg" width={44} height={44} alt="" priority />
      {site.name}
    </Link>
  );
}

export async function SiteHeader() {
  const user = await getCurrentUser();
  return (
    <header className="site-header masthead">
      <Wordmark />
      <SiteNavigation />
      <AuthLink user={user} />
    </header>
  );
}
