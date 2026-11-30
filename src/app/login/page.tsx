import type { Metadata } from "next";
import Link from "next/link";
import { LogoMark } from "@/components/logo";
import { TermsNote } from "@/components/terms-note";
import { Suspense } from "react";
import { signInWithGitHub } from "./actions";

export const metadata: Metadata = { title: "Sign in | BreachFlag" };

const ERRORS: Record<string, string> = {
  start: "We couldn't reach GitHub just now. Please try again in a minute.",
  link: "Sign-in didn't complete. Please try again.",
};

type LoginSearchParams = Promise<{ error?: string }>;

export default function LoginPage({ searchParams }: { searchParams: LoginSearchParams }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-24">
      <div className="w-full max-w-sm">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold tracking-tight">
          <LogoMark height={12} />
          BreachFlag
        </Link>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight">Sign in</h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">
          BreachFlag scans the code your app is built from, so you sign in with
          the GitHub account that holds it.
        </p>
        <Suspense fallback={null}>
          <LoginError searchParams={searchParams} />
        </Suspense>
        <form action={signInWithGitHub} className="mt-6">
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 font-medium text-white hover:bg-zinc-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            <GitHubMark />
            Continue with GitHub
          </button>
        </form>
        <TermsNote className="mt-4" />
        <p className="mt-4 text-xs text-zinc-500">
          Signing in shares your GitHub username and email with us. We only see
          your code after you choose which repositories to connect.
        </p>
        <p className="mt-4 text-xs text-zinc-500">
          Built your app in Lovable or Base44? You can link it to GitHub in a
          couple of minutes. We&apos;ll show you how after you sign in.
        </p>
      </div>
    </main>
  );
}

async function LoginError({ searchParams }: { searchParams: LoginSearchParams }) {
  const { error } = await searchParams;
  if (!error) return null;
  return (
    <p
      role="alert"
      className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-900 dark:bg-red-950 dark:text-red-100"
    >
      {ERRORS[error] ?? ERRORS.link}
    </p>
  );
}

function GitHubMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="18" height="18" fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}
