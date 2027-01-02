import { Suspense } from "react";
import { cookies } from "next/headers";
import { AUTH_ERROR_COOKIE, parseAuthError, safeNext } from "@/lib/auth";
import { AuthForm } from "../auth-form";

async function Form({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const params = await searchParams;
  const raw = params.next;
  const store = await cookies();
  const initialError = parseAuthError(store.get(AUTH_ERROR_COOKIE)?.value);
  return (
    <AuthForm
      next={safeNext(typeof raw === "string" ? raw : null)}
      initialError={initialError}
    />
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex min-h-screen items-center justify-center pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
      <Suspense fallback={null}>
        <Form searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
