import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { QUESTIONS, step1Complete, step2Questions, type Answers, type Question } from "@/lib/questions";
import { createClient } from "@/lib/supabase/server";
import { saveAnswers } from "../actions";

export const metadata: Metadata = { title: "About your app | BreachFlag" };

type QuestionsSearchParams = Promise<{ repo?: string; step?: string; error?: string }>;

export default function QuestionsPage({ searchParams }: { searchParams: QuestionsSearchParams }) {
  return (
    <div className="max-w-2xl">
      <Link href="/dashboard" className="text-sm text-zinc-400 hover:text-white">
        Back to your apps
      </Link>
      <Suspense fallback={<p className="mt-8 text-sm text-zinc-500">Loading…</p>}>
        <QuestionsForm searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function QuestionsForm({ searchParams }: { searchParams: QuestionsSearchParams }) {
  const { repo = "", step: stepParam, error } = await searchParams;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) redirect("/dashboard");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data } = await supabase.from("app_answers").select("answers").eq("repo", repo).maybeSingle();
  const answers = (data?.answers as Answers) ?? {};
  const step = stepParam === "2" && step1Complete(answers) ? 2 : 1;
  const questions = step === 1 ? QUESTIONS.filter((q) => q.step === 1) : step2Questions(answers);
  const name = repo.split("/")[1];

  return (
    <section className="mt-8">
      <p className="text-sm text-zinc-500">Step {step} of 2</p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">
        {step === 1 ? `About ${name}` : "A few quick checks"}
      </h1>
      <p className="mt-2 text-zinc-400">
        {step === 1
          ? "Some rules depend on who uses your app and what it does. Your answers decide which checks apply, so the report only shows what's relevant."
          : "These cover things no scan can see. Answer honestly: \"Not sure\" is fine, and nothing here is shared."}
      </p>

      {error === "incomplete" && (
        <p role="alert" className="mt-6 rounded-lg bg-red-950 p-3 text-sm text-red-100">
          Please answer every question, ticking at least one option where there are several.
        </p>
      )}

      <form action={saveAnswers} className="mt-8 space-y-8">
        <input type="hidden" name="repo" value={repo} />
        <input type="hidden" name="step" value={step} />
        {questions.map((q) => (
          <QuestionField key={q.id} q={q} value={answers[q.id]} />
        ))}
        <div className="flex flex-wrap items-center gap-4 border-t border-zinc-800 pt-6">
          <button
            type="submit"
            className="rounded-lg bg-white px-4 py-2 font-medium text-zinc-900 hover:bg-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
          >
            {step === 1 ? "Next" : "Save answers"}
          </button>
          {step === 2 && (
            <Link
              href={`/dashboard/questions?repo=${encodeURIComponent(repo)}&step=1`}
              className="text-sm text-zinc-400 underline underline-offset-4 hover:text-white"
            >
              Change step 1 answers
            </Link>
          )}
        </div>
      </form>
    </section>
  );
}

function QuestionField({ q, value }: { q: Question; value?: string | string[] }) {
  const selected = new Set(Array.isArray(value) ? value : value ? [value] : []);
  return (
    <fieldset>
      <legend className="font-medium">{q.text}</legend>
      {q.hint && <p className="mt-1 text-sm text-zinc-500">{q.hint}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {q.options.map((o) => {
          const id = `${q.id}-${o.value}`;
          return (
            <label
              key={o.value}
              htmlFor={id}
              className="cursor-pointer rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 has-[:checked]:border-white has-[:checked]:bg-white has-[:checked]:text-zinc-900 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-red-600"
            >
              <input
                id={id}
                type={q.multi ? "checkbox" : "radio"}
                name={q.id}
                value={o.value}
                defaultChecked={selected.has(o.value)}
                required={!q.multi && q.step === 1}
                className="sr-only"
              />
              {o.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
