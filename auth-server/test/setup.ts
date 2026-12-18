import crypto from "node:crypto";

// Throwaway keys, made fresh for each run. Nothing secret lives in the repo.
const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});

process.env.NODE_ENV = "production"; // makes jwt.ts read keys from env vars
process.env.JWT_PRIVATE_KEY = privateKey;
process.env.JWT_PUBLIC_KEY = publicKey;
process.env.ACCESS_TOKEN_EXPIRY = "15m";
process.env.RESEND_API_KEY = "re_test";
process.env.DATABASE_URL ??=
  "postgres://postgres:postgres@localhost:5432/vaultly_test";