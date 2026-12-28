'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Search, X, Clock, Sparkles } from '@/components/icons';
import {
  getRecentSearches,
  addRecentSearch,
  removeRecentSearch,
  splitHighlightSegments,
  getDidYouMean,
  POPULAR_SEARCHES_BY_SCOPE,
} from '@/lib/smartSearch';

export interface SmartSuggestionItem {
  label: string;
  sublabel?: string;
  value?: string;
  onSelect?: () => void;
}

interface SmartSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  scope: string;
  suggestions?: SmartSuggestionItem[];
  popularTerms?: string[];
  corpusTerms?: string[];
  className?: string;
  inputClassName?: string;
  /** Tampilkan banner "Maksud kamu?" jika hasil utama kosong/typo */
  totalMatches?: number;
}

/**
 * Search bar pintar yang mempertahankan desain clean JageBabel 1:1,
 * dilengkapi 4 perilaku utama:
 * 1. Live Suggestion + highlight tebal + navigasi panah atas/bawah & Enter
 * 2. Toleran typo + banner "Maksud kamu?"
 * 3. Kosong tetap berguna (Terakhir Dicari + Pencarian Populer)
 * 4. Tombol hapus cepat (×) & Esc untuk menutup saran
 */
export const SmartSearchInput: React.FC<SmartSearchInputProps> = ({
  value,
  onChange,
  placeholder,
  scope,
  suggestions = [],
  popularTerms,
  corpusTerms = [],
  className = 'relative flex-1 min-w-0 w-full',
  inputClassName = 'w-full h-9 pl-9 pr-8 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:border-[#0076F8]',
  totalMatches,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [activeIdx, setActiveIdx] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const popular = useMemo(
    () => popularTerms || POPULAR_SEARCHES_BY_SCOPE[scope] || POPULAR_SEARCHES_BY_SCOPE.global,
    [popularTerms, scope]
  );

  useEffect(() => {
    setRecent(getRecentSearches(scope));
  }, [scope]);

  useEffect(() => {
    const handleOutside = (e: Event) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside, true);
    document.addEventListener('focusin', handleOutside, true);
    return () => {
      document.removeEventListener('pointerdown', handleOutside, true);
      document.removeEventListener('focusin', handleOutside, true);
    };
  }, []);

  const trimmed = value.trim();

  const didYouMean = useMemo(() => {
    if (trimmed.length < 4) return null;
    return getDidYouMean(trimmed, corpusTerms);
  }, [trimmed, corpusTerms]);

  // Daftar saran interaktif untuk navigasi keyboard
  const keyboardItems = useMemo<SmartSuggestionItem[]>(() => {
    if (trimmed.length >= 2) {
      return suggestions.slice(0, 6);
    }
    return recent.map((term) => ({ label: term, value: term }));
  }, [trimmed, suggestions, recent]);

  useEffect(() => {
    setActiveIdx(-1);
  }, [trimmed, isOpen]);

  const commitSearch = (term: string, customSelect?: () => void) => {
    const nextVal = term.trim();
    if (nextVal.length >= 2) {
      setRecent(addRecentSearch(scope, nextVal));
    }
    if (customSelect) {
      customSelect();
    } else {
      onChange(nextVal);
    }
    setIsOpen(false);
    inputRef.current?.blur();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (keyboardItems.length > 0) {
        setActiveIdx((prev) => (prev + 1) % keyboardItems.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (keyboardItems.length > 0) {
        setActiveIdx((prev) => (prev <= 0 ? keyboardItems.length - 1 : prev - 1));
      }
    } else if (e.key === 'Enter') {
      if (activeIdx >= 0 && activeIdx < keyboardItems.length) {
        e.preventDefault();
        const item = keyboardItems[activeIdx];
        commitSearch(item.value ?? item.label, item.onSelect);
      } else if (trimmed.length >= 2) {
        setRecent(addRecentSearch(scope, trimmed));
        setIsOpen(false);
        inputRef.current?.blur();
      }
    }
  };

  const showEmptyGuide = isOpen && trimmed.length < 2 && (recent.length > 0 || popular.length > 0);
  const showLiveList = isOpen && trimmed.length >= 2 && (suggestions.length > 0 || Boolean(didYouMean));
  const showNoMatchHint = isOpen && trimmed.length >= 2 && suggestions.length === 0 && totalMatches === 0;

  return (
    <div ref={containerRef} className={className}>
      <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#0076F8] pointer-events-none" />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onFocus={() => setIsOpen(true)}
        onClick={() => setIsOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setIsOpen(true);
        }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={inputClassName}
      />
      {value.length > 0 && (
        <button
          type="button"
          onClick={() => {
            onChange('');
            setIsOpen(false);
            inputRef.current?.blur();
          }}
          aria-label="Hapus pencarian"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#0076F8] hover:opacity-75 transition-opacity"
        >
          <X size={14} />
        </button>
      )}

      {/* Dropdown 1: Kosong tetap berguna (Terakhir Dicari + Populer) */}
      {showEmptyGuide && (
        <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 bg-white rounded-2xl border border-surface-border shadow-[0_14px_34px_-10px_rgba(15,23,42,0.18)] overflow-hidden">
          {recent.length > 0 && (
            <div className="p-2 border-b border-slate-100">
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Terakhir Dicari
              </div>
              {recent.map((term, idx) => (
                <div
                  key={term}
                  className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
                    activeIdx === idx ? 'bg-[#EAF4FF] text-[#0076F8]' : 'hover:bg-slate-50 text-ink-primary'
                  }`}
                  onClick={() => commitSearch(term)}
                >
                  <span className="flex items-center gap-2 min-w-0 truncate font-medium">
                    <Clock size={13} className="text-[#0076F8] shrink-0" />
                    <span className="truncate">{term}</span>
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setRecent(removeRecentSearch(scope, term));
                    }}
                    className="p-0.5 text-slate-400 hover:text-[#0076F8]"
                    aria-label={`Hapus ${term}`}
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {popular.length > 0 && (
            <div className="p-2.5">
              <div className="px-1 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Pencarian Populer
              </div>
              <div className="flex flex-wrap gap-1.5">
                {popular.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => commitSearch(chip)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EAF4FF] hover:bg-blue-100 text-[#0076F8] text-[11px] font-semibold transition-colors"
                  >
                    <Search size={11} />
                    <span>{chip}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Dropdown 2: Live Suggestion + Highlight + Koreksi Typo */}
      {(showLiveList || showNoMatchHint) && (
        <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 bg-white rounded-2xl border border-surface-border shadow-[0_14px_34px_-10px_rgba(15,23,42,0.18)] overflow-hidden">
          {didYouMean && (
            <button
              type="button"
              onClick={() => commitSearch(didYouMean)}
              className="w-full px-3 py-2 bg-[#EAF4FF]/70 hover:bg-[#EAF4FF] border-b border-blue-100 flex items-center gap-2 text-left text-xs transition-colors"
            >
              <Sparkles size={13} className="text-[#0076F8] shrink-0" />
              <span className="text-ink-secondary">
                Maksud kamu:{' '}
                <strong className="text-[#0076F8] font-bold underline decoration-blue-300">
                  {didYouMean}
                </strong>
                ?
              </span>
            </button>
          )}

          {suggestions.length > 0 ? (
            <div className="p-1.5 max-h-64 overflow-y-auto">
              {suggestions.slice(0, 6).map((item, idx) => (
                <button
                  key={`${item.label}-${idx}`}
                  type="button"
                  onClick={() => commitSearch(item.value ?? item.label, item.onSelect)}
                  className={`w-full text-left px-2.5 py-2 rounded-xl flex items-center gap-2.5 transition-colors ${
                    activeIdx === idx ? 'bg-[#EAF4FF]' : 'hover:bg-slate-50'
                  }`}
                >
                  <Search size={13} className="text-[#0076F8] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-ink-primary truncate">
                      {splitHighlightSegments(item.label, trimmed).map((seg, sIdx) =>
                        seg.match ? (
                          <strong key={sIdx} className="font-bold text-[#0076F8]">
                            {seg.text}
                          </strong>
                        ) : (
                          <span key={sIdx}>{seg.text}</span>
                        )
                      )}
                    </div>
                    {item.sublabel && (
                      <div className="text-[10.5px] text-ink-muted truncate">{item.sublabel}</div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="p-3.5 text-center space-y-2.5">
              <p className="text-xs text-ink-secondary font-medium">
                Belum ada yang cocok untuk <strong className="text-ink-primary">&ldquo;{trimmed}&rdquo;</strong>. Coba ini:
              </p>
              <div className="flex flex-wrap justify-center gap-1.5">
                {popular.slice(0, 4).map((alt) => (
                  <button
                    key={alt}
                    type="button"
                    onClick={() => commitSearch(alt)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EAF4FF] hover:bg-blue-100 text-[#0076F8] text-[11px] font-semibold transition-colors"
                  >
                    <Search size={11} />
                    <span>{alt}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
