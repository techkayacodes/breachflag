export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-24 text-center">
      <p className="text-sm font-medium uppercase tracking-widest text-red-600">
        Coming soon
      </p>
      <h1 className="mt-4 text-5xl font-semibold tracking-tight sm:text-6xl">
        BreachFlag
      </h1>
      <p className="mt-6 max-w-xl text-lg text-zinc-600 dark:text-zinc-400">
        Compliance scans for AI-built apps. Find the issues in your app before a
        regulator, a lawyer or the app store does.
      </p>
      <a
        href="/login"
        className="mt-10 rounded-lg bg-zinc-900 px-4 py-2 font-medium text-white hover:bg-zinc-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 dark:bg-white dark:text-zinc-900"
      >
        Sign in
      </a>
      <p className="mt-6 text-sm text-zinc-500">
        Automated checks, not legal advice.
      </p>
    </main>
  );
}
