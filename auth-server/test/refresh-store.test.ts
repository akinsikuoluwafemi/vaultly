import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { refreshTokenStore, sha256 } from "../src/config/refreshTokenStore";
import { db } from "../src/db";
import { refreshTokens, users } from "../src/db/schema";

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
// unique token / token_hash columns.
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

describe("refreshTokenStore (hash switch)", () => {
  it("writes token_hash = sha256(token) on save, and keeps the plaintext column too", async () => {
    const token = makeToken();
    await saveToken(token);

    const [row] = await db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, sha256(token)));

    expect(row).toBeTruthy();
    expect(row.tokenHash).toBe(sha256(token));
    // Both columns are written during the switch release.
    expect(row.token).toBe(token);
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
