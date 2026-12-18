import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { issueAccessToken } from "../src/config/jwt";
import { db } from "../src/db";
import { organizationMembers, organizations, users } from "../src/db/schema";


let orgA: string, orgB: string, aliceToken: string;

beforeAll(async () => {
  const tag = Date.now();
  // create a user
  const [alice] = await db
    .insert(users)
    .values({ email: `alice-${tag}@example.com` })
    .returning();
  // create an org named a
  const [a] = await db
    .insert(organizations)
    .values({ name: "A", slug: `a-${tag}` })
    .returning();
  // create an org named b
  const [b] = await db
    .insert(organizations)
    .values({ name: "B", slug: `b-${tag}` })
    .returning();
  // add alice to org a as an admin
  await db
    .insert(organizationMembers)
    .values({ organizationId: a.id, userId: alice.id, role: "admin" });
  // store org a id and org b id for later use
  [orgA, orgB] = [a.id, b.id];

  // issue an access token for alice with admin role in org a
  aliceToken = issueAccessToken({
    sub: alice.id,
    email: alice.email,
    roles: ["admin"],
    org_id: a.id,
    org_slug: a.slug,
  });
});


  const get = (id: string) =>
    request(app).get(`/orgs/${id}`).set("Authorization", `Bearer ${aliceToken}`);

  describe("tenant isolation", () => {
    it("lets Alice read her own org", async () => {
      expect((await get(orgA)).status).toBe(200);
    });

    it("stops Alice, an admin of A, from reading org B", async () => {
      expect((await get(orgB)).status).toBe(403);
    });

    it("rejects a request with no token", async () => {
      expect((await request(app).get(`/orgs/${orgA}`)).status).toBe(401);
    });
  });