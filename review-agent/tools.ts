import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type Anthropic from "@anthropic-ai/sdk";

export const tools: Anthropic.Tool[] = [
  {
    name: "read_file",
    description:
      "Read one file from the repo. Use it to check code around the diff.",
    input_schema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Path from the repo root" },
      },
      required: ["path"],
    },
  },
  {
    name: "search",
    description: "Find lines containing an exact string in tracked files.",
    input_schema: {
      type: "object",
      properties: { text: { type: "string" } },
      required: ["text"],
    },
  },
  {
    name: "report",
    description:
      "Finish the review. Call once. An empty list means no problems.",
    input_schema: {
      type: "object",
      properties: {
        findings: {
          type: "array",
          items: {
            type: "object",
            properties: {
              file: { type: "string" },
              line: { type: "integer" },
              rule: {
                type: "string",
                enum: ["tenant", "permission", "token", "secret", "other"],
              },
              why: {
                type: "string",
                description: "How an attacker would use this",
              },
            },
            required: ["file", "line", "rule", "why"],
          },
        },
      },
      required: ["findings"],
    },
  },
];

const BLOCKED = /(^|\/)(\.env|\.git|keys)(\/|\.|$)|\.pem$/;

export function runTool(root: string, name: string, input: any): string {
  if (name === "read_file") {
    const base = fs.realpathSync(root);
    const full = path.resolve(base, String(input.path));
    const real = fs.existsSync(full) ? fs.realpathSync(full) : full;
    const rel = path.relative(base, real);
    if (rel.startsWith("..") || path.isAbsolute(rel) || BLOCKED.test(rel)) {
      return "Error: that path is not allowed";
    }
    if (!fs.existsSync(real)) return "Error: no such file";
    return fs.readFileSync(real, "utf8").slice(0, 30_000);
  }
  if (name === "search") {
    try {
      return execFileSync("git", ["grep", "-nF", "-e", String(input.text)], {
        cwd: root,
        encoding: "utf8",
      }).slice(0, 8_000);
    } catch {
      return "No matches";
    }
  }
  return `Error: unknown tool ${name}`;
}