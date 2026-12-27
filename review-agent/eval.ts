import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { review, type Finding } from "./agent.js";

type Case = {
  name: string;
  file: string;
  find: string;
  replace: string;
  expect: string | null; // a rule name to expect, or null for a harmless change
};

// Prices are per 1M tokens; override with env vars for your model's real rates.
const PRICE_IN = Number(process.env.PRICE_IN ?? 3) / 1_000_000;
const PRICE_OUT = Number(process.env.PRICE_OUT ?? 15) / 1_000_000;

// The repo we copy from. We archive HEAD, so only the LAST COMMIT is evaluated —
// unsaved working-tree changes are ignored (that's why Step 3 says commit first).
const root = execFileSync("git", ["rev-parse", "--show-toplevel"], {
  encoding: "utf8",
}).trim();

const casesPath = fileURLToPath(new URL("./cases/cases.json", import.meta.url));
const cases = JSON.parse(fs.readFileSync(casesPath, "utf8")) as Case[];

// Wrap the client so we can tally token usage (for cost per review).
const anthropic = new Anthropic();
let inTokens = 0;
let outTokens = 0;
const client = {
  messages: {
    create: (async (args: Anthropic.MessageCreateParamsNonStreaming) => {
      const reply = await anthropic.messages.create(args);
      inTokens += reply.usage?.input_tokens ?? 0;
      outTokens += reply.usage?.output_tokens ?? 0;
      return reply;
    }) as Anthropic["messages"]["create"],
  },
} as Pick<Anthropic, "messages">;

// Build a throwaway git repo that holds HEAD's files, plant one bug, return a diff.
function plant(c: Case): { dir: string; diff: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vaultly-eval-"));
  // copy the last commit's tracked files into the temp dir
  execFileSync("bash", ["-c", `git archive HEAD | tar -x -C "${dir}"`], {
    cwd: root,
  });
  // make it a real repo so `search` (git grep) works and we can diff
  const git = (...args: string[]) =>
    execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" });
  git("init", "-q");
  git("add", "-A");
  git("-c", "user.email=eval@local", "-c", "user.name=eval", "commit", "-q", "-m", "base");

  const target = path.join(dir, c.file);
  const src = fs.readFileSync(target, "utf8");
  if (!src.includes(c.find)) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw new Error("text to replace not found");
  }
  fs.writeFileSync(target, src.replace(c.find, c.replace));

  const diff = execFileSync("git", ["-C", dir, "diff"], {
    encoding: "utf8",
    maxBuffer: 20_000_000,
  });
  return { dir, diff };
}

let caught = 0;
let missed = 0;
let falseAlarms = 0;

for (const c of cases) {
  let dir: string | undefined;
  try {
    const planted = plant(c);
    dir = planted.dir;
    const findings: Finding[] = await review(client, dir, planted.diff);

    if (c.expect === null) {
      // Harmless change: ANY finding is a false alarm.
      falseAlarms += findings.length;
      const tag = findings.length === 0 ? "OK   " : "NOISE";
      const extra = findings.length
        ? ` -> ${findings.map((f) => `${f.rule} ${f.file}`).join(", ")}`
        : "";
      console.log(`${tag} [harmless] ${c.name}${extra}`);
    } else {
      const hit = findings.some((f) => f.rule === c.expect);
      if (hit) {
        caught++;
        console.log(`CAUGHT   ${c.name} (${c.expect})`);
      } else {
        missed++;
        const got = findings.map((f) => f.rule).join(", ") || "nothing";
        console.log(`MISSED   ${c.name} (expected ${c.expect}, got ${got})`);
      }
      // Any finding whose rule is NOT the expected one is also a false alarm.
      falseAlarms += findings.filter((f) => f.rule !== c.expect).length;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (c.expect !== null) missed++;
    console.log(`ERROR    ${c.name}: ${msg}`);
  } finally {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
}

const recall = caught + missed ? caught / (caught + missed) : 0;
const precision = caught + falseAlarms ? caught / (caught + falseAlarms) : 0;
const cost = inTokens * PRICE_IN + outTokens * PRICE_OUT;
const perReview = cases.length ? cost / cases.length : 0;
const pct = (n: number) => `${Math.round(n * 100)}%`;

console.log("\n--- results ---");
console.log(`caught ${caught}  missed ${missed}  false alarms ${falseAlarms}`);
console.log(`tokens: in ${inTokens}  out ${outTokens}`);
console.log("\nPaste into README:\n");
console.log("| Cases | Recall | Precision | Cost/review |");
console.log("|---|---|---|---|");
console.log(
  `| ${cases.length} | ${pct(recall)} | ${pct(precision)} | $${perReview.toFixed(4)} |`,
);
