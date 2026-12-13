import { z } from "zod";
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).optional(),
  PORT: z.coerce.number().int().min(1).max(65535).optional(),
  HOST: z.string().min(1).optional(),
  DATABASE_PATH: z.string().min(1).optional(),
  AUTH_DOMAIN: z
    .string()
    .toLowerCase()
    .regex(/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/)
    .optional(),
  GOOGLE_CLIENT_ID: z
    .union([z.literal(""), z.string().endsWith(".apps.googleusercontent.com")])
    .optional(),
  DEV_AUTH: z.enum(["true", "false"]).optional(),
  EXAM_EMAIL: z.union([z.literal(""), z.email()]).optional(),
  EXAM_PASSWORD: z.string().optional(),
  GROQ_API_KEY: z.string().optional(),
  GROQ_MODEL: z.string().min(1).default("openai/gpt-oss-20b"),
});
export function parseEnv(values: NodeJS.ProcessEnv) {
  const env = envSchema.parse(values);
  if (env.NODE_ENV === "production" && env.DEV_AUTH === "true") {
    throw new Error("DEV_AUTH must be false in production");
  }
  const authDomain = env.AUTH_DOMAIN ?? "sdu.edu.kz";
  const examEmail = env.EXAM_EMAIL?.trim().toLowerCase() || null;
  const examPassword = env.EXAM_PASSWORD || null;
  if ((examEmail === null) !== (examPassword === null)) {
    throw new Error("EXAM_EMAIL and EXAM_PASSWORD must be set together");
  }
  if (examPassword !== null && examPassword.length < 16) {
    throw new Error("EXAM_PASSWORD must be at least 16 characters");
  }
  return {
    production: env.NODE_ENV === "production",
    port: env.PORT ?? 3000,
    host: env.HOST ?? "127.0.0.1",
    databasePath: env.DATABASE_PATH ?? "navigator.db",
    authDomain,
    googleClientId: env.GOOGLE_CLIENT_ID || null,
    devAuth: env.DEV_AUTH === "true",
    examLogin:
      examEmail !== null && examPassword !== null
        ? { email: examEmail, password: examPassword }
        : null,
    groqApiKey: env.GROQ_API_KEY || null,
    groqModel: env.GROQ_MODEL,
  };
}
export type Config = ReturnType<typeof parseEnv>;
