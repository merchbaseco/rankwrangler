---
summary: How to read production data safely, and what a write needs.
read_when:
  - inspecting production data to debug, validate or answer a question
  - about to write to the production database
---

# Database queries

**Read only, with a `LIMIT` and a time window. A write needs Zach's yes in the current conversation.** Never
print credentials, API keys or identity mappings.

Production has no `psql` and no database container. Queries run through the server container on the Mac mini
(`mac-mini-ops` skill), which already holds the connection settings:

```bash
docker exec -i -w /app/apps/server rankwrangler-server node --input-type=module - <<'NODE'
import postgres from 'postgres';
const e = process.env;
const sql = postgres({
    host: e.RANKWRANGLER_DATABASE_HOST, port: Number(e.RANKWRANGLER_DATABASE_PORT),
    database: e.RANKWRANGLER_DATABASE_NAME, username: e.RANKWRANGLER_DATABASE_USER,
    password: e.RANKWRANGLER_DATABASE_PASSWORD, ssl: 'verify-full', max: 1, prepare: false,
});
console.log(await sql.begin('read only', async tx => {
    await tx`set local statement_timeout = '30s'`;
    return tx`select asin, created_at from products order by created_at desc limit 20`;
}));
await sql.end();
NODE
```

- Set the timeout inside the transaction. The pooled port rejects it as a connection option.
- A slow query competes with live requests. Run `EXPLAIN` first on anything that isn't an indexed lookup.
- For a write, drop `'read only'` for that one statement, then report what changed and how you checked it.
