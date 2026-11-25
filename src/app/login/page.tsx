import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { sendMagicLink } from "./actions";

export const metadata: Metadata = { title: "Sign in | BreachFlag" };

const ERRORS: Record<string, string> = {
  email: "Please enter a valid email address.",
  send: "We couldn't send the link just now. Please try again in a minute.",
  link: "That sign-in link has expired or was already used. Request a new one.",
};

type LoginSearchParams = Promise<{ sent?: string; error?: string }>;

export default function LoginPage({
  searchParams,
}: {
  searchParams: LoginSearchParams;
}) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-24">
      <div className="w-full max-w-sm">
        <Link href="/" className="text-sm font-semibold tracking-tight">
          BreachFlag
        </Link>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight">Sign in</h1>
        <Suspense fallback={<SignInForm errorMessage={null} />}>
          <LoginBody searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function LoginBody({ searchParams }: { searchParams: LoginSearchParams }) {
  const { sent, error } = await searchParams;

  if (sent) {
    return (
      <p
        role="status"
        className="mt-6 rounded-lg bg-green-50 p-4 text-green-900 dark:bg-green-950 dark:text-green-100"
      >
        Check your inbox. We&apos;ve sent you a sign-in link. It works once and
        expires after an hour.
      </p>
    );
  }

  const errorMessage = error ? ERRORS[error] ?? ERRORS.send : null;
  return <SignInForm errorMessage={errorMessage} />;
}

function SignInForm({ errorMessage }: { errorMessage: string | null }) {
  return (
    <>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">
        We&apos;ll email you a link to sign in. No password needed.
      </p>
      {errorMessage && (
        <p
          role="alert"
          className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-900 dark:bg-red-950 dark:text-red-100"
        >
          {errorMessage}
        </p>
      )}
      <form action={sendMagicLink} className="mt-6 flex flex-col gap-3">
        <label htmlFor="email" className="text-sm font-medium">
          Email address
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className="rounded-lg border border-zinc-300 bg-transparent px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 dark:border-zinc-700"
        />
        <button
          type="submit"
          className="mt-2 rounded-lg bg-zinc-900 px-4 py-2 font-medium text-white hover:bg-zinc-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 dark:bg-white dark:text-zinc-900"
        >
          Email me a sign-in link
        </button>
      </form>
      <p className="mt-6 text-xs text-zinc-500">
        We use your email only to sign you in and send your scan reports.
      </p>
    </>
  );
}
