import { env } from "cloudflare:workers";
import { loadSnapshot, readSnapshot } from "../lib/snapshotCache";
import type { RepoReadOptions } from "./serviceRepository";
import type { IncidentHistory } from "../types";
import type { Locale } from "../lib/locale";

// 子テーブルを別々に集約し、更新履歴と対象サービスの直積を避ける。
const SELECT_INCIDENTS = `
  SELECT i.id, i.slug, i.incident_impact AS incidentImpact,
         i.title_ja, i.title_en, i.description_ja, i.description_en,
         i.published_at AS publishedAt, i.started_at AS startedAt, i.updated_at AS updatedAt,
         i.resolved_at AS resolvedAt, i.estimated_resolve_date AS estimatedResolveDate,
         i.cause_ja, i.cause_en, i.external_link AS externalLink, i.last_notified_at AS lastNotifiedAt,
         (SELECT json_group_array(service_id ORDER BY service_id)
          FROM affected_services WHERE incident_id = i.id) AS affected,
         (SELECT json_group_array(json_object(
            'id', id, 'status', status, 'body', json_object('ja', body_ja, 'en', body_en),
            'createdAt', created_at) ORDER BY created_at, id)
          FROM incident_updates WHERE incident_id = i.id) AS history
  FROM incident_histories i`;

type IncidentRow = Omit<
  IncidentHistory,
  "affectedServiceIds" | "updates" | "title" | "description" | "cause"
> & {
  title_ja: string;
  title_en: string;
  description_ja: string;
  description_en: string;
  cause_ja: string | null;
  cause_en: string | null;
  affected: string;
  history: string;
};

function toIncident({
  title_ja,
  title_en,
  description_ja,
  description_en,
  cause_ja,
  cause_en,
  affected,
  history,
  ...incident
}: IncidentRow): IncidentHistory {
  return {
    ...incident,
    title: { ja: title_ja, en: title_en },
    description: { ja: description_ja, en: description_en },
    cause: cause_ja && cause_en ? { ja: cause_ja, en: cause_en } : null,
    affectedServiceIds: JSON.parse(affected),
    updates: JSON.parse(history),
  };
}

export async function getIncidentHistories(
  locale: Locale = "ja",
  options: RepoReadOptions = {},
): Promise<IncidentHistory[]> {
  return loadSnapshot(locale, "incidents", options.skipCache, async () => {
    const limit = Number(process.env.STATUS_RECENT_INCIDENTS_LIMIT);
    const { results } = await env.DB.prepare(
      SELECT_INCIDENTS + " ORDER BY publishedAt DESC, i.id LIMIT ?",
    )
      .bind(Number.isSafeInteger(limit) && limit > 0 ? limit : 20)
      .all<IncidentRow>();
    return results.map(toIncident);
  });
}

export async function getIncidentBySlug(
  slug: string,
  locale: Locale = "ja",
): Promise<IncidentHistory | null> {
  const match = (await readSnapshot(locale, "incidents"))?.find(
    (incident) => incident.slug === slug,
  );
  if (match) return match;
  const row = await env.DB.prepare(SELECT_INCIDENTS + " WHERE slug = ?")
    .bind(slug)
    .first<IncidentRow>();
  return row ? toIncident(row) : null;
}
