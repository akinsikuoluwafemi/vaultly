import { execFileSync } from "node:child_process";
import fs from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { review } from "./agent.js";

const root = execFileSync("git", ["rev-parse", "--show-toplevel"], {
  encoding: "utf8",
}).trim();
const base = process.env.BASE_REF ?? "origin/main";
const diff = execFileSync(
  "git",
  ["diff", `${base}...HEAD`, "--", "auth-server/src", "my-app/app"],
  {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 20_000_000,
  },
);

if (!diff) {
  console.log("No code changes to review");
} else {
  const findings = await review(new Anthropic(), root, diff);
  const body = findings.length
    ? findings
        .map((f) => `- **${f.rule}** \`${f.file}:${f.line}\` ${f.why}`)
        .join("\n")
    : "No auth problems found. A human still needs to review this.";
  console.log(body);
  fs.writeFileSync("review.md", `### Auth review (AI)\n\n${body}\n`);
}