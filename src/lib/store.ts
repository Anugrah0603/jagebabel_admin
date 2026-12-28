'use client';

import { useState, useEffect } from 'react';
import { Report, DonationCampaign, NewsArticle, Profile, NotificationItem, CategoryKey } from '@/types';
import { normalizeRegion, getSafeImageUrl, REPORT_STAGES, normalizeStageNumber } from './constants';
import { getCurrentAdminSession, canManageCampaign, canManageArticle, isPaidDonationStatus } from './donationUtils';
import { createClient } from './supabase/client';

type LiveNotifListener = (item: NotificationItem) => void;

function extractLikesCount(stageTimeline: any): number {
  if (!Array.isArray(stageTimeline)) return 0;
  for (const item of stageTimeline) {
    if (item && typeof item === 'object' && item.type === 'liked_users' && Array.isArray(item.user_ids)) {
      return item.user_ids.length;
    }
    if (item && typeof item === 'object' && item.type === 'like_count' && typeof item.count === 'number') {
      return item.count;
    }
  }
  return 0;
}

function formatRupiah(amount: number): string {
  return 'Rp ' + new Intl.NumberFormat('id-ID').format(amount || 0);
}

class AppStore {
  private reports: Report[] = [];
  private activeReportsSourceRef: Report[] | null = null;
  private activeReportsCache: Report[] = [];
  private campaigns: DonationCampaign[] = [];
  private news: NewsArticle[] = [];
  private profiles: Profile[] = [];
  private notifications: NotificationItem[] = [];
  private listeners: Set<() => void> = new Set();
  private liveNotifListeners: Set<LiveNotifListener> = new Set();
  private supabase = createClient();

  private loadedReports = false;
  private loadingReports = false;
  private loadedCampaigns = false;
  private loadingCampaigns = false;
  private loadedNews = false;
  private loadingNews = false;
  private loadedProfiles = false;
  private loadingProfiles = false;
  private loadedNotifications = false;
  private loadingNotifications = false;
  private loadedDonationAggregates = false;
  private donationAggregates = new Map<string, { collected_amount: number; donor_count: number }>();
  private realtimeInitialized = false;
  private realtimeStatus: 'connecting' | 'connected' | 'disconnected' = 'connecting';
  private recentNotifKeys: Map<string, number> = new Map();

  constructor() {
    if (typeof window !== 'undefined') {
      this.clearLegacyStorage();
    }
  }

  private clearLegacyStorage() {
    try {
      ['jgb_reports', 'jgb_campaigns', 'jgb_news', 'jgb_profiles', 'jgb_notifications'].forEach(key => {
        localStorage.removeItem(key);
      });
    } catch {
      // Ignore storage access errors
    }
  }

  private saveToStorage() {
    this.notify();
  }

  public getRealtimeStatus() {
    return this.realtimeStatus;
  }

  private mapRawReport(raw: any): Report {
    return {
      ...raw,
      region: normalizeRegion(raw.region),
      category: (raw.category === 'lahan' ? 'hutan' : raw.category) as CategoryKey,
      photo_url: getSafeImageUrl(raw.photo_url, '/assets/placeholder.svg'),
      after_photo_url: raw.after_photo_url ? getSafeImageUrl(raw.after_photo_url) : null,
      after_photo_url_2: raw.after_photo_url_2 ? getSafeImageUrl(raw.after_photo_url_2) : null,
      current_stage: normalizeStageNumber(raw.current_stage, raw.status)
    } as Report;
  }

  private mapRawCampaign(c: any): DonationCampaign {
    const agg = this.loadedDonationAggregates
      ? this.donationAggregates.get(String(c.id))
      : undefined;
    return {
      ...c,
      collected_amount: this.loadedDonationAggregates
        ? (agg?.collected_amount ?? 0)
        : Number(c.collected_amount || 0),
      donor_count: this.loadedDonationAggregates
        ? (agg?.donor_count ?? 0)
        : Number(c.donor_count || 0),
      region: normalizeRegion(c.region),
      cover_url: getSafeImageUrl(c.cover_url, '/assets/placeholder.svg'),
      transparency_logs: Array.isArray(c.transparency_logs) ? c.transparency_logs : []
    } as DonationCampaign;
  }

  private mapRawNews(n: any): NewsArticle {
    return {
      ...n,
      cover_url: getSafeImageUrl(n.cover_url, '/assets/placeholder.svg'),
      slug: n.slug || (n.title ? n.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') : n.id),
      published_at: n.published_at || n.created_at
    } as NewsArticle;
  }

  private async fetchReports() {
    if (this.loadingReports) return;
    this.loadingReports = true;
    try {
      const { data: supaReports, error: repError } = await this.supabase
        .from('reports')
        .select('*')
        .order('created_at', { ascending: false })
        .range(0, 149);

      if (!repError && Array.isArray(supaReports)) {
        this.reports = supaReports.map(r => this.mapRawReport(r));
        this.notify();
      }
      this.loadedReports = true;
    } catch (e) {
      console.warn('[AppStore] Reports fetch fallback:', e);
    } finally {
      this.loadingReports = false;
    }
  }

  private async fetchDonationAggregates(): Promise<boolean> {
    try {
      const nextAgg = new Map<string, { collected_amount: number; donor_count: number }>();
      const pageSize = 1000;
      let offset = 0;

      while (true) {
        const { data, error } = await this.supabase
          .from('donations')
          .select('campaign_id, amount, payment_status')
          .range(offset, offset + pageSize - 1);

        if (error || !Array.isArray(data)) {
          return false;
        }

        for (const row of data) {
          if (!isPaidDonationStatus(row.payment_status)) continue;
          const campaignId = String(row.campaign_id || '');
          if (!campaignId) continue;
          const prev = nextAgg.get(campaignId) || { collected_amount: 0, donor_count: 0 };
          prev.collected_amount += Number(row.amount || 0);
          prev.donor_count += 1;
          nextAgg.set(campaignId, prev);
        }

        if (data.length < pageSize) break;
        offset += pageSize;
      }

      this.donationAggregates = nextAgg;
      this.loadedDonationAggregates = true;
      return true;
    } catch (e) {
      console.warn('[AppStore] Donation aggregates fetch fallback:', e);
      return false;
    }
  }

  private async refreshCampaignAggregates() {
    const ok = await this.fetchDonationAggregates();
    if (ok && this.campaigns.length > 0) {
      this.campaigns = this.campaigns.map(c => this.mapRawCampaign(c));
      this.notify();
    }
  }

  private async fetchCampaigns() {
    if (this.loadingCampaigns) return;
    this.loadingCampaigns = true;
    try {
      const [{ data: supaCamps, error: campError }] = await Promise.all([
        this.supabase
          .from('donation_campaigns')
          .select('*')
          .order('created_at', { ascending: false })
          .range(0, 49),
        this.fetchDonationAggregates(),
      ]);

      if (!campError && Array.isArray(supaCamps)) {
        this.campaigns = supaCamps.map(c => this.mapRawCampaign(c));
        this.notify();
      }
      this.loadedCampaigns = true;
    } catch (e) {
      console.warn('[AppStore] Campaigns fetch fallback:', e);
    } finally {
      this.loadingCampaigns = false;
    }
  }

  private async fetchNews() {
    if (this.loadingNews) return;
    this.loadingNews = true;
    try {
      const { data: supaNews, error: newsError } = await this.supabase
        .from('news_articles')
        .select('*')
        .order('created_at', { ascending: false })
        .range(0, 49);

      if (!newsError && Array.isArray(supaNews)) {
        this.news = supaNews.map(n => this.mapRawNews(n));
        this.notify();
      }
      this.loadedNews = true;
    } catch (e) {
      console.warn('[AppStore] News fetch fallback:', e);
    } finally {
      this.loadingNews = false;
    }
  }

  private async fetchProfiles() {
    if (this.loadingProfiles) return;
    this.loadingProfiles = true;
    try {
      const { data: supaProfiles, error: profError } = await this.supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false })
        .range(0, 149);

      if (!profError && Array.isArray(supaProfiles)) {
        this.profiles = supaProfiles.map(p => ({
          ...p,
          domicile: normalizeRegion(p.domicile)
        })) as Profile[];
        this.notify();
      }
      this.loadedProfiles = true;
    } catch (e) {
      console.warn('[AppStore] Profiles fetch fallback:', e);
    } finally {
      this.loadingProfiles = false;
    }
  }

  private getReadNotifStorageKey(): string {
    const admin = getCurrentAdminSession();
    return `jgb_admin_read_notifs_${admin.id || 'default'}`;
  }

  private getLocalReadNotifIds(): Set<string> {
    if (typeof window === 'undefined') return new Set();
    try {
      const raw = localStorage.getItem(this.getReadNotifStorageKey());
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return new Set(parsed.map((x) => String(x)));
      }
    } catch {}
    return new Set();
  }

  private saveLocalReadNotifIds(ids: string[]) {
    if (typeof window === 'undefined' || ids.length === 0) return;
    try {
      const current = this.getLocalReadNotifIds();
      ids.forEach((id) => current.add(String(id)));
      const trimmed = Array.from(current).slice(-300);
      localStorage.setItem(this.getReadNotifStorageKey(), JSON.stringify(trimmed));
    } catch {}
  }

  private shouldAdminReceiveNotification(row: any, currentAdmin: ReturnType<typeof getCurrentAdminSession>): boolean {
    if (!currentAdmin || !currentAdmin.id) return false;
    const isAdminTarget =
      row.target_role === 'admin' ||
      row.type === 'new_report' ||
      row.type === 'new_donation' ||
      row.type === 'report_support' ||
      row.type === 'report_disposition' ||
      row.type === 'satellite_alert';
    if (!isAdminTarget) return false;

    // DLH Provinsi melihat semua notifikasi admin se-Provinsi
    if (currentAdmin.adminLevel === 'provinsi') return true;

    // Notifikasi bertarget user_id spesifik: hanya diterima pemilik akun target
    if (row.user_id) {
      return String(row.user_id) === String(currentAdmin.id);
    }

    // Notifikasi wilayah (tanpa user_id): cocokkan wilayah metadata dengan domisili DLH Kab/Kota
    const metaRegion = row.metadata?.region ? normalizeRegion(String(row.metadata.region)) : '';
    const adminRegion = currentAdmin.domicile ? normalizeRegion(currentAdmin.domicile) : '';
    if (metaRegion && adminRegion) {
      return metaRegion === adminRegion;
    }
    return true;
  }

  private dispatchEdgePush(record: Record<string, unknown>) {
    try {
      void this.supabase.functions.invoke('send-push-notification', {
        body: { record },
      });
    } catch {
      // Ignore if Edge Function not deployed yet
    }
  }

  public pushForegroundNotification(item: NotificationItem) {
    const currentAdmin = getCurrentAdminSession();
    if (!this.shouldAdminReceiveNotification(item, currentAdmin)) return;
    if (this.notifications.some((n) => n.id === item.id)) return;

    const dedupeKey =
      item.type === 'new_report' && item.report_id
        ? `new_report:${item.report_id}`
        : item.type === 'new_donation' && item.campaign_id
        ? `new_donation:${item.campaign_id}:${Number(item.metadata?.amount || 0)}`
        : `notif:${item.type}:${item.title}:${item.message}`;

    if (this.isDuplicateNotif(dedupeKey)) return;

    this.notifications = [item, ...this.notifications].slice(0, 50);
    this.emitLiveNotification(item);
    this.saveToStorage();
  }

  private async fetchNotifications() {
    if (this.loadingNotifications) return;
    this.loadingNotifications = true;
    try {
      const currentAdmin = getCurrentAdminSession();
      const localReadIds = this.getLocalReadNotifIds();
      const { data, error } = await this.supabase
        .from('notifications')
        .select('*')
        .or('target_role.eq.admin,type.in.(new_report,new_donation,report_support,report_disposition,satellite_alert)')
        .order('created_at', { ascending: false })
        .limit(80);

      if (!error && Array.isArray(data)) {
        const mapped: NotificationItem[] = data
          .filter((row: any) => this.shouldAdminReceiveNotification(row, currentAdmin))
          .map((row: any) => {
            const idStr = String(row.id);
            return {
              id: idStr,
              title: row.title || 'Pemberitahuan',
              message: row.message || '',
              type: (row.type || 'new_report') as NotificationItem['type'],
              target_role: row.target_role || 'admin',
              user_id: row.user_id || null,
              report_id: row.report_id || null,
              campaign_id: row.campaign_id || null,
              news_id: row.news_id || null,
              metadata: row.metadata || null,
              is_read: Boolean(row.is_read) || localReadIds.has(idStr),
              created_at: row.created_at || new Date().toISOString()
            };
          });
        const existingLocal = this.notifications.filter(
          n => n.id.startsWith('notif-') && !mapped.some(m => m.title === n.title && m.message === n.message)
        );
        this.notifications = [...mapped, ...existingLocal].slice(0, 50);
        this.notify();
      }
      this.loadedNotifications = true;
    } catch (e) {
      console.warn('[AppStore] Notifications fetch fallback:', e);
    } finally {
      this.loadingNotifications = false;
    }
  }

  private ensureRealtimeStarted() {
    if (typeof window === 'undefined') return;
    if (!this.realtimeInitialized) {
      this.realtimeInitialized = true;
      this.setupRealtimeSubscriptions();
    }
  }

  private ensureReportsLoaded() {
    if (typeof window === 'undefined') return;
    if (!this.loadedReports && !this.loadingReports) {
      void this.fetchReports();
    }
    this.ensureRealtimeStarted();
  }

  private ensureCampaignsLoaded() {
    if (typeof window === 'undefined') return;
    if (!this.loadedCampaigns && !this.loadingCampaigns) {
      void this.fetchCampaigns();
    }
    this.ensureRealtimeStarted();
  }

  private ensureNewsLoaded() {
    if (typeof window === 'undefined') return;
    if (!this.loadedNews && !this.loadingNews) {
      void this.fetchNews();
    }
    this.ensureRealtimeStarted();
  }

  private ensureProfilesLoaded() {
    if (typeof window === 'undefined') return;
    if (!this.loadedProfiles && !this.loadingProfiles) {
      void this.fetchProfiles();
    }
    this.ensureRealtimeStarted();
  }

  private ensureNotificationsLoaded() {
    if (typeof window === 'undefined') return;
    if (!this.loadedNotifications && !this.loadingNotifications) {
      void this.fetchNotifications();
    }
    this.ensureRealtimeStarted();
  }

  public async syncWithSupabase() {
    await Promise.all([
      this.fetchReports(),
      this.fetchCampaigns(),
      this.fetchNews(),
      this.fetchProfiles(),
      this.fetchNotifications()
    ]);
  }

  private isDuplicateNotif(dedupeKey: string): boolean {
    const now = Date.now();
    const prev = this.recentNotifKeys.get(dedupeKey);
    if (prev && now - prev < 12000) {
      return true;
    }
    this.recentNotifKeys.set(dedupeKey, now);
    // Clean old entries
    if (this.recentNotifKeys.size > 60) {
      this.recentNotifKeys.forEach((ts, k) => {
        if (now - ts > 30000) this.recentNotifKeys.delete(k);
      });
    }
    return false;
  }

  private emitLiveNotification(item: NotificationItem) {
    this.liveNotifListeners.forEach(fn => {
      try {
        fn(item);
      } catch {
        // Ignore UI listener error
      }
    });

    // Native Browser Notification saat tab admin di background / minimized
    if (typeof window !== 'undefined' && 'Notification' in window && document.hidden) {
      if (Notification.permission === 'granted') {
        try {
          const n = new Notification(item.title, {
            body: item.message,
            icon: '/icon.png',
            tag: item.id,
          });
          n.onclick = () => {
            window.focus();
            n.close();
          };
        } catch {
          // Ignore browser notification error
        }
      }
    }
  }

  private setupRealtimeSubscriptions() {
    try {
      this.supabase
        .channel('admin-db-changes-v2')
        // 1. REPORTS: laporan baru, update status, & tambahan dukungan warga
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'reports' },
          (payload) => {
            if (payload.eventType === 'INSERT') {
              const newReport = this.mapRawReport(payload.new);
              if (!this.reports.some(r => r.id === newReport.id)) {
                this.reports = [newReport, ...this.reports];
                const currentAdmin = getCurrentAdminSession();
                const inScope = this.shouldAdminReceiveNotification(
                  { target_role: 'admin', type: 'new_report', metadata: { region: newReport.region } },
                  currentAdmin
                );
                const dedupeKey = `new_report:${newReport.id}`;
                if (inScope && !this.isDuplicateNotif(dedupeKey)) {
                  this.addNotification({
                    title: `Laporan Baru #${newReport.report_code}`,
                    message: `${newReport.title.slice(0, 52)} · ${newReport.region}`,
                    type: 'new_report',
                    report_id: newReport.id,
                    metadata: { region: newReport.region, report_code: newReport.report_code },
                    is_read: false
                  }, true);
                }
                this.saveToStorage();
              }
            } else if (payload.eventType === 'UPDATE') {
              const updated = this.mapRawReport(payload.new);
              const prev = this.reports.find(r => r.id === updated.id);
              const prevLikes = prev ? extractLikesCount(prev.stage_timeline) : 0;
              const nextLikes = extractLikesCount(updated.stage_timeline);

              this.reports = this.reports.some(r => r.id === updated.id)
                ? this.reports.map(r => r.id === updated.id ? updated : r)
                : [updated, ...this.reports];

              if (nextLikes > prevLikes) {
                const currentAdmin = getCurrentAdminSession();
                const inScope = this.shouldAdminReceiveNotification(
                  { target_role: 'admin', type: 'report_support', metadata: { region: updated.region } },
                  currentAdmin
                );
                const dedupeKey = `support:${updated.id}:${nextLikes}`;
                if (inScope && !this.isDuplicateNotif(dedupeKey)) {
                  this.addNotification({
                    title: `Dukungan #${updated.report_code}`,
                    message: `${nextLikes} dukungan warga · ${updated.title.slice(0, 48)}`,
                    type: 'report_support',
                    report_id: updated.id,
                    metadata: { likes_count: nextLikes, region: updated.region },
                    is_read: false
                  }, true);
                }
              }
              this.saveToStorage();
            } else if (payload.eventType === 'DELETE') {
              const deletedId = (payload.old as { id: string })?.id;
              if (deletedId) {
                this.reports = this.reports.filter(r => r.id !== deletedId);
                this.saveToStorage();
              }
            }
          }
        )
        // 2. DONATIONS: transaksi donasi baru / update status / hapus dari user mobile
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'donations' },
          (payload) => {
            const raw = (payload.new || {}) as any;
            const prev = (payload.old || {}) as any;
            const isNowPaid =
              payload.eventType !== 'DELETE' && isPaidDonationStatus(raw.payment_status);
            const becamePaid =
              payload.eventType === 'INSERT'
                ? isNowPaid
                : payload.eventType === 'UPDATE' &&
                  isNowPaid &&
                  !isPaidDonationStatus(prev.payment_status);

            if (becamePaid) {
              const amount = Number(raw.amount || 0);
              const campaignId = String(raw.campaign_id || '');
              const donorName = raw.donor_name || 'Warga Babel';
              const matchedCamp = this.campaigns.find(c => c.id === campaignId);
              const currentAdmin = getCurrentAdminSession();
              const inScope = this.shouldAdminReceiveNotification(
                { target_role: 'admin', type: 'new_donation', metadata: { region: matchedCamp?.region || '' } },
                currentAdmin
              );
              const dedupeKey = `new_donation:${campaignId}:${amount}`;

              if (inScope && !this.isDuplicateNotif(dedupeKey)) {
                this.addNotification({
                  title: `Donasi ${formatRupiah(amount)}`,
                  message: `${donorName} · ${(matchedCamp?.title || campaignId).slice(0, 48)}`,
                  type: 'new_donation',
                  campaign_id: campaignId,
                  metadata: { amount, campaign_id: campaignId, region: matchedCamp?.region || '' },
                  is_read: false
                }, true);
              }
            }
            // Refresh agregat real dari tabel donations agar daftar & detail 100% sinkron
            void this.refreshCampaignAggregates();
          }
        )
        // 3. DONATION CAMPAIGNS: update nominal terkumpul / kampanye baru
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'donation_campaigns' },
          (payload) => {
            if (payload.eventType === 'INSERT') {
              const camp = this.mapRawCampaign(payload.new);
              if (!this.campaigns.some(c => c.id === camp.id)) {
                this.campaigns = [camp, ...this.campaigns];
                this.saveToStorage();
              }
            } else if (payload.eventType === 'UPDATE') {
              const camp = this.mapRawCampaign(payload.new);
              this.campaigns = this.campaigns.some(c => c.id === camp.id)
                ? this.campaigns.map(c => c.id === camp.id ? camp : c)
                : [camp, ...this.campaigns];
              this.saveToStorage();
            } else if (payload.eventType === 'DELETE') {
              const deletedId = (payload.old as { id: string })?.id;
              if (deletedId) {
                this.campaigns = this.campaigns.filter(c => c.id !== deletedId);
                this.saveToStorage();
              }
            }
          }
        )
        // 4. NEWS ARTICLES: sinkronisasi antar tab admin
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'news_articles' },
          (payload) => {
            if (payload.eventType === 'INSERT') {
              const art = this.mapRawNews(payload.new);
              if (!this.news.some(n => n.id === art.id)) {
                this.news = [art, ...this.news];
                this.saveToStorage();
              }
            } else if (payload.eventType === 'UPDATE') {
              const art = this.mapRawNews(payload.new);
              this.news = this.news.map(n => n.id === art.id ? art : n);
              this.saveToStorage();
            } else if (payload.eventType === 'DELETE') {
              const deletedId = (payload.old as { id: string })?.id;
              if (deletedId) {
                this.news = this.news.filter(n => n.id !== deletedId);
                this.saveToStorage();
              }
            }
          }
        )
        // 5. NOTIFICATIONS: notifikasi persisten dari trigger DB / mobile
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'notifications' },
          (payload) => {
            const row = payload.new as any;
            const currentAdmin = getCurrentAdminSession();
            if (!this.shouldAdminReceiveNotification(row, currentAdmin)) return;

            const id = String(row.id);
            if (this.notifications.some(n => n.id === id)) return;

            const item: NotificationItem = {
              id,
              title: row.title || 'Pemberitahuan Baru',
              message: row.message || '',
              type: (row.type || 'new_report') as NotificationItem['type'],
              target_role: 'admin',
              user_id: row.user_id || null,
              report_id: row.report_id || null,
              campaign_id: row.campaign_id || null,
              news_id: row.news_id || null,
              metadata: row.metadata || null,
              is_read: Boolean(row.is_read),
              created_at: row.created_at || new Date().toISOString()
            };

            const dedupeKey =
              item.type === 'new_report' && item.report_id
                ? `new_report:${item.report_id}`
                : item.type === 'report_support' && item.report_id
                ? `support:${item.report_id}:${item.metadata?.likes_count ?? ''}`
                : item.type === 'new_donation' && (item.campaign_id || item.metadata?.campaign_id)
                ? `new_donation:${item.campaign_id || item.metadata?.campaign_id}:${Number(item.metadata?.amount || 0)}`
                : `notif:${item.type}:${item.title}:${item.message}`;

            // Ganti notifikasi lokal sementara (notif-*) dengan record permanen dari DB agar tidak dobel di daftar
            const hadLocalMatch = this.notifications.some(
              (n) =>
                n.id.startsWith('notif-') &&
                n.type === item.type &&
                ((item.report_id && n.report_id === item.report_id) ||
                  (item.campaign_id && n.campaign_id === item.campaign_id) ||
                  n.title === item.title)
            );

            this.notifications = [
              item,
              ...this.notifications.filter(
                (n) =>
                  !(
                    n.id.startsWith('notif-') &&
                    n.type === item.type &&
                    ((item.report_id && n.report_id === item.report_id) ||
                      (item.campaign_id && n.campaign_id === item.campaign_id) ||
                      n.title === item.title)
                  )
              ),
            ].slice(0, 50);

            if (!hadLocalMatch && !this.isDuplicateNotif(dedupeKey)) {
              this.emitLiveNotification(item);
            }
            this.saveToStorage();
          }
        )
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            this.realtimeStatus = 'connected';
          } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
            this.realtimeStatus = 'disconnected';
          } else {
            this.realtimeStatus = 'connecting';
          }
          this.notify();
        });
    } catch (e) {
      console.warn('[AppStore] Realtime subscription error:', e);
    }
  }

  public subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public subscribeLiveNotifications(listener: LiveNotifListener) {
    this.liveNotifListeners.add(listener);
    return () => {
      this.liveNotifListeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach(fn => fn());
  }

  // ===== REPORTS =====
  public getReports(includeArchived = false) {
    this.ensureReportsLoaded();
    if (includeArchived) return this.reports;
    if (this.activeReportsSourceRef !== this.reports) {
      this.activeReportsSourceRef = this.reports;
      this.activeReportsCache = this.reports.filter(r => !r.is_archived);
    }
    return this.activeReportsCache;
  }

  public getReportById(id: string) {
    this.ensureReportsLoaded();
    return this.reports.find(r => r.id === id || r.report_code === id);
  }

  public async updateReport(id: string, updates: Partial<Report>) {
    const updatedDate = new Date().toISOString();
    const currentAdmin = getCurrentAdminSession();
    const prevReport = this.reports.find(r => r.id === id || r.report_code === id);
    let updatedReport: Report | undefined;

    this.reports = this.reports.map(r => {
      if (r.id === id || r.report_code === id) {
        updatedReport = { ...r, ...updates, updated_at: updatedDate };
        return updatedReport;
      }
      return r;
    });

    if (updates.status || updates.current_stage) {
      this.addNotification({
        title: 'Status Laporan Diperbarui',
        message: `Tiket ${updatedReport?.report_code || id} telah diperbarui statusnya oleh ${currentAdmin.name}.`,
        type: 'report_update',
        report_id: updatedReport?.id || id,
        is_read: true
      }, false);
    }

    this.saveToStorage();

    // Persist to Supabase
    try {
      const { error: updErr } = await this.supabase
        .from('reports')
        .update({ ...updates, updated_at: updatedDate })
        .or(`id.eq.${id},report_code.eq.${id}`);

      if (updErr) {
        console.error('[AppStore] Gagal update reports di Supabase:', updErr);
      }

      // Kirim notifikasi DISPOSISI TUGAS ke admin DLH Kab/Kota (hanya oleh DLH Provinsi)
      const nextAssignedAdminId = updates.assigned_admin_id;
      const dispositionChanged =
        currentAdmin.adminLevel === 'provinsi' &&
        Boolean(nextAssignedAdminId) &&
        (nextAssignedAdminId !== prevReport?.assigned_admin_id ||
          (updates.disposition_note && updates.disposition_note !== prevReport?.disposition_note));

      if (updatedReport && dispositionChanged && nextAssignedAdminId) {
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        if (uuidRegex.test(nextAssignedAdminId)) {
          const dispMsg = updates.disposition_note?.trim()
            ? updates.disposition_note.trim().slice(0, 96)
            : `${updatedReport.title.slice(0, 52)} · ${updatedReport.region}`;

          const dispPayload = {
            user_id: nextAssignedAdminId,
            target_role: 'admin',
            report_id: updatedReport.id,
            type: 'report_disposition',
            title: `Disposisi #${updatedReport.report_code}`,
            message: dispMsg,
            metadata: {
              assigned_by: currentAdmin.name,
              assigned_to: updatedReport.assigned_to,
              report_code: updatedReport.report_code,
              region: updatedReport.region,
            },
            is_read: false
          };

          const { data: insertedDisp, error: dispErr } = await this.supabase
            .from('notifications')
            .insert(dispPayload)
            .select()
            .maybeSingle();
          if (dispErr) {
            console.error('[AppStore] Gagal kirim notifikasi disposisi:', dispErr);
          } else {
            this.dispatchEdgePush(insertedDisp || dispPayload);
          }
        }
      }

      // Notify citizen if user_id is linked
      const citizenUserId = updatedReport?.user_id || prevReport?.user_id;
      if (updatedReport && citizenUserId) {
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        if (uuidRegex.test(citizenUserId)) {
          const stageNum = normalizeStageNumber(updates.current_stage || updatedReport.current_stage, updates.status || updatedReport.status);
          const stageConfig = REPORT_STAGES.find(s => s.number === stageNum);
          const stageName = stageConfig?.title || `Tahap ${stageNum}`;
          const currentStatus = updates.status || updatedReport.status;
          const statusLabel = currentStatus === 'sudah_ditangani'
            ? 'Selesai Dipulihkan'
            : currentStatus === 'sedang_ditangani'
            ? 'Sedang Ditangani'
            : 'Diverifikasi';

          const notifType = currentStatus === 'sudah_ditangani' ? 'selesai' : 'proses';
          const notifTitle = `#${updatedReport.report_code} · ${statusLabel}`;
          const notifMessage = `Tahap ${stageNum}/4 (${stageName}) · ${updatedReport.title.slice(0, 50)}`;

          const citizenPayload = {
            user_id: citizenUserId,
            target_role: 'citizen',
            report_id: updatedReport.id,
            type: notifType,
            title: notifTitle,
            message: notifMessage,
            is_read: false
          };

          const { data: insertedCit, error: notifErr } = await this.supabase
            .from('notifications')
            .insert(citizenPayload)
            .select()
            .maybeSingle();
          if (notifErr) {
            console.error('[AppStore] Gagal insert notifications ke Supabase:', notifErr);
          } else {
            this.dispatchEdgePush(insertedCit || citizenPayload);
          }
        }
      }
    } catch (err) {
      console.error('[AppStore] Gagal simpan pembaruan laporan ke Supabase:', err);
    }
  }

  public async archiveReport(id: string) {
    const updatedDate = new Date().toISOString();
    this.reports = this.reports.map(r => {
      if (r.id === id || r.report_code === id) {
        return { ...r, is_archived: true, updated_at: updatedDate };
      }
      return r;
    });
    this.saveToStorage();

    try {
      await this.supabase
        .from('reports')
        .update({ is_archived: true, updated_at: updatedDate })
        .or(`id.eq.${id},report_code.eq.${id}`);
    } catch (err) {
      console.error('[AppStore] Gagal arsip laporan ke Supabase:', err);
    }
  }

  // ===== CAMPAIGNS =====
  public getCampaigns() {
    this.ensureCampaignsLoaded();
    return this.campaigns;
  }

  public getCampaignById(id: string) {
    this.ensureCampaignsLoaded();
    return this.campaigns.find(c => c.id === id);
  }

  public async addCampaign(campaign: Omit<DonationCampaign, 'id' | 'created_at' | 'collected_amount' | 'donor_count' | 'transparency_logs'>) {
    const admin = getCurrentAdminSession();
    const newId = 'cmp-' + String(Date.now()).slice(-6);
    const now = new Date();
    const daysLeft = Math.max(1, Number(campaign.days_left || 30));
    const endDateIso = campaign.end_date || new Date(now.getTime() + daysLeft * 24 * 60 * 60 * 1000).toISOString();
    const organizerName = (campaign.organizer && campaign.organizer.trim()) ? campaign.organizer.trim() : admin.name;
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const validAdminId = admin.id && uuidRegex.test(admin.id) ? admin.id : null;

    const newCamp: DonationCampaign = {
      ...campaign,
      id: newId,
      collected_amount: 0,
      donor_count: 0,
      days_left: daysLeft,
      end_date: endDateIso,
      organizer: organizerName,
      latitude: campaign.latitude ?? -2.1528,
      longitude: campaign.longitude ?? 106.1685,
      created_by: validAdminId,
      transparency_logs: [],
      created_at: now.toISOString()
    };
    this.campaigns = [newCamp, ...this.campaigns];

    if (campaign.report_id) {
      void this.updateReport(campaign.report_id, {
        admin_notes: `[Donasi Dibuka] Terhubung ke kampanye restorasi: "${campaign.title}" (Penyelenggara: ${organizerName})`
      });
    }

    this.saveToStorage();

    try {
      const { error } = await this.supabase.from('donation_campaigns').insert({
        id: newCamp.id,
        title: newCamp.title,
        description: newCamp.description,
        target_amount: newCamp.target_amount,
        collected_amount: 0,
        donor_count: 0,
        days_left: daysLeft,
        end_date: endDateIso,
        status: newCamp.status,
        category: newCamp.category || 'Restorasi',
        region: newCamp.region,
        location: newCamp.location,
        organizer: organizerName,
        latitude: newCamp.latitude,
        longitude: newCamp.longitude,
        cover_url: newCamp.cover_url,
        report_id: newCamp.report_id || null,
        created_by: validAdminId,
      });
      if (error) {
        console.error('[AppStore] Supabase insert campaign error:', error);
      }
    } catch (e) {
      console.error('[AppStore] Supabase insert campaign error:', e);
    }

    return newCamp;
  }

  public async updateCampaign(id: string, updates: Partial<DonationCampaign>) {
    const target = this.campaigns.find(c => c.id === id);
    if (target && !canManageCampaign(target)) {
      console.warn('[RBAC] Akses ditolak: DLH Kab/Kota hanya dapat mengubah program donasi milik akunnya sendiri.');
      return;
    }
    this.campaigns = this.campaigns.map(c => c.id === id ? { ...c, ...updates } : c);
    this.saveToStorage();

    try {
      const { transparency_logs, ...supaUpdates } = updates as any;
      if (Object.keys(supaUpdates).length > 0) {
        await this.supabase.from('donation_campaigns').update(supaUpdates).eq('id', id);
      }
    } catch (e) {
      console.error('[AppStore] Supabase update campaign error:', e);
    }
  }

  public async deleteCampaign(id: string) {
    const target = this.campaigns.find(c => c.id === id);
    if (target && !canManageCampaign(target)) {
      console.warn('[RBAC] Akses ditolak: DLH Kab/Kota tidak dapat menghapus program donasi milik akun lain.');
      return;
    }
    this.campaigns = this.campaigns.filter(c => c.id !== id);
    this.saveToStorage();

    try {
      await this.supabase.from('donation_campaigns').delete().eq('id', id);
    } catch (e) {
      console.error('[AppStore] Supabase delete campaign error:', e);
    }
  }

  public async addTransparencyLog(campaignId: string, log: { date: string; description: string; amount: number; proof_url: string }) {
    let updatedLogs: any[] = [];
    this.campaigns = this.campaigns.map(c => {
      if (c.id === campaignId) {
        const newLog = {
          id: 'tlog-' + Date.now(),
          ...log,
          created_at: new Date().toISOString()
        };
        updatedLogs = [newLog, ...(c.transparency_logs || [])];
        return {
          ...c,
          transparency_logs: updatedLogs
        };
      }
      return c;
    });
    this.saveToStorage();

    try {
      const { error } = await this.supabase
        .from('donation_campaigns')
        .update({ transparency_logs: updatedLogs })
        .eq('id', campaignId);
      if (error) console.error('[AppStore] Supabase save transparency log error:', error);
    } catch (e) {
      console.error('[AppStore] Supabase save transparency log error:', e);
    }
  }

  public async updateTransparencyLog(
    campaignId: string,
    logId: string,
    updates: { date: string; description: string; amount: number; proof_url?: string }
  ) {
    let updatedLogs: any[] = [];
    this.campaigns = this.campaigns.map(c => {
      if (c.id === campaignId) {
        updatedLogs = (c.transparency_logs || []).map((item: any) =>
          item.id === logId
            ? {
                ...item,
                date: updates.date,
                description: updates.description,
                amount: updates.amount,
                ...(updates.proof_url ? { proof_url: updates.proof_url } : {}),
                updated_at: new Date().toISOString(),
              }
            : item
        );
        return { ...c, transparency_logs: updatedLogs };
      }
      return c;
    });
    this.saveToStorage();

    try {
      const { error } = await this.supabase
        .from('donation_campaigns')
        .update({ transparency_logs: updatedLogs })
        .eq('id', campaignId);
      if (error) console.error('[AppStore] Supabase update transparency log error:', error);
    } catch (e) {
      console.error('[AppStore] Supabase update transparency log error:', e);
    }
  }

  public async deleteTransparencyLog(campaignId: string, logId: string) {
    let updatedLogs: any[] = [];
    this.campaigns = this.campaigns.map(c => {
      if (c.id === campaignId) {
        updatedLogs = (c.transparency_logs || []).filter((item: any) => item.id !== logId);
        return { ...c, transparency_logs: updatedLogs };
      }
      return c;
    });
    this.saveToStorage();

    try {
      const { error } = await this.supabase
        .from('donation_campaigns')
        .update({ transparency_logs: updatedLogs })
        .eq('id', campaignId);
      if (error) console.error('[AppStore] Supabase delete transparency log error:', error);
    } catch (e) {
      console.error('[AppStore] Supabase delete transparency log error:', e);
    }
  }

  // ===== NEWS =====
  public getNews() {
    this.ensureNewsLoaded();
    return this.news;
  }

  public getArticleById(id: string) {
    this.ensureNewsLoaded();
    return this.news.find(a => a.id === id || a.slug === id);
  }

  public async saveArticle(article: Partial<NewsArticle>) {
    if (article.id) {
      const existing = this.news.find(a => a.id === article.id);
      if (existing && !canManageArticle(existing)) {
        console.warn('[RBAC] Akses ditolak: DLH Kab/Kota hanya dapat mengubah berita milik akunnya sendiri.');
        return;
      }
      this.news = this.news.map(a => a.id === article.id ? { ...a, ...article } as NewsArticle : a);
      this.saveToStorage();

      try {
        await this.supabase.from('news_articles').update({
          title: article.title,
          content: article.content,
          category: article.category,
          status: article.status,
          cover_url: article.cover_url,
          published_at: article.status === 'published' ? new Date().toISOString() : undefined,
        }).eq('id', article.id);
      } catch (e) {
        console.error('[AppStore] Supabase update article error:', e);
      }
    } else {
      const admin = getCurrentAdminSession();
      const newId = 'art-' + String(Date.now()).slice(-6);
      const newArt: NewsArticle = {
        id: newId,
        title: article.title || '',
        slug: article.title ? article.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') : newId,
        content: article.content || '',
        category: article.category || 'Berita',
        status: article.status || 'draft',
        cover_url: article.cover_url || '/assets/placeholder.svg',
        author_id: admin.id || '',
        author_name: article.author_name || admin.name,
        views_count: 0,
        published_at: article.status === 'published' ? new Date().toISOString() : null,
        created_at: new Date().toISOString()
      };
      this.news = [newArt, ...this.news];
      this.saveToStorage();

      try {
        await this.supabase.from('news_articles').insert({
          id: newArt.id,
          title: newArt.title,
          slug: newArt.slug,
          content: newArt.content,
          category: newArt.category,
          status: newArt.status,
          cover_url: newArt.cover_url,
          author_name: newArt.author_name,
          views_count: 0,
          published_at: newArt.published_at,
        });
      } catch (e) {
        console.error('[AppStore] Supabase insert article error:', e);
      }
    }
  }

  public async deleteArticle(id: string) {
    const existing = this.news.find(a => a.id === id);
    if (existing && !canManageArticle(existing)) {
      console.warn('[RBAC] Akses ditolak: DLH Kab/Kota tidak dapat menghapus berita milik akun lain.');
      return;
    }
    this.news = this.news.filter(a => a.id !== id);
    this.saveToStorage();

    try {
      await this.supabase.from('news_articles').delete().eq('id', id);
    } catch (e) {
      console.error('[AppStore] Supabase delete article error:', e);
    }
  }

  // ===== PROFILES / USERS =====
  public getProfiles() {
    this.ensureProfilesLoaded();
    return this.profiles;
  }

  public async updateProfile(id: string, updates: Partial<Profile>) {
    this.profiles = this.profiles.map(p => p.id === id ? { ...p, ...updates } : p);
    this.saveToStorage();

    try {
      await this.supabase.from('profiles').update(updates).eq('id', id);
    } catch (e) {
      console.error('[AppStore] Supabase update profile error:', e);
    }
  }

  public async toggleUserActive(id: string) {
    const target = this.profiles.find(p => p.id === id);
    const newActive = target ? !target.is_active : false;
    this.profiles = this.profiles.map(p => p.id === id ? { ...p, is_active: newActive } : p);
    this.saveToStorage();

    try {
      await this.supabase.from('profiles').update({ is_active: newActive }).eq('id', id);
    } catch (e) {
      console.error('[AppStore] Supabase toggle active profile error:', e);
    }
  }

  public async deleteProfile(id: string) {
    this.profiles = this.profiles.filter(p => p.id !== id);
    this.saveToStorage();
    this.notify();

    try {
      await this.supabase.from('profiles').delete().eq('id', id);
    } catch (e) {
      console.error('[AppStore] Supabase delete profile error:', e);
    }
  }

  // ===== NOTIFICATIONS =====
  public getNotifications() {
    this.ensureNotificationsLoaded();
    return this.notifications;
  }

  public addNotification(item: Omit<NotificationItem, 'id' | 'created_at'>, emitToast = false) {
    const newItem: NotificationItem = {
      ...item,
      id: 'notif-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      created_at: new Date().toISOString()
    };
    this.notifications = [newItem, ...this.notifications].slice(0, 50);
    if (emitToast) {
      this.emitLiveNotification(newItem);
    }
    this.saveToStorage();
  }

  public markNotificationAsRead(id: string) {
    this.saveLocalReadNotifIds([id]);
    this.notifications = this.notifications.map(n => n.id === id ? { ...n, is_read: true } : n);
    this.saveToStorage();
    if (!id.startsWith('notif-')) {
      void this.supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('id', id)
        .then(({ error }) => {
          if (error) console.warn('[AppStore] Gagal update is_read notif:', error.message);
        });
    }
  }

  public markAllNotificationsAsRead() {
    const allIds = this.notifications.map(n => n.id);
    this.saveLocalReadNotifIds(allIds);
    const unreadServerIds = this.notifications
      .filter(n => !n.is_read && !n.id.startsWith('notif-'))
      .map(n => n.id);
    this.notifications = this.notifications.map(n => ({ ...n, is_read: true }));
    this.saveToStorage();
    if (unreadServerIds.length > 0) {
      void this.supabase
        .from('notifications')
        .update({ is_read: true })
        .in('id', unreadServerIds)
        .then(({ error }) => {
          if (error) console.warn('[AppStore] Gagal update is_read semua notif:', error.message);
        });
    }
  }
}

export const store = new AppStore();

export function useAppStore() {
  const [, setTick] = useState(0);

  useEffect(() => {
    const unsubscribe = store.subscribe(() => {
      setTick(t => t + 1);
    });
    return unsubscribe;
  }, []);

  return store;
}
