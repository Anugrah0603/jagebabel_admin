'use client';

import { useState, useEffect } from 'react';
import { Report, DonationCampaign, NewsArticle, Profile, NotificationItem, CategoryKey } from '@/types';
import { INITIAL_REPORTS, INITIAL_CAMPAIGNS, INITIAL_NEWS, INITIAL_PROFILES, INITIAL_NOTIFICATIONS } from './mockData';
import { normalizeRegion, getSafeImageUrl, REPORT_STAGES } from './constants';
import { createClient } from './supabase/client';

class AppStore {
  private reports: Report[] = INITIAL_REPORTS;
  private campaigns: DonationCampaign[] = INITIAL_CAMPAIGNS;
  private news: NewsArticle[] = INITIAL_NEWS;
  private profiles: Profile[] = INITIAL_PROFILES;
  private notifications: NotificationItem[] = INITIAL_NOTIFICATIONS;
  private listeners: Set<() => void> = new Set();
  private supabase = createClient();

  private loadedReports = false;
  private loadingReports = false;
  private loadedCampaigns = false;
  private loadingCampaigns = false;
  private loadedNews = false;
  private loadingNews = false;
  private loadedProfiles = false;
  private loadingProfiles = false;
  private realtimeInitialized = false;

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

  private async fetchReports() {
    if (this.loadingReports) return;
    this.loadingReports = true;
    try {
      const { data: supaReports, error: repError } = await this.supabase
        .from('reports')
        .select('*')
        .order('created_at', { ascending: false })
        .range(0, 99);

      if (!repError && supaReports && supaReports.length > 0) {
        this.reports = supaReports.map(r => ({
          ...r,
          region: normalizeRegion(r.region),
          category: (r.category === 'lahan' ? 'hutan' : r.category) as CategoryKey,
          photo_url: getSafeImageUrl(r.photo_url, '/assets/laporan_foto_1.png'),
          after_photo_url: r.after_photo_url ? getSafeImageUrl(r.after_photo_url) : null,
          after_photo_url_2: r.after_photo_url_2 ? getSafeImageUrl(r.after_photo_url_2) : null,
          current_stage: r.current_stage || (r.status === 'sudah_ditangani' ? 8 : r.status === 'sedang_ditangani' ? 6 : 1)
        })) as Report[];
        this.notify();
      }
      this.loadedReports = true;
    } catch (e) {
      console.warn('[AppStore] Reports fetch fallback:', e);
    } finally {
      this.loadingReports = false;
    }
  }

  private async fetchCampaigns() {
    if (this.loadingCampaigns) return;
    this.loadingCampaigns = true;
    try {
      const { data: supaCamps, error: campError } = await this.supabase
        .from('donation_campaigns')
        .select('*')
        .order('created_at', { ascending: false })
        .range(0, 49);

      if (!campError && supaCamps && supaCamps.length > 0) {
        this.campaigns = supaCamps.map(c => ({
          ...c,
          region: normalizeRegion(c.region),
          cover_url: getSafeImageUrl(c.cover_url, '/assets/donasi_foto_1.png'),
          transparency_logs: Array.isArray(c.transparency_logs) ? c.transparency_logs : []
        })) as DonationCampaign[];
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

      if (!newsError && supaNews && supaNews.length > 0) {
        this.news = supaNews.map(n => ({
          ...n,
          cover_url: getSafeImageUrl(n.cover_url, '/assets/cover_detik1.png'),
          slug: n.slug || (n.title ? n.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') : n.id),
          published_at: n.published_at || n.created_at
        })) as NewsArticle[];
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
        .range(0, 99);

      if (!profError && supaProfiles && supaProfiles.length > 0) {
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

  private ensureReportsLoaded() {
    if (typeof window === 'undefined') return;
    if (!this.loadedReports && !this.loadingReports) {
      void this.fetchReports();
    }
    if (!this.realtimeInitialized) {
      this.realtimeInitialized = true;
      this.setupRealtimeSubscriptions();
    }
  }

  private ensureCampaignsLoaded() {
    if (typeof window === 'undefined') return;
    if (!this.loadedCampaigns && !this.loadingCampaigns) {
      void this.fetchCampaigns();
    }
  }

  private ensureNewsLoaded() {
    if (typeof window === 'undefined') return;
    if (!this.loadedNews && !this.loadingNews) {
      void this.fetchNews();
    }
  }

  private ensureProfilesLoaded() {
    if (typeof window === 'undefined') return;
    if (!this.loadedProfiles && !this.loadingProfiles) {
      void this.fetchProfiles();
    }
  }

  public async syncWithSupabase() {
    await Promise.all([
      this.fetchReports(),
      this.fetchCampaigns(),
      this.fetchNews(),
      this.fetchProfiles()
    ]);
  }

  private setupRealtimeSubscriptions() {
    try {
      this.supabase
        .channel('admin-db-changes')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'reports' },
          (payload) => {
            if (payload.eventType === 'INSERT') {
              const raw = payload.new as any;
              const newReport: Report = {
                ...raw,
                region: normalizeRegion(raw.region),
                category: (raw.category === 'lahan' ? 'hutan' : raw.category) as CategoryKey,
                photo_url: getSafeImageUrl(raw.photo_url, '/assets/laporan_foto_1.png'),
                after_photo_url: raw.after_photo_url ? getSafeImageUrl(raw.after_photo_url) : null,
                after_photo_url_2: raw.after_photo_url_2 ? getSafeImageUrl(raw.after_photo_url_2) : null,
                current_stage: raw.current_stage || (raw.status === 'sudah_ditangani' ? 8 : raw.status === 'sedang_ditangani' ? 6 : 1)
              };
              if (!this.reports.some(r => r.id === newReport.id)) {
                this.reports = [newReport, ...this.reports];
                this.addNotification({
                  title: 'Laporan Baru Diterima',
                  message: `Warga melaporkan "${newReport.title}" di ${newReport.location}`,
                  type: 'new_report',
                  report_id: newReport.id,
                  is_read: false
                });
                this.saveToStorage();
              }
            } else if (payload.eventType === 'UPDATE') {
              const raw = payload.new as any;
              const updated: Report = {
                ...raw,
                region: normalizeRegion(raw.region),
                category: (raw.category === 'lahan' ? 'hutan' : raw.category) as CategoryKey,
                photo_url: getSafeImageUrl(raw.photo_url, '/assets/laporan_foto_1.png'),
                after_photo_url: raw.after_photo_url ? getSafeImageUrl(raw.after_photo_url) : null,
                after_photo_url_2: raw.after_photo_url_2 ? getSafeImageUrl(raw.after_photo_url_2) : null,
                current_stage: raw.current_stage || (raw.status === 'sudah_ditangani' ? 8 : raw.status === 'sedang_ditangani' ? 6 : 1)
              };
              this.reports = this.reports.map(r => r.id === updated.id ? updated : r);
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
        .subscribe();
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

  private notify() {
    this.listeners.forEach(fn => fn());
  }

  // ===== REPORTS =====
  public getReports(includeArchived = false) {
    this.ensureReportsLoaded();
    return includeArchived ? this.reports : this.reports.filter(r => !r.is_archived);
  }

  public getReportById(id: string) {
    this.ensureReportsLoaded();
    return this.reports.find(r => r.id === id || r.report_code === id);
  }

  public async updateReport(id: string, updates: Partial<Report>) {
    const updatedDate = new Date().toISOString();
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
        message: `Tiket ${updatedReport?.report_code || id} telah diperbarui statusnya oleh DLH.`,
        type: 'report_update',
        report_id: updatedReport?.id || id,
        is_read: false
      });
    }

    this.saveToStorage();

    // Persist to Supabase
    try {
      await this.supabase
        .from('reports')
        .update({ ...updates, updated_at: updatedDate })
        .or(`id.eq.${id},report_code.eq.${id}`);

      // Notify citizen if user_id is linked
      if (updatedReport && updatedReport.user_id) {
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        if (uuidRegex.test(updatedReport.user_id)) {
          const stageNum = updates.current_stage || updatedReport.current_stage || 1;
          const stageConfig = REPORT_STAGES.find(s => s.number === stageNum);
          const stageName = stageConfig?.title || `Tahap ${stageNum}`;
          const currentStatus = updates.status || updatedReport.status;
          const statusLabel = currentStatus === 'sudah_ditangani'
            ? 'Selesai Dipulihkan'
            : currentStatus === 'sedang_ditangani'
            ? 'Sedang Ditangani Lapangan'
            : 'Dalam Pemeriksaan';

          await this.supabase.from('notifications').insert({
            user_id: updatedReport.user_id,
            report_id: updatedReport.id,
            type: 'laporan',
            title: `Laporan #${updatedReport.report_code}: ${stageName}`,
            message: `Status laporan Anda saat ini "${statusLabel}" (Tahap ${stageNum}: ${stageName}). ${updates.admin_notes || updatedReport.admin_notes || 'Petugas terus menindaklanjuti laporan di lapangan.'}`,
            is_read: false
          });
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
    const newId = 'cmp-' + String(Date.now()).slice(-5);
    const newCamp: DonationCampaign = {
      ...campaign,
      id: newId,
      collected_amount: 0,
      donor_count: 0,
      days_left: 30,
      transparency_logs: [],
      created_at: new Date().toISOString()
    };
    this.campaigns = [newCamp, ...this.campaigns];

    if (campaign.report_id) {
      this.updateReport(campaign.report_id, {
        admin_notes: `[Donasi Dibuka] Terhubung ke kampanye restorasi: "${campaign.title}"`
      });
      this.addNotification({
        title: 'Program Donasi Dibuka',
        message: `Penggalangan dana restorasi untuk laporan #${campaign.report_id} resmi dibuka.`,
        type: 'new_donation',
        report_id: campaign.report_id,
        is_read: false
      });
    }

    this.saveToStorage();

    try {
      // Attributes aligned with Supabase donation_campaigns table schema
      await this.supabase.from('donation_campaigns').insert({
        id: newCamp.id,
        title: newCamp.title,
        description: newCamp.description,
        target_amount: newCamp.target_amount,
        collected_amount: 0,
        donor_count: 0,
        days_left: 30,
        status: newCamp.status,
        category: newCamp.category || 'Restorasi',
        region: newCamp.region,
        location: newCamp.location,
        organizer: newCamp.organizer || 'Dinas Lingkungan Hidup Babel',
        cover_url: newCamp.cover_url,
      });
    } catch (e) {
      console.error('[AppStore] Supabase insert campaign error:', e);
    }

    return newCamp;
  }

  public async updateCampaign(id: string, updates: Partial<DonationCampaign>) {
    this.campaigns = this.campaigns.map(c => c.id === id ? { ...c, ...updates } : c);
    this.saveToStorage();

    try {
      const { transparency_logs, report_id, ...supaUpdates } = updates as any;
      if (Object.keys(supaUpdates).length > 0) {
        await this.supabase.from('donation_campaigns').update(supaUpdates).eq('id', id);
      }
    } catch (e) {
      console.error('[AppStore] Supabase update campaign error:', e);
    }
  }

  public async deleteCampaign(id: string) {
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
      await this.supabase
        .from('donation_campaigns')
        .update({ transparency_logs: updatedLogs })
        .eq('id', campaignId);
    } catch (e) {
      console.error('[AppStore] Supabase save transparency log error:', e);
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
      this.news = this.news.map(a => a.id === article.id ? { ...a, ...article } as NewsArticle : a);
      this.saveToStorage();

      try {
        await this.supabase.from('news_articles').update({
          title: article.title,
          content: article.content,
          category: article.category,
          status: article.status,
          cover_url: article.cover_url,
        }).eq('id', article.id);
      } catch (e) {
        console.error('[AppStore] Supabase update article error:', e);
      }
    } else {
      const newId = 'art-' + String(Date.now()).slice(-5);
      const newArt: NewsArticle = {
        id: newId,
        title: article.title || '',
        slug: article.title ? article.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') : newId,
        content: article.content || '',
        category: article.category || 'Berita',
        status: article.status || 'draft',
        cover_url: article.cover_url || '/assets/cover_detik1.png',
        author_id: 'usr-admin-01',
        author_name: 'Ir. Rizky Firmansyah, M.Env',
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
          content: newArt.content,
          category: newArt.category,
          status: newArt.status,
          cover_url: newArt.cover_url,
          author_name: newArt.author_name,
          views_count: 0,
        });
      } catch (e) {
        console.error('[AppStore] Supabase insert article error:', e);
      }
    }
  }

  public async deleteArticle(id: string) {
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
    return this.notifications;
  }

  public addNotification(item: Omit<NotificationItem, 'id' | 'created_at'>) {
    const newItem: NotificationItem = {
      ...item,
      id: 'notif-' + Date.now(),
      created_at: new Date().toISOString()
    };
    this.notifications = [newItem, ...this.notifications];
    this.saveToStorage();
  }

  public markNotificationAsRead(id: string) {
    this.notifications = this.notifications.map(n => n.id === id ? { ...n, is_read: true } : n);
    this.saveToStorage();
  }

  public markAllNotificationsAsRead() {
    this.notifications = this.notifications.map(n => ({ ...n, is_read: true }));
    this.saveToStorage();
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
