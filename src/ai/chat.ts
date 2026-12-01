import { aiProvider } from "./review";

// A small JSON-in, JSON-out AI call, using the same provider and key as the
// AI review (OpenAI when OPENAI_API_KEY is set, otherwise Anthropic).

const DEFAULT_MODEL = { anthropic: "claude-haiku-5-5", openai: "gpt-5.4-mini" } as const;

export async function aiJson<T>(
  system: string,
  user: string,
  opts: { fetch?: typeof fetch; maxTokens?: number; env?: Record<string, string | undefined> } = {},
): Promise<T | null> {
  const chosen = aiProvider(opts.env);
  if (!chosen) return null;
  const { provider, apiKey } = chosen;
  const model = (opts.env ?? process.env).BREACHFLAG_AI_MODEL ?? DEFAULT_MODEL[provider];
  const f = opts.fetch ?? fetch;
  const max = opts.maxTokens ?? 4000;
  try {
    const res =
      provider === "openai"
        ? await f("https://api.openai.com/v1/chat/completions", {
            method: "POST",
            headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
            body: JSON.stringify({
              model,
              max_completion_tokens: max,
              response_format: { type: "json_object" },
              messages: [
                { role: "system", content: system },
                { role: "user", content: user },
              ],
            }),
            signal: AbortSignal.timeout(120_000),
          })
        : await f("https://api.anthropic.com/v1/messages", {
            method: "POST",
            headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
            body: JSON.stringify({ model, max_tokens: max, system, messages: [{ role: "user", content: user }] }),
            signal: AbortSignal.timeout(120_000),
          });
    if (!res.ok) return null;
    let text = "";
    if (provider === "openai") {
      const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      text = data.choices?.[0]?.message?.content ?? "";
    } else {
      const data = (await res.json()) as { content?: { type: string; text?: string }[] };
      text = (data.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("");
    }
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    return JSON.parse(text.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}
