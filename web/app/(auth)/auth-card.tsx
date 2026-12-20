import type { ReactNode } from "react";
import Link from "next/link";
import { Wallet } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/** Card shell of the password reset pages; same look as AuthForm. */
export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Wallet className="size-4" />
          </span>
          Wealth Tracker
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {children}
        <p className="text-center text-xs text-muted-foreground">
          <Link href="/login" className="underline underline-offset-2">
            Back to log in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
