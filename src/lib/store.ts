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
  private currentAdmin: Profile | null = null;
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
  private loadedNotifications = false;
  private loadingNotifications = false;
  private realtimeInitialized = false;

  constructor() {
    if (typeof window !== 'undefined') {
      this.clearLegacyStorage();
      this.initAdminFromStorage();
    }
  }

  private clearLegacyStorage() {
    try {
      ['jgb_reports', 'jgb_campaigns', 'jgb_news', 'jgb_profiles'].forEach(key => {
        localStorage.removeItem(key);
      });
    } catch {
      // Ignore storage access errors
    }
  }

  private initAdminFromStorage() {
    try {
      const sessionStr = localStorage.getItem('jgb_admin_session');
      if (sessionStr) {
        const parsed = JSON.parse(sessionStr);
        if (parsed?.email) {
          // Set provisional admin from session data
          this.currentAdmin = {
            id: parsed.id || 'a0000000-0000-0000-0000-000000000001',
            email: parsed.email,
            full_name: parsed.name || parsed.full_name || 'Administrator',
            role: 'admin',
            phone: parsed.phone || '0812-7100-2026',
            domicile: parsed.domicile || 'Kota Pangkalpinang',
            avatar_url: parsed.avatar_url || '',
            is_active: true,
            created_at: new Date().toISOString()
          };
          // Immediately fetch the freshest data from Supabase in background
          void this.fetchCurrentAdmin(parsed.email);
        }
      }
    } catch {
      // Ignore
    }
  }

  private saveToStorage() {
    this.notify();
  }

  private async fetchReports() {
    if (this.loadingReports) return;
    this.loadingReports = true;
    try {
      const [{ data: supaReports, error: repError }, { data: supaSupports }] = await Promise.all([
        this.supabase
          .from('reports')
          .select('*')
          .order('created_at', { ascending: false })
          .range(0, 99),
        this.supabase
          .from('report_supports')
          .select('report_id')
      ]);

      const supportCountMap: Record<string, number> = {};
      if (supaSupports) {
        for (const s of supaSupports) {
          if (s.report_id) {
            supportCountMap[s.report_id] = (supportCountMap[s.report_id] || 0) + 1;
          }
        }
      }

      if (!repError && supaReports && supaReports.length > 0) {
        this.reports = supaReports.map(r => ({
          ...r,
          region: normalizeRegion(r.region),
          category: (r.category === 'lahan' ? 'hutan' : r.category) as CategoryKey,
          photo_url: getSafeImageUrl(r.photo_url, '/assets/laporan_foto_1.png'),
          after_photo_url: r.after_photo_url ? getSafeImageUrl(r.after_photo_url) : null,
          after_photo_url_2: r.after_photo_url_2 ? getSafeImageUrl(r.after_photo_url_2) : null,
          current_stage: r.current_stage || (r.status === 'sudah_ditangani' ? 8 : r.status === 'sedang_ditangani' ? 6 : 1),
          support_count: supportCountMap[r.id] || 0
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

        // Sync currentAdmin if active
        if (this.currentAdmin) {
          const matched = this.profiles.find(
            p => p.email.toLowerCase() === this.currentAdmin?.email.toLowerCase()
          );
          if (matched) {
            this.currentAdmin = matched;
          }
        }

        this.notify();
      }
      this.loadedProfiles = true;
    } catch (e) {
      console.warn('[AppStore] Profiles fetch fallback:', e);
    } finally {
      this.loadingProfiles = false;
    }
  }

  private async fetchNotifications() {
    if (this.loadingNotifications) return;
    this.loadingNotifications = true;
    try {
      const { data: supaNotifs, error: notifError } = await this.supabase
        .from('notifications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);

      // Sinkronisasi status sudah dibaca dari penyimpanan lokal (agar tidak reset saat F5/refresh)
      let readIds: string[] = [];
      if (typeof window !== 'undefined') {
        try {
          readIds = JSON.parse(localStorage.getItem('jgb_read_notif_ids') || '[]');
        } catch {
          readIds = [];
        }
      }

      if (!notifError && supaNotifs !== null) {
        if (supaNotifs.length > 0) {
          this.notifications = (supaNotifs as NotificationItem[]).map(n => ({
            ...n,
            is_read: n.is_read || readIds.includes(n.id)
          }));
        } else {
          // Basis data Supabase berhasil terhubung dan tabel notifications kosong (0 data)
          // Kosongkan notifikasi dummy agar tidak menyesatkan administrator
          this.notifications = [];
        }
        this.notify();
      } else {
        // Fallback jika koneksi gagal: terapkan status readIds pada data memori
        this.notifications = this.notifications.map(n => ({
          ...n,
          is_read: n.is_read || readIds.includes(n.id)
        }));
      }
      this.loadedNotifications = true;
    } catch (e) {
      console.warn('[AppStore] Notifications fetch fallback:', e);
    } finally {
      this.loadingNotifications = false;
    }
  }

  public async fetchCurrentAdmin(email: string) {
    if (!email) return;
    try {
      const { data: profiles, error } = await this.supabase
        .from('profiles')
        .select('*')
        .ilike('email', email.trim())
        .limit(1);

      const data = profiles?.[0];
      if (!error && data) {
        this.currentAdmin = data as Profile;
        this.profiles = this.profiles.map(p =>
          p.email.toLowerCase() === email.trim().toLowerCase() ? (data as Profile) : p
        );

        // Update localStorage session
        if (typeof window !== 'undefined') {
          const sessionStr = localStorage.getItem('jgb_admin_session');
          if (sessionStr) {
            try {
              const parsed = JSON.parse(sessionStr);
              localStorage.setItem('jgb_admin_session', JSON.stringify({
                ...parsed,
                id: data.id,
                email: data.email,
                role: data.role,
                name: data.full_name,
                phone: data.phone || '',
                domicile: data.domicile || '',
                avatar_url: data.avatar_url || ''
              }));
            } catch {
              // Ignore
            }
          }
        }

        this.notify();
      }
    } catch (err) {
      console.warn('[AppStore] Fetch current admin error:', err);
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

  private ensureNotificationsLoaded() {
    if (typeof window === 'undefined') return;
    if (!this.loadedNotifications && !this.loadingNotifications) {
      void this.fetchNotifications();
    }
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
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'notifications' },
          (payload) => {
            if (payload.eventType === 'INSERT') {
              const newNotif = payload.new as NotificationItem;
              if (!this.notifications.some(n => n.id === newNotif.id)) {
                this.notifications = [newNotif, ...this.notifications];
                this.saveToStorage();
              }
            } else if (payload.eventType === 'UPDATE') {
              const updated = payload.new as NotificationItem;
              this.notifications = this.notifications.map(n => n.id === updated.id ? updated : n);
              this.saveToStorage();
            }
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'profiles' },
          (payload) => {
            if (payload.eventType === 'UPDATE') {
              const updated = payload.new as Profile;
              this.profiles = this.profiles.map(p => p.id === updated.id ? updated : p);
              if (this.currentAdmin && this.currentAdmin.id === updated.id) {
                this.currentAdmin = updated;
              }
              this.saveToStorage();
            }
          }
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'donations' },
          (payload) => {
            const raw = payload.new as any;
            const donorName = raw.is_anonymous ? 'Warga Babel (Anonim)' : (raw.donor_name || 'Donatur');
            const nominal = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(raw.amount || 0);
            this.addNotification({
              title: 'Donasi Baru Diterima',
              message: `${donorName} menyalurkan donasi sebesar ${nominal} untuk program restorasi lingkungan.`,
              type: 'new_donation',
              is_read: false
            });
            void this.fetchCampaigns();
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'report_supports' },
          (payload) => {
            if (payload.eventType === 'INSERT') {
              const raw = payload.new as any;
              this.addNotification({
                title: 'Dukungan Laporan Masuk',
                message: 'Sebuah pengaduan warga telah menerima dukungan suara baru dari masyarakat.',
                type: 'report_update',
                report_id: raw.report_id,
                is_read: false
              });
            }
            void this.fetchReports();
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

  // ===== CURRENT ADMIN AUTH =====
  public getCurrentAdmin(): Profile | null {
    if (!this.currentAdmin && typeof window !== 'undefined') {
      this.initAdminFromStorage();
    }
    return this.currentAdmin;
  }

  public setCurrentAdmin(admin: Profile | null) {
    this.currentAdmin = admin;
    this.notify();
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
        message: `Tiket ${updatedReport?.report_code || id} telah diperbarui statusnya oleh Admin.`,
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
    } else {
      this.addNotification({
        title: 'Program Donasi Baru',
        message: `Program donasi lingkungan dibuka: "${campaign.title}"`,
        type: 'new_donation',
        is_read: false
      });
    }

    this.saveToStorage();

    try {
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

  public async setCampaignTransparencyLogs(campaignId: string, updatedLogs: any[]) {
    this.campaigns = this.campaigns.map(c => {
      if (c.id === campaignId) {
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
      console.error('[AppStore] Supabase update transparency logs error:', e);
    }
  }

  public async addDonationRecord(donation: {
    campaign_id: string;
    user_id?: string | null;
    donor_name: string;
    donor_phone?: string;
    amount: number;
    payment_method?: string;
    payment_status?: string;
    is_anonymous: boolean;
  }) {
    // Aturan Sistem: Pada saat anonim ON, yang masuk di database adalah 'Warga Babel'
    const finalDonorName = donation.is_anonymous ? 'Warga Babel' : (donation.donor_name.trim() || 'Warga Babel');
    const newDonation = {
      campaign_id: donation.campaign_id,
      user_id: donation.user_id || null,
      donor_name: finalDonorName,
      donor_phone: donation.is_anonymous ? '' : (donation.donor_phone || ''),
      amount: donation.amount,
      payment_method: donation.payment_method || 'QRIS',
      payment_status: donation.payment_status || 'completed',
      is_anonymous: Boolean(donation.is_anonymous)
    };

    try {
      const { data, error } = await this.supabase
        .from('donations')
        .insert(newDonation)
        .select()
        .single();

      if (!error) {
        const camp = this.campaigns.find(c => c.id === donation.campaign_id);
        if (camp) {
          const newCollected = camp.collected_amount + donation.amount;
          const newCount = (camp.donor_count || 0) + 1;
          await this.updateCampaign(donation.campaign_id, {
            collected_amount: newCollected,
            donor_count: newCount
          });
        }
      }
      return { data, error };
    } catch (e) {
      console.error('[AppStore] addDonationRecord error:', e);
      return { data: null, error: e };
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
          published_at: article.status === 'published' ? new Date().toISOString() : null,
          updated_at: new Date().toISOString()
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
        cover_url: article.cover_url || '/assets/donasi_foto_1.png',
        author_id: this.currentAdmin?.id || 'a0000000-0000-0000-0000-000000000001',
        author_name: this.currentAdmin?.full_name || 'Redaksi Portal',
        views_count: 0,
        published_at: article.status === 'published' ? new Date().toISOString() : null,
        created_at: new Date().toISOString()
      };
      this.news = [newArt, ...this.news];
      this.saveToStorage();

      if (newArt.status === 'published') {
        this.addNotification({
          title: 'Berita & Edukasi Baru',
          message: `Artikel baru diterbitkan: "${newArt.title}"`,
          type: 'report_update',
          is_read: false
        });
      }

      try {
        await this.supabase.from('news_articles').insert({
          id: newArt.id,
          title: newArt.title,
          slug: newArt.slug,
          content: newArt.content,
          category: newArt.category,
          status: newArt.status,
          cover_url: newArt.cover_url,
          author_id: newArt.author_id,
          author_name: newArt.author_name,
          views_count: 0,
          published_at: newArt.published_at,
          created_at: newArt.created_at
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

  public async updateProfile(idOrEmail: string, updates: Partial<Profile>) {
    const updatedDate = new Date().toISOString();
    const finalUpdates = { ...updates, updated_at: updatedDate };

    this.profiles = this.profiles.map(p =>
      (p.id === idOrEmail || p.email.toLowerCase() === idOrEmail.toLowerCase())
        ? { ...p, ...finalUpdates }
        : p
    );

    // Sync currentAdmin if it matches
    if (
      this.currentAdmin &&
      (this.currentAdmin.id === idOrEmail || this.currentAdmin.email.toLowerCase() === idOrEmail.toLowerCase())
    ) {
      this.currentAdmin = { ...this.currentAdmin, ...finalUpdates };
      if (typeof window !== 'undefined') {
        const sessionStr = localStorage.getItem('jgb_admin_session');
        if (sessionStr) {
          try {
            const parsed = JSON.parse(sessionStr);
            localStorage.setItem('jgb_admin_session', JSON.stringify({
              ...parsed,
              name: this.currentAdmin.full_name,
              phone: this.currentAdmin.phone,
              avatar_url: this.currentAdmin.avatar_url,
              domicile: this.currentAdmin.domicile
            }));
          } catch {
            // Ignore
          }
        }
      }
    }

    this.saveToStorage();

    // Persist to Supabase by UUID or Email
    try {
      const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrEmail);
      if (isUUID) {
        await this.supabase.from('profiles').update(finalUpdates).eq('id', idOrEmail);
      } else {
        await this.supabase.from('profiles').update(finalUpdates).ilike('email', idOrEmail);
      }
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

  public addNotification(item: Omit<NotificationItem, 'id' | 'created_at'>) {
    const newItem: NotificationItem = {
      ...item,
      id: 'notif-' + Date.now(),
      created_at: new Date().toISOString()
    };
    this.notifications = [newItem, ...this.notifications];
    this.saveToStorage();

    try {
      this.supabase.from('notifications').insert({
        title: newItem.title,
        message: newItem.message,
        type: newItem.type || 'report_update',
        report_id: newItem.report_id,
        is_read: false
      }).then();
    } catch (e) {
      console.error('[AppStore] Supabase add notification error:', e);
    }
  }

  public markNotificationAsRead(id: string) {
    this.notifications = this.notifications.map(n => n.id === id ? { ...n, is_read: true } : n);

    // Simpan status sudah dibaca ke localStorage agar permanen saat refresh
    if (typeof window !== 'undefined') {
      try {
        const readIds: string[] = JSON.parse(localStorage.getItem('jgb_read_notif_ids') || '[]');
        if (!readIds.includes(id)) {
          readIds.push(id);
          localStorage.setItem('jgb_read_notif_ids', JSON.stringify(readIds));
        }
      } catch {
        // Ignore
      }
    }

    this.saveToStorage();

    try {
      const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
      if (isUUID) {
        this.supabase.from('notifications').update({ is_read: true }).eq('id', id).then();
      }
    } catch (e) {
      console.error('[AppStore] Supabase mark notification read error:', e);
    }
  }

  public markAllNotificationsAsRead() {
    const allIds = this.notifications.map(n => n.id);
    this.notifications = this.notifications.map(n => ({ ...n, is_read: true }));

    // Simpan semua ID notifikasi ke localStorage agar tetap ditandai sudah dibaca saat refresh
    if (typeof window !== 'undefined') {
      try {
        const readIds: string[] = JSON.parse(localStorage.getItem('jgb_read_notif_ids') || '[]');
        const merged = Array.from(new Set([...readIds, ...allIds]));
        localStorage.setItem('jgb_read_notif_ids', JSON.stringify(merged));
      } catch {
        // Ignore
      }
    }

    this.saveToStorage();

    try {
      this.supabase.from('notifications').update({ is_read: true }).neq('is_read', true).then();
    } catch (e) {
      console.error('[AppStore] Supabase mark all notifications read error:', e);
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
