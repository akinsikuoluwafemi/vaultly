import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { refreshTokens } from "../db/schema.js";

interface RefreshTokenRecord {
  userId: string;
  familyId: string; // All tokens in one login chain share a family
  used: boolean;
  expiresAt: Date;
}

// Store only a fingerprint of each token. A stolen table is then useless.
const hash = (token: string) =>
  crypto.createHash("sha256").update(token).digest("hex");

const matches = (token: string) => eq(refreshTokens.tokenHash, hash(token));

export const refreshTokenStore = {
  async save(token: string, record: RefreshTokenRecord) {
    await db.insert(refreshTokens).values({
      tokenHash: hash(token),
      userId: record.userId,
      familyId: record.familyId,
      used: record.used,
      expiresAt: record.expiresAt,
    });
  },

  async find(token: string) {
    const [record] = await db
      .select()
      .from(refreshTokens)
      .where(matches(token));
    return record ?? null;
  },

  async markUsed(token: string) {
    await db.update(refreshTokens).set({ used: true }).where(matches(token));
  },

  async revokeFamily(familyId: string) {
    await db.delete(refreshTokens).where(eq(refreshTokens.familyId, familyId));
  },

  async revokeAllForUser(userId: string) {
    await db.delete(refreshTokens).where(eq(refreshTokens.userId, userId));
  },
};
