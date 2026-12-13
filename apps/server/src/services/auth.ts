import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Logger } from "pino";
import { OAuth2Client } from "google-auth-library";
import { z } from "zod";
import { ApiError } from "../errors";

const claims = z.object({
  sub: z.string().min(1),
  aud: z.string(),
  email: z.email(),
  email_verified: z.boolean(),
  hd: z.string().optional(),
});
export type TokenVerifier = (
  token: string,
  audience: string,
) => Promise<object | undefined>;

export function googleVerifier(logger: Pick<Logger, "warn">): TokenVerifier {
  const client = new OAuth2Client();
  const transient = z.object({
    code: z.string().optional(),
    response: z.object({ status: z.number() }).optional(),
  });
  return async (token, audience) => {
    for (let attempt = 1; ; attempt++) {
      try {
        return (
          await client.verifyIdToken({ idToken: token, audience })
        ).getPayload();
      } catch (error) {
        const failure = transient.safeParse(error);
        const status = failure.data?.response?.status;
        const retryable =
          status === 429 ||
          (status !== undefined && status >= 500) ||
          ["ETIMEDOUT", "ECONNRESET", "EAI_AGAIN"].includes(
            failure.data?.code ?? "",
          );
        if (!retryable || attempt >= 3) throw error;
        logger.warn(
          { attempt, status, code: failure.data?.code },
          "Google token verification request failed",
        );
        await new Promise((resolve) => setTimeout(resolve, attempt * 150));
      }
    }
  };
}

export async function verifyStudent(
  verify: TokenVerifier,
  token: string,
  audience: string,
  domain: string,
) {
  let payload: object | undefined;
  try {
    payload = await verify(token, audience);
  } catch (error) {
    throw new ApiError(
      401,
      "GOOGLE_TOKEN_INVALID",
      "Google could not verify the supplied ID token",
      { cause: error },
    );
  }
  const result = claims.safeParse(payload);
  if (
    !result.success ||
    result.data.aud !== audience ||
    !result.data.email_verified
  ) {
    throw new ApiError(
      401,
      "GOOGLE_TOKEN_INVALID",
      "Use a verified Google email and the configured sign-in client",
    );
  }
  const allowed = (value: string) => {
    const host = value.toLowerCase();
    return host === domain || host.endsWith("." + domain);
  };
  const { email, hd, sub } = result.data;
  if (!allowed(email.split("@")[1]) || (hd !== undefined && !allowed(hd))) {
    throw new ApiError(
      403,
      "STUDENT_DOMAIN_REQUIRED",
      `Use an account from ${domain} or its subdomains`,
    );
  }
  return { subject: "google:" + sub, email: email.toLowerCase() };
}

export const randomToken = (): string => randomBytes(32).toString("hex");
export const digest = (token: string): string =>
  createHash("sha256").update(token).digest("hex");
export const validToken = (token: string | undefined): token is string =>
  typeof token === "string" && /^[a-f0-9]{64}$/.test(token);
export function validCsrf(
  cookie: string | undefined,
  header: string | string[] | undefined,
): boolean {
  return (
    validToken(cookie) &&
    typeof header === "string" &&
    validToken(header) &&
    timingSafeEqual(Buffer.from(cookie), Buffer.from(header))
  );
}

// Compares two secrets in constant time, whatever their lengths.
export const sameSecret = (a: string, b: string): boolean =>
  timingSafeEqual(
    createHash("sha256").update(a).digest(),
    createHash("sha256").update(b).digest(),
  );
