import request from "supertest";
import { expect, it } from "vitest";
import { app } from "../src/app"
import { issueAccessToken } from "../src/config/jwt";

it("keeps the audit log away from ordinary members", async () => {

  // Create a token for a user with the "member" role
  const token = issueAccessToken({
    sub: crypto.randomUUID(),
    email: "bob@example.com",
    roles: ["member"],
    org_id: crypto.randomUUID(),
    org_slug: "a",
  });

  const res = await request(app)
    .get("/api/audit-log")
    .set("Authorization", `Bearer ${token}`);

  expect(res.status).toBe(403);

});