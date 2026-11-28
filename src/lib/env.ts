import { z } from "zod";

const emptyToUndefined = (value: unknown) =>
	typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalNonEmptyString = z.preprocess(
	emptyToUndefined,
	z.string().min(1).optional(),
);

const optionalEmail = z.preprocess(emptyToUndefined, z.email().optional());

const LOCALHOST_HOSTNAMES = new Set([
	"localhost",
	"127.0.0.1",
	"::1",
	"[::1]",
	"0.0.0.0",
]);

export function isLocalhostUrl(value: string): boolean {
	try {
		const hostname = new URL(value).hostname.toLowerCase();
		return LOCALHOST_HOSTNAMES.has(hostname) || hostname.endsWith(".localhost");
	} catch {
		return false;
	}
}

const serverEnvSchema = z
	.object({
		NODE_ENV: z
			.enum(["development", "test", "production"])
			.default("development"),
		DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
		BETTER_AUTH_API_KEY: optionalNonEmptyString,
		BETTER_AUTH_SECRET: optionalNonEmptyString,
		BETTER_AUTH_URL: z.url("BETTER_AUTH_URL must be a valid URL"),
		EMAIL_PROVIDER: optionalNonEmptyString,
		EMAIL_FROM: optionalEmail,
		EMAIL_FROM_NAME: z.preprocess(
			emptyToUndefined,
			z.string().min(1).default("Inhouse Monitoring"),
		),
		SMTP_HOST: z.preprocess(
			emptyToUndefined,
			z.string().min(1).default("smtp.gmail.com"),
		),
		SMTP_PORT: z.preprocess(
			emptyToUndefined,
			z.coerce.number().int().min(1).max(65535).default(465),
		),
		SMTP_USER: optionalNonEmptyString,
		SMTP_PASS: optionalNonEmptyString,
		ADMINISTRATOR_EMAIL: optionalEmail,
		R2_ACCOUNT_ID: optionalNonEmptyString,
		R2_ACCESS_KEY_ID: optionalNonEmptyString,
		R2_SECRET_ACCESS_KEY: optionalNonEmptyString,
		R2_BUCKET_NAME: optionalNonEmptyString,
		AWS_ACCESS_KEY_ID: optionalNonEmptyString,
		AWS_SECRET_ACCESS_KEY: optionalNonEmptyString,
		AWS_ENDPOINT_URL_S3: optionalNonEmptyString,
		AWS_REGION: optionalNonEmptyString,
		NEON_STORAGE_BUCKET: z.preprocess(
			emptyToUndefined,
			z.string().min(1).default("uploads"),
		),
		ROLLBAR_SERVER_TOKEN: optionalNonEmptyString,
		ROLLBAR_ENVIRONMENT: optionalNonEmptyString,
	})
	.superRefine((data, ctx) => {
		if (!data.BETTER_AUTH_API_KEY && !data.BETTER_AUTH_SECRET) {
			ctx.addIssue({
				code: "custom",
				message:
					"BETTER_AUTH_API_KEY (or BETTER_AUTH_SECRET) must be configured in the server environment",
				path: ["BETTER_AUTH_API_KEY"],
			});
		}

		if (
			data.NODE_ENV === "production" &&
			isLocalhostUrl(data.BETTER_AUTH_URL)
		) {
			ctx.addIssue({
				code: "custom",
				message: "BETTER_AUTH_URL must not point to localhost in production",
				path: ["BETTER_AUTH_URL"],
			});
		}
	});

export type ServerEnv = Omit<
	z.infer<typeof serverEnvSchema>,
	"BETTER_AUTH_API_KEY" | "BETTER_AUTH_SECRET"
> & {
	BETTER_AUTH_SECRET: string;
};

let cachedEnv: ServerEnv | null = null;

export function resetServerEnvCache(): void {
	cachedEnv = null;
}

export function getServerEnv(): ServerEnv {
	if (typeof window !== "undefined") {
		throw new Error(
			"getServerEnv() must only be called on the server — never import server env into browser code.",
		);
	}

	if (cachedEnv) {
		return cachedEnv;
	}

	const parsed = serverEnvSchema.safeParse(process.env);
	if (!parsed.success) {
		const formatted = parsed.error.issues
			.map((issue) => `  - ${issue.path.join(".") || "env"}: ${issue.message}`)
			.join("\n");
		throw new Error(`Invalid server environment configuration:\n${formatted}`);
	}

	const { BETTER_AUTH_API_KEY, BETTER_AUTH_SECRET, ...rest } = parsed.data;
	const resolvedSecret = BETTER_AUTH_SECRET ?? BETTER_AUTH_API_KEY;

	if (!resolvedSecret) {
		throw new Error(
			"BETTER_AUTH_SECRET (or BETTER_AUTH_API_KEY) must be configured",
		);
	}

	cachedEnv = {
		...rest,
		BETTER_AUTH_SECRET: resolvedSecret,
	};

	return cachedEnv;
}

export function getPublicAppUrl(): string {
	const env = getServerEnv();
	const baseUrl = env.BETTER_AUTH_URL.replace(/\/+$/, "");

	if (env.NODE_ENV === "production" && isLocalhostUrl(baseUrl)) {
		throw new Error(
			"BETTER_AUTH_URL must not point to localhost in production",
		);
	}

	return baseUrl;
}
