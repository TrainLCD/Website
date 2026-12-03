import { env } from "cloudflare:workers";
import type { IncidentHistory, Service } from "../types";
import type { Locale } from "./locale";

type Snapshot = { services: Service[]; incidents: IncidentHistory[] };
type Section = keyof Snapshot;

// 同期失敗や競合時も、古いデータが無期限に公開されるのを防ぐ。
const EXPIRATION_SECONDS = 300;

export async function readSnapshot<K extends Section>(
  locale: Locale,
  section: K,
): Promise<Snapshot[K] | null> {
  try {
    return await env.STATUS_SNAPSHOTS.get<Snapshot[K]>(
      `v1:${locale}:${section}`,
      "json",
    );
  } catch (error) {
    console.warn("[StatusKV] スナップショットの読み取りに失敗しました", error);
    return null;
  }
}

export async function writeSnapshot<K extends Section>(
  locale: Locale,
  section: K,
  value: Snapshot[K],
): Promise<void> {
  await env.STATUS_SNAPSHOTS.put(
    `v1:${locale}:${section}`,
    JSON.stringify(value),
    {
      expirationTtl: EXPIRATION_SECONDS,
    },
  );
}

export async function writeSnapshots(
  snapshots: (Snapshot & { locale: Locale })[],
): Promise<void> {
  await Promise.all(
    snapshots.flatMap(({ locale, services, incidents }) => [
      writeSnapshot(locale, "services", services),
      writeSnapshot(locale, "incidents", incidents),
    ]),
  );
}

export async function loadSnapshot<K extends Section>(
  locale: Locale,
  section: K,
  skipCache: boolean | undefined,
  load: () => Promise<Snapshot[K]>,
): Promise<Snapshot[K]> {
  if (skipCache) return load();
  const cached = await readSnapshot(locale, section);
  if (cached !== null) return cached;
  const fresh = await load();
  try {
    await writeSnapshot(locale, section, fresh);
  } catch (error) {
    console.warn("[StatusKV] スナップショットの補充に失敗しました", error);
  }
  return fresh;
}
