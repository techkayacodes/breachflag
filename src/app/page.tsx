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
      <p className="mt-10 text-sm text-zinc-500">
        Automated checks, not legal advice.
      </p>
    </main>
  );
}
