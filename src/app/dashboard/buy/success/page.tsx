import { redirect } from "next/navigation";
import { Suspense } from "react";
import { finishCheckout } from "../../actions";

type SuccessSearchParams = Promise<{ session_id?: string }>;

export default function SuccessPage({ searchParams }: { searchParams: SuccessSearchParams }) {
  return (
    <Suspense fallback={<p className="text-zinc-300">Payment received. Starting your scan…</p>}>
      <Finish searchParams={searchParams} />
    </Suspense>
  );
}

async function Finish({ searchParams }: { searchParams: SuccessSearchParams }): Promise<React.ReactNode> {
  const { session_id } = await searchParams;
  if (!session_id || !/^cs_[A-Za-z0-9_]+$/.test(session_id)) redirect("/dashboard");
  let next = "/dashboard";
  try {
    next = await finishCheckout(session_id);
  } catch {
    next = "/dashboard";
  }
  redirect(next);
  return null;
}
