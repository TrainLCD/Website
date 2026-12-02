import { env } from "cloudflare:workers";
import { loadSnapshot, readSnapshot } from "../lib/snapshotCache";
import type { RepoReadOptions } from "./serviceRepository";
import type { IncidentHistory, IncidentUpdate } from "../types";
import type { Locale } from "../lib/locale";

const SELECT_INCIDENTS = `
  SELECT i.id, i.slug, i.incident_impact AS incidentImpact,
         i.title_ja, i.title_en, i.description_ja, i.description_en,
         i.published_at AS publishedAt, i.started_at AS startedAt, i.updated_at AS updatedAt,
         i.resolved_at AS resolvedAt, i.estimated_resolve_date AS estimatedResolveDate,
         i.cause_ja, i.cause_en, i.external_link AS externalLink, i.last_notified_at AS lastNotifiedAt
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
};

function toIncident({
  title_ja,
  title_en,
  description_ja,
  description_en,
  cause_ja,
  cause_en,
  ...incident
}: IncidentRow): IncidentHistory {
  return {
    ...incident,
    title: { ja: title_ja, en: title_en },
    description: { ja: description_ja, en: description_en },
    cause: cause_ja && cause_en ? { ja: cause_ja, en: cause_en } : null,
    affectedServiceIds: [],
    updates: [],
  };
}

type AffectedRow = { incident_id: string; service_id: string };

type UpdateRow = Pick<IncidentUpdate, "id" | "status" | "createdAt"> & {
  incident_id: string;
  body_ja: string;
  body_en: string;
};

// 同じトランザクションで親子を読み、長い履歴も D1 の一行に集約しない。
async function readIncidents(
  selection: string,
  value: string | number,
): Promise<IncidentHistory[]> {
  const db = env.DB;
  const selectedIds = `SELECT i.id FROM incident_histories i ${selection}`;
  const [parents, affected, updates] = (await db.batch([
    db.prepare(`${SELECT_INCIDENTS} ${selection}`).bind(value),
    db
      .prepare(
        `SELECT incident_id, service_id FROM affected_services
      WHERE incident_id IN (${selectedIds}) ORDER BY incident_id, service_id`,
      )
      .bind(value),
    db
      .prepare(
        `SELECT incident_id, id, status, body_ja, body_en, created_at AS createdAt
      FROM incident_updates WHERE incident_id IN (${selectedIds})
      ORDER BY incident_id, created_at, id`,
      )
      .bind(value),
  ])) as [D1Result<IncidentRow>, D1Result<AffectedRow>, D1Result<UpdateRow>];
  const incidents = parents.results.map(toIncident);
  const byId = new Map(incidents.map((incident) => [incident.id, incident]));
  for (const row of affected.results) {
    byId.get(row.incident_id)!.affectedServiceIds.push(row.service_id);
  }
  for (const { incident_id, body_ja, body_en, ...update } of updates.results) {
    byId
      .get(incident_id)!
      .updates.push({ ...update, body: { ja: body_ja, en: body_en } });
  }
  return incidents;
}

export async function getIncidentHistories(
  locale: Locale = "ja",
  options: RepoReadOptions = {},
): Promise<IncidentHistory[]> {
  return loadSnapshot(locale, "incidents", options.skipCache, async () => {
    const limit = Number(process.env.STATUS_RECENT_INCIDENTS_LIMIT);
    return readIncidents(
      "ORDER BY i.published_at DESC, i.id LIMIT ?",
      Number.isSafeInteger(limit) && limit > 0 ? limit : 20,
    );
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
  const [incident] = await readIncidents("WHERE i.slug = ?", slug);
  return incident ?? null;
}
