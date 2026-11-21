// Verifies a provider access token server-side and returns the user's verified email.
// The auth-server never trusts an email sent in the request body — it asks the
// provider directly, and checks the token was issued to OUR client (prevents token
// substitution, where a token issued to some other app is replayed against us).

export type SocialProvider = "google" | "github";

export async function verifySocialToken(
  provider: SocialProvider,
  accessToken: string,
): Promise<string> {
  return provider === "google"
    ? verifyGoogle(accessToken)
    : verifyGithub(accessToken);
}

async function verifyGoogle(accessToken: string): Promise<string> {
  const res = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`,
  );
  if (!res.ok) throw new Error("Invalid Google token");

  const info = (await res.json()) as {
    aud?: string;
    email?: string;
    email_verified?: string;
  };
  if (info.aud !== process.env.GOOGLE_CLIENT_ID) {
    throw new Error("Google token was not issued to this client");
  }
  if (!info.email || info.email_verified !== "true") {
    throw new Error("Google email not verified");
  }
  return info.email;
}

async function verifyGithub(accessToken: string): Promise<string> {
  const clientId = process.env.GITHUB_CLIENT_ID!;
  const basic = Buffer.from(
    `${clientId}:${process.env.GITHUB_CLIENT_SECRET}`,
  ).toString("base64");

  // GitHub's "check a token" API — 200 only if the token belongs to our OAuth app
  const checkRes = await fetch(
    `https://api.github.com/applications/${clientId}/token`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ access_token: accessToken }),
    },
  );
  if (!checkRes.ok) throw new Error("Invalid GitHub token");

  const emailsRes = await fetch("https://api.github.com/user/emails", {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/vnd.github+json",
    },
  });
  if (!emailsRes.ok) throw new Error("Could not read GitHub emails");

  // Only a primary + verified email — an unverified one could be anyone's address
  const emails = (await emailsRes.json()) as {
    email: string;
    primary: boolean;
    verified: boolean;
  }[];
  const primary = emails.find((e) => e.primary && e.verified);
  if (!primary) throw new Error("No verified primary GitHub email");
  return primary.email;
}
