import { env } from "cloudflare:workers";
import { loadSnapshot } from "../lib/snapshotCache";
import type { Service, StatusType } from "../types";
import type { Locale } from "../lib/locale";

export type RepoReadOptions = { skipCache?: boolean };

type ServiceRow = {
  id: string;
  category: Service["category"];
  label_ja: string;
  label_en: string;
  description_ja: string;
  description_en: string;
  status: StatusType | null;
  summary_ja: string;
  summary_en: string;
  status_since: string;
  updated_at: string;
};

export async function getServices(
  locale: Locale = "ja",
  options: RepoReadOptions = {},
): Promise<Service[]> {
  return loadSnapshot(locale, "services", options.skipCache, async () => {
    const { results } = await env.DB.prepare(
      `
      SELECT d.id, d.category, d.label_ja, d.label_en, d.description_ja, d.description_en,
             s.status, s.summary_ja, s.summary_en, s.status_since, s.updated_at
      FROM service_definitions d
      LEFT JOIN service_status_snapshots s ON s.id = (
        SELECT id FROM service_status_snapshots WHERE service_id = d.id
        ORDER BY created_at DESC, id DESC LIMIT 1
      )
      ORDER BY d.rowid
    `,
    ).all<ServiceRow>();
    return results.map((row) => {
      if (!row.status)
        throw new Error(`Missing status snapshot for service ${row.id}`);
      return {
        id: row.id,
        category: row.category,
        label: { ja: row.label_ja, en: row.label_en },
        description: { ja: row.description_ja, en: row.description_en },
        statusSummary: { ja: row.summary_ja, en: row.summary_en },
        status: row.status,
        statusSince: row.status_since,
        updatedAt: row.updated_at,
      };
    });
  });
}

/**
 * Calculates the overall status label from a list of services (pure function).
 * Extracted so the write path can derive a fresh label from freshly-fetched
 * services without going through the cache.
 */
export function computeStatusLabel(services: Service[]): StatusType {
  if (services.length === 0) return "unknown";
  const underMaintenanceServices = services.filter(
    (service) => service.status === "maintenance",
  );
  const degradedServices = services.filter(
    (service) => service.status === "degraded",
  );
  const hasOutage = services.some((service) => service.status === "outage");
  const isOperational = services.every(
    (service) => service.status === "operational",
  );

  if (underMaintenanceServices.length > 0) {
    if (underMaintenanceServices.length === services.length) {
      return "maintenance";
    }
    return "partiallyMaintenance";
  }
  if (degradedServices.length > 0) {
    if (degradedServices.length === services.length) {
      return "degraded";
    }
    return "partiallyDegraded";
  }
  if (hasOutage) {
    return "outage";
  }
  if (isOperational) {
    return "operational";
  }

  return "unknown";
}

/**
 * Calculates the overall status label based on current service statuses.
 */
export async function getStatusLabel(
  locale: Locale = "ja",
): Promise<StatusType> {
  const services = await getServices(locale);
  return computeStatusLabel(services);
}
