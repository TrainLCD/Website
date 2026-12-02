// PostgreSQL の一貫した読み取りスナップショットを、空または移行途中の D1 と照合する。
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";

const tables = {
  service_definitions: ["id"],
  service_status_snapshots: ["id"],
  incident_histories: ["id"],
  incident_updates: ["id"],
  affected_services: ["incident_id", "service_id"],
};
const identifier = (name) => '"' + name.replaceAll('"', '""') + '"';

async function readPostgres(url) {
  const client = new pg.Client({
    connectionString: url,
    // Prisma は timestamp without time zone に UTC を記録していた。
    types: {
      getTypeParser: (oid, format) =>
        oid === 1114
          ? (value) => new Date(value.replace(" ", "T") + "Z").toISOString()
          : pg.types.getTypeParser(oid, format),
    },
  });
  await client.connect();
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const schema = new URL(url).searchParams.get("schema") || "public";
    const snapshot = [];
    for (const [name, keys] of Object.entries(tables)) {
      const result = await client.query({
        text: `SELECT * FROM ${identifier(schema)}.${identifier(name)}`,
        rowMode: "array",
      });
      snapshot.push({
        name,
        keys,
        columns: result.fields.map((field) => field.name),
        rows: result.rows,
      });
    }
    await client.query("COMMIT");
    return snapshot;
  } finally {
    await client.end();
  }
}

function migrate(snapshot, database, local, directory) {
  const batchFile = join(directory, "batch.json");
  function query(sql, params = []) {
    writeFileSync(batchFile, JSON.stringify([{ sql, params }]), {
      mode: 0o600,
    });
    const args = ["d1", "raw", database, "--batch", "@" + batchFile];
    if (local) args.push("--local");
    const out = execFileSync("cf", args, {
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
    });
    const [result] = JSON.parse(out);
    if (!result?.success) throw new Error("D1 のクエリに失敗しました");
    return result.results.rows;
  }

  // 既存行の全カラムを検査する。相違するデータや移行元に無い行には上書きしない。
  function missingRows({ name, columns, keys, rows }) {
    const indices = keys.map((key) => columns.indexOf(key));
    const keyOf = (row) => JSON.stringify(indices.map((index) => row[index]));
    const remaining = new Map(rows.map((row) => [keyOf(row), row]));
    const select = `SELECT ${columns.map(identifier).join(",")} FROM ${name} ORDER BY ${keys.join(",")}`;
    for (let offset = 0; ; offset += 100) {
      const page = query(`${select} LIMIT 100 OFFSET ${offset}`);
      for (const row of page) {
        const key = keyOf(row);
        if (JSON.stringify(remaining.get(key)) !== JSON.stringify(row)) {
          throw new Error(`${name} の内容が移行元と異なります (主キー ${key})`);
        }
        remaining.delete(key);
      }
      if (page.length < 100) return [...remaining.values()];
    }
  }

  const pending = snapshot.map(missingRows);
  for (const [i, { name, columns, keys }] of snapshot.entries()) {
    const values = columns
      .map((_, index) => `value ->> '$[${index}]'`)
      .join(",");
    const sql = `INSERT INTO ${name} (${columns.map(identifier).join(",")})
      SELECT ${values} FROM json_each(?) WHERE true ON CONFLICT (${keys.join(",")}) DO NOTHING`;
    let chunk = [];
    let bytes = 0;
    for (const row of pending[i]) {
      const size = Buffer.byteLength(JSON.stringify(row));
      if (chunk.length && (bytes + size > 256_000 || chunk.length >= 100)) {
        query(sql, [JSON.stringify(chunk)]);
        chunk = [];
        bytes = 0;
      }
      chunk.push(row);
      bytes += size;
    }
    if (chunk.length) query(sql, [JSON.stringify(chunk)]);
  }
  for (const table of snapshot) {
    if (missingRows(table).length)
      throw new Error(`${table.name} に未移行の行があります`);
    console.log(`${table.name}: ${table.rows.length} 行の全カラムが一致`);
  }
}

async function main() {
  const [mode, remoteId, ...extra] = process.argv.slice(2);
  const local = mode === "--local";
  if (
    extra.length ||
    !(
      (local && !remoteId) ||
      (mode === "--remote" &&
        /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(remoteId))
    )
  ) {
    throw new Error(
      "使い方: npm run db:import -- --local または --remote <D1 UUID>",
    );
  }
  if (!process.env.DATABASE_URL)
    throw new Error("移行元の DATABASE_URL が必要です");
  const snapshot = await readPostgres(process.env.DATABASE_URL);
  const directory = mkdtempSync(join(tmpdir(), "trainlcd-d1-"));
  try {
    migrate(
      snapshot,
      local ? "00000000-0000-4000-8000-000000000001" : remoteId,
      local,
      directory,
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
