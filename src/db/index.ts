import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "./schema.ts";

const globalForDb = globalThis as unknown as {
	__pgPool?: Pool;
};

function createPool(): Pool {
	const pool = new Pool({
		connectionString: process.env.DATABASE_URL,
		max: 10,
		idleTimeoutMillis: 20_000,
		connectionTimeoutMillis: 10_000,
		keepAlive: true,
		keepAliveInitialDelayMillis: 10_000,
	});

	pool.on("error", (err) => {
		console.error("[db] Unexpected idle PostgreSQL client error:", err);
	});

	return pool;
}

export const pool = globalForDb.__pgPool ?? createPool();

if (process.env.NODE_ENV !== "production") {
	globalForDb.__pgPool = pool;
}

export const db = drizzle(pool, { schema });
