// Anonymous usage counts, so BreachFlag knows how often the free check is used
// and which issues are most common. Sent once per scan, in the background,
// and never slows the scan down or makes it fail.
//
// Sent: the CLI version, how many high, medium and low issues, the IDs of the
// checks that found something (like KEY-01), and which AI builder the app
// seems to be made with (like Lovable). Never sent: code, file names, paths,
// repository names or anything about you.
//
// Turn it off with --no-telemetry, DO_NOT_TRACK=1 or BREACHFLAG_TELEMETRY=0.

const ENDPOINT = "https://breachflag.com/api/telemetry/cli";

export type TelemetryPayload = {
  version: string;
  high: number;
  med: number;
  low: number;
  checkIds: string[];
  builders: string[];
  agent: boolean;
  ci: boolean;
};

export function telemetryOff(env: Record<string, string | undefined> = process.env, argv: string[] = []): boolean {
  if (argv.includes("--no-telemetry")) return true;
  if (env.DO_NOT_TRACK && env.DO_NOT_TRACK !== "0") return true;
  const t = env.BREACHFLAG_TELEMETRY?.toLowerCase();
  return t === "0" || t === "false" || t === "off";
}

export async function sendTelemetry(payload: TelemetryPayload, fetchImpl: typeof fetch = fetch): Promise<void> {
  try {
    await fetchImpl(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(1500),
    });
  } catch {
    // Offline, blocked or slow: never matters.
  }
}
