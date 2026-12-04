import { User } from '@patrol/types';
import { cleaningApi, driverApi, patrolApi, staffApi } from '../services/api';

export type NormalizedDivision = 'SECURITY' | 'CLEANING' | 'DRIVER' | 'STAFF';

export interface ActivityDetailRow {
  label: string;
  value: string;
}

export interface ActivityFeedItem {
  id: string;
  title: string;
  subtitle: string;
  actorName: string;
  timestamp: string;
  wibDate: string; // YYYY-MM-DD
  wibTimeLabel: string;
  statusLabel: string;
  statusVariant: 'success' | 'warning' | 'danger' | 'info';
  description: string;
  details: ActivityDetailRow[];
}

export function normalizeDivision(division?: string | null, role?: string | null): NormalizedDivision {
  const divUpper = String(division || '').toUpperCase();
  const roleUpper = String(role || '').toUpperCase();

  if (divUpper === 'CLEANING' || roleUpper === 'CLEANER' || roleUpper === 'CLEANING_STAFF') {
    return 'CLEANING';
  }
  if (divUpper === 'DRIVER' || roleUpper === 'DRIVER') {
    return 'DRIVER';
  }
  if (divUpper === 'STAFF' || roleUpper === 'STAFF') {
    return 'STAFF';
  }
  return 'SECURITY';
}

export function isSupervisorRank(user?: Pick<User, 'securityRank' | 'role'> | null): boolean {
  const rankUpper = String(user?.securityRank || '').toUpperCase();
  const roleUpper = String(user?.role || '').toUpperCase();
  return (
    rankUpper === 'CHIEF' ||
    rankUpper === 'KOMANDAN' ||
    rankUpper === 'DANRU' ||
    roleUpper === 'ADMIN_SUPER' ||
    roleUpper === 'OPS_MANAGER' ||
    roleUpper === 'SITE_SUPERVISOR'
  );
}

export function getDivisionBadgeLabel(division?: string | null, rank?: string | null, role?: string | null): string {
  const norm = normalizeDivision(division, role);
  if (norm === 'CLEANING') return 'CLEANING SERVICE';
  if (norm === 'DRIVER') return 'DRIVER LOGISTIK';
  if (norm === 'STAFF') return 'STAFF KANTOR';
  const rankUpper = String(rank || '').toUpperCase();
  if (rankUpper === 'CHIEF') return 'SATPAM • CHIEF';
  if (rankUpper === 'KOMANDAN' || rankUpper === 'DANRU') return 'SATPAM • DANRU';
  return 'SATPAM • ANGGOTA';
}

export function getTimeGreetingWib(now: Date = new Date()): string {
  const hourStr = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  }).format(now);
  const hour = Number(hourStr);
  if (hour >= 4 && hour < 11) return 'Selamat Pagi';
  if (hour >= 11 && hour < 15) return 'Selamat Siang';
  if (hour >= 15 && hour < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

export function toWibDateStr(iso?: string | null): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function formatWibDateTime(iso?: string | null): string {
  if (!iso) return '-';
  try {
    const d = new Date(iso);
    return (
      d.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Jakarta',
      }) +
      ' • ' +
      d.toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta',
      }) +
      ' WIB'
    );
  } catch {
    return String(iso);
  }
}

export async function fetchDivisionActivities(
  user: Partial<User> | null | undefined,
  options?: { limit?: number; dateFrom?: string; dateTo?: string },
): Promise<ActivityFeedItem[]> {
  const division = normalizeDivision(user?.division, user?.role);
  const siteId = user?.siteId || undefined;
  const limit = options?.limit ?? 30;
  let items: ActivityFeedItem[] = [];

  if (division === 'SECURITY') {
    const logs = await patrolApi.getLogs(siteId, limit);
    const arr = Array.isArray(logs) ? logs : [];
    items = arr.map((log: any) => {
      const ts = log.scannedAt || log.createdAt || '';
      const isAlert =
        String(log.statusResult || '').toLowerCase().includes('tindak lanjut') ||
        String(log.statusResult || '').toLowerCase().includes('abnormal');
      return {
        id: String(log.id),
        title: log.checkpointName || 'Checkpoint Patroli',
        subtitle: `${log.siteName || 'Lokasi Tugas'} • ${formatWibDateTime(ts)}`,
        actorName: log.officerName || user?.fullName || 'Petugas Satpam',
        timestamp: ts,
        wibDate: toWibDateStr(ts),
        wibTimeLabel: formatWibDateTime(ts),
        statusLabel: isAlert ? 'Perlu Tindak Lanjut' : 'Aman Terkendali',
        statusVariant: isAlert ? 'warning' : 'success',
        description: log.notes || 'Pemeriksaan titik patroli selesai dilakukan.',
        details: [
          { label: 'Lokasi', value: log.siteName || '-' },
          { label: 'Titik Pos', value: log.checkpointName || '-' },
          { label: 'Status Situasi', value: log.statusResult || 'Situasi Aman Terkendali' },
          ...(log.notes ? [{ label: 'Catatan', value: log.notes }] : []),
        ],
      };
    });
  } else if (division === 'CLEANING') {
    const checklists = await cleaningApi.getChecklists(siteId, limit);
    const arr = Array.isArray(checklists) ? checklists : [];
    items = arr.map((item: any) => {
      const ts = item.inspectedAt || item.createdAt || '';
      const completedChecks = [
        item.floorCleaned,
        item.trashEmptied,
        item.suppliesRestocked,
        item.odorNormal,
      ].filter(Boolean).length;
      const allClean = completedChecks === 4;
      return {
        id: String(item.id),
        title: item.checkpointName || 'Zona Sanitasi',
        subtitle: `${item.siteName || 'Lokasi Tugas'} • ${formatWibDateTime(ts)}`,
        actorName: item.officerName || user?.fullName || 'Petugas Kebersihan',
        timestamp: ts,
        wibDate: toWibDateStr(ts),
        wibTimeLabel: formatWibDateTime(ts),
        statusLabel: allClean ? 'Selesai Bersih' : `${completedChecks}/4 Item`,
        statusVariant: allClean ? 'success' : 'warning',
        description: item.notes || `Checklist kebersihan (${completedChecks} dari 4 item terpenuhi).`,
        details: [
          { label: 'Zona / Lokasi', value: `${item.checkpointName || '-'} (${item.siteName || '-'})` },
          { label: 'Lantai Bersih', value: item.floorCleaned ? 'Ya' : 'Tidak' },
          { label: 'Sampah Dikosongkan', value: item.trashEmptied ? 'Ya' : 'Tidak' },
          { label: 'Perlengkapan / Sabun', value: item.suppliesRestocked ? 'Terisi' : 'Belum/Kosong' },
          { label: 'Aroma Ruangan', value: item.odorNormal ? 'Segar/Normal' : 'Perlu Perhatian' },
          ...(item.notes ? [{ label: 'Catatan', value: item.notes }] : []),
        ],
      };
    });
  } else if (division === 'DRIVER') {
    const trips = await driverApi.getTrips(siteId, limit);
    const arr = Array.isArray(trips) ? trips : [];
    items = arr.map((trip: any) => {
      const ts = trip.startedAt || trip.createdAt || '';
      const isCompleted = trip.tripStatus === 'COMPLETED';
      return {
        id: String(trip.id),
        title: `${trip.vehiclePlateNumber || 'Armada'} • ${trip.destinationLocation || '-'}`,
        subtitle: `${trip.originLocation || '-'} ➔ ${trip.destinationLocation || '-'}`,
        actorName: trip.driverName || user?.fullName || 'Pengemudi',
        timestamp: ts,
        wibDate: toWibDateStr(ts),
        wibTimeLabel: formatWibDateTime(ts),
        statusLabel: isCompleted ? 'Tiba / Selesai' : 'Dalam Perjalanan',
        statusVariant: isCompleted ? 'success' : 'info',
        description:
          trip.tripNotes ||
          (isCompleted
            ? `Jarak tempuh ${trip.distanceKm ?? 0} km (${trip.vehicleType || 'Armada'}).`
            : `Sedang menempuh rute dari ${trip.originLocation || '-'} ke ${trip.destinationLocation || '-'}.`),
        details: [
          { label: 'Kendaraan', value: `${trip.vehiclePlateNumber || '-'} (${trip.vehicleType || '-'})` },
          { label: 'Rute', value: `${trip.originLocation || '-'} ➔ ${trip.destinationLocation || '-'}` },
          { label: 'Odometer Awal', value: `${trip.odometerStart ?? 0} km` },
          { label: 'Odometer Akhir', value: trip.odometerEnd != null ? `${trip.odometerEnd} km` : 'Belum selesai' },
          ...(trip.tripNotes ? [{ label: 'Catatan', value: trip.tripNotes }] : []),
        ],
      };
    });
  } else {
    const acts = await staffApi.getActivities({ siteId, limit });
    const arr = Array.isArray(acts) ? acts : [];
    items = arr.map((act: any) => {
      const ts = act.createdAt || '';
      const done = String(act.status || 'COMPLETED').toUpperCase() === 'COMPLETED';
      return {
        id: String(act.id),
        title: act.activityType || 'Aktivitas Staff',
        subtitle: `${act.siteName || 'Kantor'} • ${formatWibDateTime(ts)}`,
        actorName: act.staffName || user?.fullName || 'Staff',
        timestamp: ts,
        wibDate: toWibDateStr(ts),
        wibTimeLabel: formatWibDateTime(ts),
        statusLabel: done ? 'Selesai' : act.status || 'Diproses',
        statusVariant: done ? 'success' : 'info',
        description: act.description || '-',
        details: [
          { label: 'Lokasi', value: act.siteName || '-' },
          { label: 'Jenis Kegiatan', value: act.activityType || '-' },
          { label: 'Keterangan', value: act.description || '-' },
        ],
      };
    });
  }

  if (options?.dateFrom) {
    items = items.filter((item) => item.wibDate && item.wibDate >= options.dateFrom!);
  }
  if (options?.dateTo) {
    items = items.filter((item) => item.wibDate && item.wibDate <= options.dateTo!);
  }

  return items;
}
