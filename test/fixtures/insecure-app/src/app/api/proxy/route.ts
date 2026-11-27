export async function POST(req: Request) {
  const body = await req.json();
  const r = await fetch(body.url);
  return new Response(await r.text());
}
