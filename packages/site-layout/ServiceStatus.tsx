'use client';

import { useEffect, useState } from 'react';
import styles from './ServiceStatus.module.css';
import { ErrorIcon } from './icons/Error';
import { WarningIcon } from './icons/Warning';

type StatusType =
  | 'operational'
  | 'maintenance'
  | 'partiallyMaintenance'
  | 'degraded'
  | 'partiallyDegraded'
  | 'outage'
  | 'unknown';

const statusColorMap = {
  operational: '#22c55e',
  partiallyMaintenance: '#eab308',
  maintenance: '#eab308',
  partiallyDegraded: '#eab308',
  degraded: '#eab308',
  outage: '#ef4444',
  unknown: '#ef4444',
} as const;

const statusText = {
  operational: '異常なし',
  partiallyMaintenance: '支障あり',
  maintenance: 'メンテナンス中',
  partiallyDegraded: '支障あり',
  degraded: '支障あり',
  outage: '障害発生中',
  unknown: '調査中',
} as const;

type Snapshot = {
  statusLabel: StatusType;
};

const englishStatusText: Record<StatusType, string> = {
  operational: 'Operational',
  partiallyMaintenance: 'Partial maintenance',
  maintenance: 'Maintenance',
  partiallyDegraded: 'Partially degraded',
  degraded: 'Degraded',
  outage: 'Outage',
  unknown: 'Investigating',
};

type ServiceStatusProps = {
  endpoint: string;
  locale?: 'ja' | 'en';
  local?: boolean;
};

export const ServiceStatus = ({ endpoint, locale = 'ja', local = false }: ServiceStatusProps) => {
  const [statusLabel, setStatusLabel] = useState<StatusType | null>(null);

  useEffect(() => {
    const fetchStatus = async () => {
      try {
        const response = await fetch(endpoint);
        if (!response.ok) {
          throw new Error('Failed to fetch status');
        }
        const data: Snapshot = await response.json();
        setStatusLabel(data.statusLabel);
      } catch (error) {
        console.error('Error fetching service status:', error);
        setStatusLabel('unknown');
      }
    };

    fetchStatus();
  }, [endpoint]);

  const StatusIcon = () => {
    if (statusLabel === null) {
      return null;
    }

    switch (statusLabel) {
      case 'operational':
        return <span className={styles.indicator} />;
      case 'maintenance':
      case 'partiallyMaintenance':
      case 'degraded':
      case 'partiallyDegraded':
        return <WarningIcon color={statusColorMap.maintenance} />;
      case 'outage':
        return <ErrorIcon color={statusColorMap.outage} />;
      case 'unknown':
        return <ErrorIcon color={statusColorMap.unknown} />;
      default:
        return null;
    }
  };

  return (
    <a
      className={styles.container}
      href={local ? '/' : 'https://status.trainlcd.app'}
      rel="noopener noreferrer"
      target={local ? undefined : '_blank'}
    >
      <span className={styles.label}>{locale === 'ja' ? '障害情報' : 'Status'}</span>
      {statusLabel !== null && (
        <span className={styles.status}>
          <StatusIcon />
          <span className={styles.statusText}>{(locale === 'ja' ? statusText : englishStatusText)[statusLabel]}</span>
        </span>
      )}
    </a>
  );
};
