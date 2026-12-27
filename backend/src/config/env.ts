import "dotenv/config";
import { z } from "zod";

const optional = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined);

const urlList = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((url) => url.trim())
    .filter(Boolean);

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(0).max(65535).default(5001),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "silent"]).default("info"),
    CLIENT_URL: z
      .string({ error: "is required, e.g. https://your-app.netlify.app" })
      .transform((value) => urlList(value).map((url) => url.replace(/\/+$/, "")))
      .pipe(z.array(z.url("must be one or more full URLs, comma separated")).min(1)),
    MONGODB_URI: z
      .string({ error: "is required" })
      .trim()
      .regex(/^mongodb(\+srv)?:\/\//, "must start with mongodb:// or mongodb+srv://"),
    CLERK_SECRET_KEY: z
      .string({ error: "is required" })
      .trim()
      .startsWith("sk_", "must be a Clerk secret key (sk_test_… or sk_live_…)"),
    CLERK_JWT_KEY: optional.transform((value) => value?.replaceAll("\\n", "\n")),
    STUN_URL: z.string().default("stun:stun.l.google.com:19302").transform(urlList),
    TURN_URL: optional.transform(urlList),
    TURN_USERNAME: optional,
    TURN_CREDENTIAL: optional,
  })
  .refine((env) => env.TURN_URL.length === 0 || (env.TURN_USERNAME && env.TURN_CREDENTIAL), {
    path: ["TURN_URL"],
    message: "needs TURN_USERNAME and TURN_CREDENTIAL to be set as well",
  });

export type Env = z.infer<typeof schema>;

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = schema.safeParse(source);
  if (result.success) return result.data;
  // Name the variables but never echo their values: this ends up in host logs.
  const problems = result.error.issues.map((i) => `  - ${i.path.join(".")} ${i.message}`);
  throw new Error(`Invalid environment configuration:\n${problems.join("\n")}`);
}
