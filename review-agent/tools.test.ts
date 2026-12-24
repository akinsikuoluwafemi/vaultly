import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runTool } from "./tools.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const refused = "Error: that path is not allowed";

test("refuses paths outside the repo", () => {
  assert.equal(runTool(root, "read_file", { path: "../../etc/passwd" }), refused);
});

test("refuses secrets inside the repo", () => {
  assert.equal(runTool(root, "read_file", { path: "auth-server/.env" }), refused);
  assert.equal(runTool(root, "read_file", { path: "auth-server/keys/private.pem" }), refused);
});

test("still reads normal code", () => {
  assert.match(runTool(root, "read_file", { path: "auth-server/src/app.ts" }), /express/);
});