// Bundles the CLI and the scanner it uses into one dependency-free file: dist/cli.js.
// Run from the repo root: npm run build:cli
import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const pkg = JSON.parse(await readFile(path.join(here, "package.json"), "utf8"));

await build({
  entryPoints: [path.join(here, "src/cli.ts")],
  outfile: path.join(here, "dist/cli.js"),
  bundle: true,
  platform: "node",
  target: "node18",
  format: "cjs",
  minify: false,
  legalComments: "none",
  banner: { js: "#!/usr/bin/env node" },
  define: { __VERSION__: JSON.stringify(pkg.version) },
  alias: { "@": path.join(root, "src") },
  // The scanner never needs these on the command line; keep them out of the bundle.
  external: ["server-only", "openai", "@anthropic-ai/sdk", "playwright", "stripe", "@supabase/*"],
  logLevel: "info",
});
