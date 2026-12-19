import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { refreshTokenStore } from "../src/config/refreshTokenStore";
import { db } from "../src/db";
import { refreshTokens, users } from "../src/db/schema";

// The store hashes tokens internally; recompute the same way to assert on rows.
const sha256 = (value: string) =>
  crypto.createHash("sha256").update(value).digest("hex");

let userId: string;

beforeAll(async () => {
  const tag = Date.now();
  // create a user to own the refresh tokens
  const [user] = await db
    .insert(users)
    .values({ email: `refresh-${tag}@example.com` })
    .returning();
  userId = user.id;
});

// Fresh random token per call so repeated test runs never collide on the
// unique token_hash column.
function makeToken() {
  return `rt_${crypto.randomUUID()}`;
}

function saveToken(token: string) {
  return refreshTokenStore.save(token, {
    userId,
    familyId: crypto.randomUUID(),
    used: false,
    expiresAt: new Date(Date.now() + 60_000),
  });
}

describe("refreshTokenStore (hash only)", () => {
  it("stores only token_hash = sha256(token) on save", async () => {
    const token = makeToken();
    await saveToken(token);

    const [row] = await db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, sha256(token)));

    expect(row).toBeTruthy();
    expect(row.tokenHash).toBe(sha256(token));
  });

  it("finds a saved token by its raw value (resolved via the hash)", async () => {
    const token = makeToken();
    await saveToken(token);

    const found = await refreshTokenStore.find(token);
    expect(found).not.toBeNull();
    expect(found?.userId).toBe(userId);
  });

  it("returns null for an unknown token", async () => {
    expect(await refreshTokenStore.find("does-not-exist")).toBeNull();
  });

  it("markUsed flips used to true (resolved via the hash)", async () => {
    const token = makeToken();
    await saveToken(token);

    expect((await refreshTokenStore.find(token))?.used).toBe(false);
    await refreshTokenStore.markUsed(token);
    expect((await refreshTokenStore.find(token))?.used).toBe(true);
  });
});
