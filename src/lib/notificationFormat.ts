import { NotificationItem } from '@/types';

export function cleanNotifTitle(raw: string, maxLen = 44): string {
  const normalized = String(raw || 'Pembaruan JageBabel')
    .replace(/^Program Donasi Baru:\s*/i, 'Donasi Baru: ')
    .replace(/^Warta Baru:\s*/i, 'Warta: ')
    .replace(/^Dukungan Baru Laporan\s*/i, 'Dukungan ')
    .replace(/^Disposisi Tugas Baru:\s*/i, 'Disposisi ')
    .replace(/\s+/g, ' ')
    .trim();
  if (normalized.length <= maxLen) return normalized;
  return `${normalized.slice(0, maxLen - 1).trimEnd()}…`;
}

export function cleanNotifMessage(raw: string, maxLen = 88): string {
  const normalized = String(raw || '')
    .replace(/["“”]/g, '')
    .replace(/\s*•\s*/g, ' · ')
    .replace(/\s+/g, ' ')
    .trim();
  if (normalized.length <= maxLen) return normalized;
  return `${normalized.slice(0, maxLen - 1).trimEnd()}…`;
}

export function formatNotifRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return 'Baru saja';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Baru saja';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} mnt`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} jam`;
  const days = Math.floor(diffSec / 86400);
  if (days === 1) return 'Kemarin';
  if (days < 30) return `${days} hr`;
  return new Date(ts).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

export function resolveNotifHref(item: NotificationItem): string {
  const text = `${item.title || ''} ${item.message || ''}`.toLowerCase();
  if (
    text.includes('eskalasi') ||
    text.includes('chat warga') ||
    text.includes('balasan admin') ||
    text.includes('bantuan ai')
  ) {
    return '/bantuan-ai';
  }
  if (text.includes('aspirasi')) {
    return '/aspirasi';
  }
  if (item.type === 'satellite_alert') return '/peta';
  if (item.report_id) return `/laporan/${item.report_id}`;
  if (item.campaign_id) return `/donasi/${item.campaign_id}`;
  if (item.type === 'new_donation' || item.type === 'donasi') return '/donasi';
  if (item.news_id) return `/berita/${item.news_id}`;
  if (item.type === 'news') return '/berita';
  return '/laporan';
}

export function getNotifBadgeLabel(type: NotificationItem['type']): string {
  switch (type) {
    case 'report_disposition':
      return 'Disposisi';
    case 'new_report':
      return 'Laporan';
    case 'report_support':
      return 'Dukungan';
    case 'new_donation':
    case 'donasi':
      return 'Donasi';
    case 'satellite_alert':
      return 'Satelit';
    case 'news':
      return 'Warta';
    default:
      return 'Info';
  }
}
