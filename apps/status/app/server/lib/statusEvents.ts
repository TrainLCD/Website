import { nanoid } from "nanoid";
import type { StatusType, LocaleText } from "../types";
import { env } from "cloudflare:workers";
import { getServices } from "../repo/serviceRepository";
import { getIncidentHistories } from "../repo/incidentRepository";
import { writeSnapshots } from "./snapshotCache";

/**
 * ステータスイベント（サービス状態 / インシデント）の適用ロジック。
 *
 * `POST /api/status/events` と管理画面 API(`/api/admin/events`) の両方から使う
 * 共有コア。検証・DB 書き込み・Workers KV 再同期をここに集約し、エンドポイント側は
 * 認証とペイロード組み立てに専念する。
 */

// ---- リクエストペイロード型定義 ----

export type ServiceEventPayload = {
  serviceId: string;
  status: StatusType;
  summary: LocaleText;
  statusSince?: string;
};

export type IncidentUpdatePayload = {
  id?: string;
  status: StatusType;
  body: LocaleText;
  createdAt?: string;
};

export type IncidentEventPayload = {
  id?: string;
  slug?: string;
  impact: StatusType;
  affectedServiceIds: string[];
  title: LocaleText;
  description: LocaleText;
  startedAt: string;
  resolvedAt?: string | null;
  cause?: LocaleText | null;
  externalLink?: string | null;
  updates?: IncidentUpdatePayload[];
};

export type StatusEventPayload = {
  services?: ServiceEventPayload[];
  incidents?: IncidentEventPayload[];
};

// ---- バリデーション制限 ----

const MAX_STRING_LENGTH = 10000;
const MAX_ARRAY_SIZE = 100;
const MAX_SERVICES = 50;
const MAX_INCIDENTS = 50;
const MAX_UPDATES_PER_INCIDENT = 100;

// Workers KV 反映の最大待機時間（best-effort）。これを超えても DB は正本なので応答を返す。
const SNAPSHOT_REFRESH_TIMEOUT_MS = 5_000;

// ---- バリデーション関数 ----

const VALID_STATUS_TYPES: StatusType[] = [
  "operational",
  "maintenance",
  "partiallyMaintenance",
  "degraded",
  "partiallyDegraded",
  "outage",
  "unknown",
];

function isValidStatusType(status: unknown): status is StatusType {
  return (
    typeof status === "string" &&
    VALID_STATUS_TYPES.includes(status as StatusType)
  );
}

function isValidLocaleText(text: unknown): text is LocaleText {
  if (
    typeof text !== "object" ||
    text === null ||
    !("ja" in text) ||
    !("en" in text) ||
    typeof (text as LocaleText).ja !== "string" ||
    typeof (text as LocaleText).en !== "string"
  ) {
    return false;
  }

  const { ja, en } = text as LocaleText;
  return ja.length <= MAX_STRING_LENGTH && en.length <= MAX_STRING_LENGTH;
}

function isValidISODate(dateStr: string): boolean {
  if (!dateStr || typeof dateStr !== "string") return false;
  // Check for basic ISO 8601 format (YYYY-MM-DD or full timestamp)
  const iso8601Regex = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d{3})?Z?)?$/;
  if (!iso8601Regex.test(dateStr)) return false;
  const date = new Date(dateStr);
  return !isNaN(date.getTime());
}

function isValidUrl(url: string): boolean {
  try {
    const parsedUrl = new URL(url);
    // Only allow http and https protocols
    return parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:";
  } catch {
    return false;
  }
}

function validateServicePayload(
  service: unknown,
): service is ServiceEventPayload {
  if (typeof service !== "object" || service === null) {
    return false;
  }
  const s = service as Record<string, unknown>;

  if (
    typeof s.serviceId !== "string" ||
    !s.serviceId ||
    s.serviceId.length > MAX_STRING_LENGTH
  ) {
    return false;
  }
  if (!isValidStatusType(s.status)) {
    return false;
  }
  if (!isValidLocaleText(s.summary)) {
    return false;
  }
  if (
    s.statusSince !== undefined &&
    (typeof s.statusSince !== "string" || !isValidISODate(s.statusSince))
  ) {
    return false;
  }

  return true;
}

function validateIncidentUpdatePayload(
  update: unknown,
): update is IncidentUpdatePayload {
  if (typeof update !== "object" || update === null) {
    return false;
  }
  const u = update as Record<string, unknown>;

  if (!isValidStatusType(u.status)) {
    return false;
  }
  if (!isValidLocaleText(u.body)) {
    return false;
  }
  if (
    u.id !== undefined &&
    (typeof u.id !== "string" || u.id.length > MAX_STRING_LENGTH)
  ) {
    return false;
  }
  if (
    u.createdAt !== undefined &&
    (typeof u.createdAt !== "string" || !isValidISODate(u.createdAt))
  ) {
    return false;
  }

  return true;
}

function validateIncidentPayload(
  incident: unknown,
): incident is IncidentEventPayload {
  if (typeof incident !== "object" || incident === null) {
    return false;
  }
  const i = incident as Record<string, unknown>;

  if (!isValidStatusType(i.impact)) {
    return false;
  }
  if (
    !Array.isArray(i.affectedServiceIds) ||
    i.affectedServiceIds.length === 0 ||
    i.affectedServiceIds.length > MAX_ARRAY_SIZE
  ) {
    return false;
  }
  if (
    !i.affectedServiceIds.every(
      (id: unknown) => typeof id === "string" && id.length <= MAX_STRING_LENGTH,
    )
  ) {
    return false;
  }
  if (!isValidLocaleText(i.title)) {
    return false;
  }
  if (!isValidLocaleText(i.description)) {
    return false;
  }
  if (
    typeof i.startedAt !== "string" ||
    !i.startedAt ||
    !isValidISODate(i.startedAt)
  ) {
    return false;
  }

  // オプショナルフィールドのバリデーション
  if (
    i.id !== undefined &&
    (typeof i.id !== "string" || i.id.length > MAX_STRING_LENGTH)
  ) {
    return false;
  }
  if (
    i.slug !== undefined &&
    (typeof i.slug !== "string" || i.slug.length > MAX_STRING_LENGTH)
  ) {
    return false;
  }
  if (
    i.resolvedAt !== undefined &&
    i.resolvedAt !== null &&
    (typeof i.resolvedAt !== "string" || !isValidISODate(i.resolvedAt))
  ) {
    return false;
  }
  if (
    i.cause !== undefined &&
    i.cause !== null &&
    !isValidLocaleText(i.cause)
  ) {
    return false;
  }
  if (
    i.externalLink !== undefined &&
    i.externalLink !== null &&
    (typeof i.externalLink !== "string" ||
      i.externalLink.length > MAX_STRING_LENGTH ||
      !isValidUrl(i.externalLink))
  ) {
    return false;
  }
  if (i.updates !== undefined) {
    if (
      !Array.isArray(i.updates) ||
      i.updates.length > MAX_UPDATES_PER_INCIDENT
    ) {
      return false;
    }
    if (!i.updates.every(validateIncidentUpdatePayload)) {
      return false;
    }
  }

  return true;
}

export function validatePayload(
  body: unknown,
): { valid: true; data: StatusEventPayload } | { valid: false; error: string } {
  if (typeof body !== "object" || body === null) {
    return {
      valid: false,
      error: "リクエストボディはオブジェクトである必要があります",
    };
  }

  const payload = body as Record<string, unknown>;

  // services または incidents の少なくとも一方は必要
  if (!payload.services && !payload.incidents) {
    return {
      valid: false,
      error: "services または incidents の少なくとも一方を指定してください",
    };
  }

  // services のバリデーション
  if (payload.services !== undefined) {
    if (!Array.isArray(payload.services)) {
      return { valid: false, error: "services は配列である必要があります" };
    }
    if (payload.services.length > MAX_SERVICES) {
      return {
        valid: false,
        error: `services の配列は最大 ${MAX_SERVICES} 個までです`,
      };
    }
    for (const service of payload.services) {
      if (!validateServicePayload(service)) {
        return { valid: false, error: "services の形式が正しくありません" };
      }
    }
  }

  // incidents のバリデーション
  if (payload.incidents !== undefined) {
    if (!Array.isArray(payload.incidents)) {
      return { valid: false, error: "incidents は配列である必要があります" };
    }
    if (payload.incidents.length > MAX_INCIDENTS) {
      return {
        valid: false,
        error: `incidents の配列は最大 ${MAX_INCIDENTS} 個までです`,
      };
    }
    for (const incident of payload.incidents) {
      if (!validateIncidentPayload(incident)) {
        return { valid: false, error: "incidents の形式が正しくありません" };
      }
    }
  }

  return { valid: true, data: payload as StatusEventPayload };
}

// ---- ID / スラッグ生成 ----

function generateId(): string {
  return nanoid();
}

function generateSlug(title: string): string {
  // タイトルから基本的なスラッグを生成（ASCIIのみ許可、ダイアクリティクス除去）
  const baseSlug = title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // ダイアクリティクス除去
    .replace(/[^a-z0-9\s-]/g, "") // a-z, 0-9, スペース, ハイフンのみ許可
    .replace(/\s+/g, "-") // スペースをハイフンに
    .replace(/-+/g, "-") // ハイフン連続を1つに
    .replace(/^-|-$/g, "") // 先頭・末尾のハイフン除去
    .substring(0, 50);

  // baseSlugが空の場合は'incident'を使用
  return `${baseSlug || "incident"}-${nanoid(10)}`;
}

// D1 の単一パラメーターの上限（2 MB）に収まる UTF-8 の JSON 配列に分ける。
function* jsonChunks<T>(items: T[]) {
  const encoder = new TextEncoder();
  let rows: string[] = [];
  let bytes = 2;
  for (const item of items) {
    const row = JSON.stringify(item);
    const size = encoder.encode(row).byteLength + 1;
    if (rows.length && bytes + size > 1_000_000) {
      yield `[${rows.join(",")}]`;
      rows = [];
      bytes = 2;
    }
    rows.push(row);
    bytes += size;
  }
  if (rows.length) yield `[${rows.join(",")}]`;
}

// 一つのイベントに含まれる全変更を一つの D1 トランザクションで確定する。
async function persistEvents(payload: StatusEventPayload): Promise<void> {
  const db = env.DB;
  const now = new Date().toISOString();
  const statements: D1PreparedStatement[] = [];

  for (const service of payload.services ?? []) {
    // 最新行が同じ状態なら、その行の開始時刻を保持して説明だけを更新する。
    statements.push(
      db
        .prepare(
          `
      INSERT INTO service_status_snapshots
        (id, service_id, status, summary_ja, summary_en, status_since, updated_at, created_at)
      VALUES ((SELECT CASE WHEN status = ? THEN id END FROM service_status_snapshots
               WHERE service_id = ? ORDER BY created_at DESC, id DESC LIMIT 1), ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET summary_ja = excluded.summary_ja,
        summary_en = excluded.summary_en, updated_at = excluded.updated_at
    `,
        )
        .bind(
          service.status,
          service.serviceId,
          service.serviceId,
          service.status,
          service.summary.ja,
          service.summary.en,
          service.statusSince
            ? new Date(service.statusSince).toISOString()
            : now,
          now,
          now,
        ),
    );
  }

  for (const incident of payload.incidents ?? []) {
    const id = incident.id || generateId();
    statements.push(
      db
        .prepare(
          `
      INSERT INTO incident_histories
        (id, slug, incident_impact, title_ja, title_en, description_ja, description_en, started_at,
         resolved_at, cause_ja, cause_en, external_link, published_at, updated_at, created_at, last_notified_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET incident_impact = excluded.incident_impact,
        title_ja = excluded.title_ja, title_en = excluded.title_en,
        description_ja = excluded.description_ja, description_en = excluded.description_en,
        started_at = excluded.started_at, resolved_at = excluded.resolved_at, cause_ja = excluded.cause_ja,
        cause_en = excluded.cause_en, external_link = excluded.external_link,
        updated_at = excluded.updated_at, last_notified_at = excluded.last_notified_at
    `,
        )
        .bind(
          id,
          incident.slug || generateSlug(incident.title.ja),
          incident.impact,
          incident.title.ja,
          incident.title.en,
          incident.description.ja,
          incident.description.en,
          new Date(incident.startedAt).toISOString(),
          incident.resolvedAt
            ? new Date(incident.resolvedAt).toISOString()
            : null,
          incident.cause?.ja || null,
          incident.cause?.en || null,
          incident.externalLink || null,
          now,
          now,
          now,
          now,
        ),
    );

    statements.push(
      db
        .prepare("DELETE FROM affected_services WHERE incident_id = ?")
        .bind(id),
    );
    for (const ids of jsonChunks([...new Set(incident.affectedServiceIds)])) {
      statements.push(
        db
          .prepare(
            `
          INSERT INTO affected_services (incident_id, service_id, created_at)
          SELECT ?, value, ? FROM json_each(?)
        `,
          )
          .bind(id, now, ids),
      );
    }

    if (incident.updates?.length) {
      const updates = incident.updates.map((update) => ({
        id: update.id || generateId(),
        status: update.status,
        body: update.body,
        createdAt: update.createdAt
          ? new Date(update.createdAt).toISOString()
          : now,
      }));
      // 所属先を変更しようとした場合、DB のトリガーがバッチ全体を取り消す。
      for (const chunk of jsonChunks(updates)) {
        statements.push(
          db
            .prepare(
              `
            INSERT INTO incident_updates (id, incident_id, status, body_ja, body_en, created_at)
            SELECT value ->> '$.id', ?, value ->> '$.status', value ->> '$.body.ja',
                   value ->> '$.body.en', value ->> '$.createdAt' FROM json_each(?) WHERE true
            ON CONFLICT(id) DO UPDATE SET incident_id = excluded.incident_id, status = excluded.status,
              body_ja = excluded.body_ja, body_en = excluded.body_en
          `,
            )
            .bind(id, chunk),
        );
      }
    }
  }
  if (statements.length) await db.batch(statements);
}

// DB の最新状態から各ロケールのスナップショットを再構築し、Workers KV へ反映する。
// 公開ページはこの Workers KV スナップショットを読む（ポーリング）ため、
// 障害更新の内容がここで読み取り層へ反映される。
export async function refreshSnapshots(): Promise<void> {
  const locales = ["ja", "en"] as const;

  // DB から最新データを取得（Workers KV キャッシュをバイパス）
  const snapshots = await Promise.all(
    locales.map(async (locale) => {
      const [services, incidents] = await Promise.all([
        getServices(locale, { skipCache: true }),
        getIncidentHistories(locale, { skipCache: true }),
      ]);
      return { locale, services, incidents };
    }),
  );

  await writeSnapshots(snapshots);
  console.log("[StatusEvents] Workers KV のスナップショットを更新しました");
}

/**
 * 検証済みペイロードを適用する: DB を更新し、読み取り層(Workers KV)へ反映する。
 *
 * DB は正本なので、Workers KV への反映失敗・遅延はリクエスト全体を失敗させない
 * （best-effort + タイムアウト）。DB 更新自体が失敗した場合は例外を送出する。
 */
export async function applyStatusEvents(
  payload: StatusEventPayload,
): Promise<void> {
  await persistEvents(payload);

  // 読み取り層(Workers KV)へ反映。DB は既に更新済み（正本）なので、
  // Workers KV への反映失敗・遅延はリクエスト全体を失敗させない。
  let refreshTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      refreshSnapshots(),
      new Promise<never>((_, reject) => {
        refreshTimer = setTimeout(
          () => reject(new Error("Workers KV refresh timeout")),
          SNAPSHOT_REFRESH_TIMEOUT_MS,
        );
      }),
    ]);
  } catch (error) {
    console.error(
      '[StatusEvents] Workers KV の更新に失敗しました（DB は更新済み。`{"refresh":true}` で再同期可能）:',
      error,
    );
  } finally {
    clearTimeout(refreshTimer);
  }
}
