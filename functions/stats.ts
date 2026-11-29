// PrepPilot stats function — runs on the Neon branch, next to the database.
// Neon injects DATABASE_URL (pooled) and the branch variables at runtime.
//
// Only aggregate counts are returned (no row data / PII) because the function
// URL is public HTTPS; the app's authenticated proxy is /api/functions/stats.
import { Pool } from "pg";
import { attachDatabasePool } from "@neon/functions";

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
attachDatabasePool(pool);

export default async function stats(request: Request): Promise<Response> {
  if (request.method !== "GET") {
    return new Response("Method Not Allowed", { status: 405 });
  }
  try {
    const { rows } = await pool.query(`
      select
        (select count(*) from questions)            as questions,
        (select count(*) from users)                as users,
        (select count(*) from interview_sessions)   as sessions,
        (select count(*) from interview_answers)    as answers
    `);
    const row = rows[0];
    return Response.json({
      branch: process.env.NEON_BRANCH ?? "unknown",
      function: "stats",
      database: "postgres",
      questions: Number(row.questions),
      users: Number(row.users),
      sessions: Number(row.sessions),
      answers: Number(row.answers),
      at: new Date().toISOString(),
    });
  } catch (error) {
    console.error("stats query failed", error);
    return Response.json({ error: "query_failed" }, { status: 500 });
  }
}
