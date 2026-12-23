import { pool } from '../dist/db/pool.js';
import { bootstrap } from '../dist/db/bootstrap.js';

let client;
try {
  client = await pool.connect();
  const identity = await client.query('SELECT current_database() AS database, current_user AS role');
  console.log('[staging-db-diagnostic] connected', JSON.stringify(identity.rows[0]));
  const result = await bootstrap(client);
  console.log('[staging-db-diagnostic] bootstrap', result);
} catch (error) {
  console.error('[staging-db-diagnostic] failure', JSON.stringify({
    name: error?.name,
    code: error?.code,
    message: error?.message,
    detail: error?.detail,
    hint: error?.hint,
    schema: error?.schema,
    table: error?.table,
    column: error?.column,
    constraint: error?.constraint,
    routine: error?.routine,
  }));
  process.exitCode = 1;
} finally {
  if (client) client.release();
  await pool.end();
}
