'use client';

import React, { useEffect, useState } from 'react';
import {
  MessageSquareText,
  Send,
  CheckCircle2,
  RefreshCw,
  User,
  Bot,
  ShieldCheck,
} from '@/components/icons';
import { createClient } from '@/lib/supabase/client';

interface ChatSession {
  id: string;
  user_id: string | null;
  user_name: string;
  region: string;
  related_report_code: string | null;
  summary: string | null;
  status: 'ai_active' | 'escalated_admin' | 'resolved';
  updated_at: string;
}

interface ChatMessage {
  id: string;
  session_id: string;
  sender_role: 'user' | 'ai' | 'admin';
  sender_name: string | null;
  content: string;
  created_at: string;
}

export default function InboxBantuanAiPage() {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSession, setActiveSession] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [reply, setReply] = useState('');
  const [filter, setFilter] = useState<'escalated_admin' | 'all' | 'resolved'>('escalated_admin');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const loadSessions = async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      let q = supabase
        .from('ai_chat_sessions')
        .select('*')
        .order('updated_at', { ascending: false });
      if (filter !== 'all') {
        q = q.eq('status', filter);
      }
      const { data } = await q;
      const list = (data as ChatSession[]) || [];
      setSessions(list);
      if (activeSession) {
        const refreshed = list.find((s) => s.id === activeSession.id);
        if (refreshed) setActiveSession(refreshed);
      } else if (list.length > 0) {
        selectSession(list[0]);
      }
    } finally {
      setLoading(false);
    }
  };

  const selectSession = async (s: ChatSession) => {
    setActiveSession(s);
    const supabase = createClient();
    const { data } = await supabase
      .from('ai_chat_messages')
      .select('*')
      .eq('session_id', s.id)
      .order('created_at', { ascending: true });
    setMessages((data as ChatMessage[]) || []);
  };

  useEffect(() => {
    loadSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  // Auto-refresh real-time (Supabase Realtime + fallback polling 4 detik) tanpa perlu refresh manual
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel('admin-ai-chat-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'ai_chat_sessions' },
        () => {
          loadSessions();
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'ai_chat_messages' },
        () => {
          if (activeSession) {
            selectSession(activeSession);
          }
          loadSessions();
        }
      )
      .subscribe();

    const interval = setInterval(() => {
      if (activeSession) {
        selectSession(activeSession);
      }
      loadSessions();
    }, 4000);

    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSession?.id, filter]);

  const handleSendReply = async () => {
    const text = reply.trim();
    if (!activeSession || !text || sending) return;
    setSending(true);
    try {
      const supabase = createClient();
      await supabase.from('ai_chat_messages').insert({
        session_id: activeSession.id,
        sender_role: 'admin',
        sender_name: 'Admin DLH JageBabel',
        content: text,
      });
      await supabase
        .from('ai_chat_sessions')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', activeSession.id);

      if (activeSession.user_id) {
        await supabase.from('notifications').insert({
          user_id: activeSession.user_id,
          target_role: 'citizen',
          type: 'info',
          title: 'Balasan Admin DLH',
          message: text,
          is_read: false,
        });
      }

      setReply('');
      await selectSession(activeSession);
    } finally {
      setSending(false);
    }
  };

  const handleResolve = async () => {
    if (!activeSession) return;
    const supabase = createClient();
    await supabase
      .from('ai_chat_sessions')
      .update({ status: 'resolved', updated_at: new Date().toISOString() })
      .eq('id', activeSession.id);
    await loadSessions();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink-primary flex items-center gap-2.5">
            <MessageSquareText className="text-primary" size={24} />
            Inbox Bantuan & Eskalasi AI
          </h1>
          <p className="text-sm text-ink-secondary mt-0.5">
            Balas percakapan warga yang dieskalasikan dari Asisten AI secara langsung.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {(['escalated_admin', 'all', 'resolved'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                filter === f
                  ? 'bg-primary text-white'
                  : 'bg-white border border-surface-border text-slate-600'
              }`}
            >
              {f === 'escalated_admin' ? 'Butuh Admin' : f === 'resolved' ? 'Selesai' : 'Semua'}
            </button>
          ))}
          <button
            type="button"
            onClick={loadSessions}
            className="p-2 rounded-xl bg-white border border-surface-border text-slate-600 hover:bg-slate-50 cursor-pointer"
            title="Muat ulang"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[540px]">
        {/* Session List */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-surface-border overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-surface-border text-xs font-bold text-slate-500 uppercase tracking-wider">
            Daftar Percakapan ({sessions.length})
          </div>
          <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
            {sessions.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                Tidak ada tiket eskalasi saat ini.
              </div>
            ) : (
              sessions.map((s) => {
                const isSel = activeSession?.id === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => selectSession(s)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      isSel ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-ink-primary truncate">
                        {s.user_name}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          s.status === 'escalated_admin'
                            ? 'bg-amber-100 text-amber-800'
                            : s.status === 'resolved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {s.status === 'escalated_admin'
                          ? 'Eskalasi'
                          : s.status === 'resolved'
                          ? 'Selesai'
                          : 'AI Aktif'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {s.region}
                      {s.related_report_code ? ` • ${s.related_report_code}` : ''}
                    </p>
                    {s.summary && (
                      <p className="text-xs text-slate-600 mt-1.5 line-clamp-2">
                        {s.summary}
                      </p>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Chat Thread */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-surface-border flex flex-col overflow-hidden">
          {!activeSession ? (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-400">
              Pilih percakapan warga di sebelah kiri untuk membalas.
            </div>
          ) : (
            <>
              <div className="px-5 py-3.5 border-b border-surface-border flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-bold text-ink-primary text-sm">
                    {activeSession.user_name}
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    {activeSession.region}
                    {activeSession.related_report_code
                      ? ` • Tiket ${activeSession.related_report_code}`
                      : ''}
                  </p>
                </div>
                {activeSession.status !== 'resolved' && (
                  <button
                    type="button"
                    onClick={handleResolve}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold hover:bg-emerald-100 cursor-pointer"
                  >
                    <CheckCircle2 size={14} />
                    Tandai Selesai
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-slate-50/50">
                {messages.map((m) => {
                  const isAdmin = m.sender_role === 'admin';
                  const isUser = m.sender_role === 'user';
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isAdmin ? 'items-end' : 'items-start'}`}
                    >
                      <span className="text-[11px] font-semibold text-slate-500 mb-1 flex items-center gap-1">
                        {isUser ? (
                          <User size={11} />
                        ) : isAdmin ? (
                          <ShieldCheck size={11} className="text-primary" />
                        ) : (
                          <Bot size={11} />
                        )}
                        {m.sender_name ||
                          (isUser ? activeSession.user_name : isAdmin ? 'Admin DLH' : 'Asisten AI')}
                      </span>
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                          isAdmin
                            ? 'bg-primary text-white rounded-br-md'
                            : isUser
                            ? 'bg-white border border-slate-200 text-slate-800 rounded-bl-md'
                            : 'bg-blue-50 text-slate-700 border border-blue-100 rounded-bl-md'
                        }`}
                      >
                        {m.content}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="p-3.5 border-t border-surface-border bg-white flex items-center gap-2">
                <input
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendReply();
                    }
                  }}
                  placeholder="Tulis balasan resmi Admin DLH untuk warga..."
                  className="flex-1 px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:outline-none focus:border-primary"
                />
                <button
                  type="button"
                  disabled={sending || !reply.trim()}
                  onClick={handleSendReply}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  <Send size={15} />
                  Kirim
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
