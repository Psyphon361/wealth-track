import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const primary = cn(buttonVariants(), "bg-foreground text-background hover:bg-foreground/90");

/** Nav buttons on the landing page. Signed-in visitors never see it (proxy.ts sends them to /dashboard). */
export function SignedOutCta() {
  return (
    <>
      <Link href="/login" className={buttonVariants({ variant: "ghost" })}>
        Log in
      </Link>
      <Link href="/login" className={primary}>
        Get started
      </Link>
    </>
  );
}
