// Minimal D1-compatible adapter for the offline demo and tests.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
export function openDemoDatabase() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../drizzle/0000_taskbox_primary.sql',import.meta.url),'utf8'));
  const DB={prepare(sql) {
    const statement=sqlite.prepare(sql);
    const bind=(...params)=>({
      first:async()=>statement.get(...params),
      run:async()=>({meta:{changes:statement.run(...params).changes}}),
    });
    return {...bind(),bind};
  }};
  return {env:{DB},close:()=>sqlite.close()};
}
