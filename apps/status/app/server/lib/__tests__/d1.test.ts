import { readFileSync } from "node:fs";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { env } from "cloudflare:workers";
import {
  applyStatusEvents,
  refreshSnapshots,
  type IncidentEventPayload,
} from "../statusEvents";
import { computeStatusLabel, getServices } from "../../repo/serviceRepository";
import {
  getIncidentBySlug,
  getIncidentHistories,
} from "../../repo/incidentRepository";
import { readSnapshot } from "../snapshotCache";

const date = "2026-01-02T03:04:05.000Z";
const service = {
  serviceId: "tts",
  status: "outage" as const,
  summary: { ja: "障害", en: "Down" },
  statusSince: date,
};
const incident: IncidentEventPayload = {
  id: "i1",
  slug: "tts-issue",
  impact: "outage",
  affectedServiceIds: ["tts", "tts"],
  title: { ja: "件名", en: "Title" },
  description: { ja: "詳細", en: "Details" },
  startedAt: date,
  updates: [
    {
      id: "u1",
      status: "outage",
      body: { ja: "調査中", en: "Investigating" },
      createdAt: date,
    },
  ],
};
let runtime: Miniflare;
const kv = new Map<string, string>();

beforeAll(async () => {
  runtime = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: "export default {}",
      compatibilityDate: "2026-11-02",
      d1Databases: ["DB"],
    }),
  );
  env.DB = (await runtime.getD1Database("DB")) as unknown as D1Database;
  const schema = readFileSync(
    new URL("../../../../migrations/0001_status.sql", import.meta.url),
    "utf8",
  );
  await env.DB.exec(schema.replaceAll("\n", " "));
});
afterAll(async () => {
  await runtime.dispose();
});
beforeEach(async () => {
  kv.clear();
  env.STATUS_SNAPSHOTS = {
    get: vi.fn(async (key: string) => JSON.parse(kv.get(key) ?? "null")),
    put: vi.fn(async (key: string, value: string) => {
      kv.set(key, value);
    }),
  } as unknown as KVNamespace;
  await env.DB.exec(
    "DELETE FROM incident_histories; DELETE FROM service_definitions;",
  );
  await env.DB.prepare(
    "INSERT INTO service_definitions VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  )
    .bind("tts", "api", "音声", "Speech", "説明", "Description", date, date)
    .run();
});

describe("D1 のステータス履歴", () => {
  it("移行前の空のカタログは稼働状態不明とする", () => {
    expect(computeStatusLabel([])).toBe("unknown");
  });

  it("同じ状態の再投稿は説明だけを更新し、状態が変わると履歴を追加する", async () => {
    await applyStatusEvents({ services: [service] });
    await applyStatusEvents({
      services: [
        {
          ...service,
          statusSince: undefined,
          summary: { ja: "更新", en: "Updated" },
        },
      ],
    });
    expect(await getServices("en")).toMatchObject([
      { status: "outage", statusSince: date, statusSummary: { en: "Updated" } },
    ]);
    await applyStatusEvents({
      services: [{ ...service, status: "operational" }],
    });
    expect(
      await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM service_status_snapshots",
      ).first("n"),
    ).toBe(2);
    expect(await readSnapshot("ja", "services")).toEqual(
      await getServices("ja", { skipCache: true }),
    );
  });

  it("再投稿しても slug・公開時刻・更新履歴の作成時刻を保持する", async () => {
    await applyStatusEvents({ services: [service], incidents: [incident] });
    const original = await getIncidentBySlug("tts-issue");
    expect(original).toMatchObject({
      affectedServiceIds: ["tts"],
      title: incident.title,
      updates: [{ id: "u1", createdAt: date }],
    });
    await applyStatusEvents({
      incidents: [
        {
          ...incident,
          slug: "replacement",
          resolvedAt: date,
          updates: [
            {
              id: "u1",
              status: "operational",
              body: { ja: "復旧", en: "Resolved" },
            },
          ],
        },
      ],
    });
    const [updated] = await getIncidentHistories("en");
    expect(updated).toMatchObject({
      slug: "tts-issue",
      resolvedAt: date,
      publishedAt: original?.publishedAt,
      updates: [{ id: "u1", createdAt: date, body: { en: "Resolved" } }],
    });
    kv.clear();
    expect(await getIncidentBySlug("tts-issue")).toEqual(updated);
    expect(await getIncidentBySlug("missing")).toBeNull();
  });

  it("別の障害に属する更新 ID や未知のサービスを拒否し、イベントの変更をすべて取り消す", async () => {
    await applyStatusEvents({ services: [service], incidents: [incident] });
    await expect(
      applyStatusEvents({
        services: [{ ...service, status: "degraded" }],
        incidents: [{ ...incident, id: "i2", slug: "other" }],
      }),
    ).rejects.toThrow();
    await expect(
      applyStatusEvents({ services: [{ ...service, serviceId: "missing" }] }),
    ).rejects.toThrow();
    expect(await getIncidentBySlug("other")).toBeNull();
    expect(await getServices("ja", { skipCache: true })).toMatchObject([
      { status: "outage" },
    ]);
  });

  it("一覧の上限より古い障害も slug で D1 から取得できる", async () => {
    vi.stubEnv("STATUS_RECENT_INCIDENTS_LIMIT", "1");
    try {
      await applyStatusEvents({ services: [service], incidents: [incident] });
      await applyStatusEvents({
        incidents: [{ ...incident, id: "i2", slug: "recent", updates: [] }],
      });
      expect((await getIncidentHistories()).map((item) => item.slug)).toEqual([
        "recent",
      ]);
      expect(await getIncidentBySlug("tts-issue")).toMatchObject({ id: "i1" });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("KV 障害時にも D1 で読み書きでき、明示的な再同期で両言語のキャッシュを復旧できる", async () => {
    vi.mocked(env.STATUS_SNAPSHOTS.put).mockRejectedValueOnce(
      new Error("KV unavailable"),
    );
    await applyStatusEvents({ services: [service] });
    kv.clear();
    vi.mocked(env.STATUS_SNAPSHOTS.get).mockRejectedValueOnce(
      new Error("KV unavailable"),
    );
    expect(await getServices("en")).toMatchObject([
      { id: "tts", status: "outage" },
    ]);
    await refreshSnapshots();
    for (const locale of ["ja", "en"] as const) {
      expect(await readSnapshot(locale, "services")).toHaveLength(1);
      expect(await readSnapshot(locale, "incidents")).toEqual([]);
    }
  });
});
