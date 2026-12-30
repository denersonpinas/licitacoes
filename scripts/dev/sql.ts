// Utilitário de desenvolvimento: npx tsx scripts/dev/sql.ts "SELECT ..."
import "dotenv/config";
import { q, pool } from "../../src/lib/db";
const r = await q(process.argv[2]);
console.table(r);
await pool().end();
