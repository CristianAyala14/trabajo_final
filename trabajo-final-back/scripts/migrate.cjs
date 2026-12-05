const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { Client } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });

async function migrate(client, directory = path.join(__dirname, '../migrations'), statusOnly = false) {
  const names = (await fs.readdir(directory)).filter(n => /^\d{3}_[a-z0-9_]+\.sql$/.test(n)).sort();
  if (!names.length) throw new Error('No se encontraron migraciones.');
  if (new Set(names.map(n => n.slice(0, 3))).size !== names.length) throw new Error('Hay versiones duplicadas.');
  const files = await Promise.all(names.map(async name => {
    const sql = (await fs.readFile(path.join(directory, name), 'utf8')).replace(/\r\n/g, '\n');
    return { name, sql, hash: createHash('sha256').update(sql).digest('hex') };
  }));
  await client.query('BEGIN');
  try {
    await client.query("SET LOCAL lock_timeout = '10s'");
    await client.query('SELECT pg_advisory_xact_lock(103, 20261205)');
    const exists = (await client.query("SELECT to_regclass('public.folio_migrations') AS table_name")).rows[0].table_name;
    let history = [];
    if (exists) {
      history = (await client.query('SELECT version, checksum FROM public.folio_migrations ORDER BY version')).rows;
    } else {
      const objects = await client.query(`SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%'
        UNION ALL SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
        WHERE n.nspname NOT IN ('pg_catalog','information_schema') LIMIT 1`);
      if (objects.rowCount) throw new Error('La base contiene objetos sin historial de Folio. Se requiere una base nueva y vacía.');
    }
    for (let i = 0; i < history.length; i++) {
      if (files[i]?.name !== history[i].version || files[i]?.hash !== history[i].checksum) {
        throw new Error('El historial no coincide con las migraciones. No modificar versiones ya aplicadas.');
      }
    }
    if (!statusOnly) {
      if (!exists) await client.query(`CREATE TABLE public.folio_migrations (
        version text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
      )`);
      for (const file of files.slice(history.length)) {
        await client.query(file.sql);
        await client.query('INSERT INTO public.folio_migrations(version,checksum) VALUES ($1,$2)', [file.name, file.hash]);
      }
    }
    await client.query('COMMIT');
    return files.map((f,i) => ({ version: f.name, estado: i < history.length ? 'aplicada' : statusOnly ? 'pendiente' : 'aplicada ahora' }));
  } catch (error) { await client.query('ROLLBACK'); throw error; }
}

async function main() {
  if (!/^postgres(?:ql)?:\/\//.test(process.env.DB_URL || '')) throw new Error('Configurar DB_URL en .env.');
  const client = new Client({ connectionString: process.env.DB_URL, connectionTimeoutMillis: 5000 });
  try {
    await client.connect();
    console.table(await migrate(client, undefined, process.argv.includes('--status')));
  } finally { await client.end(); }
}
if (require.main === module) main().catch(error => {
  console.error(error.code ? `No se pudieron aplicar las migraciones (código ${error.code}). Revisar conexión, permisos y esquema.` : error.message);
  process.exitCode = 1;
});
module.exports = { migrate };
