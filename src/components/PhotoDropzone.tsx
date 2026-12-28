'use client';

import React, { useRef, useState } from 'react';
import { Upload, Image as ImageIcon, Loader2, X, CheckCircle2, Link2 } from '@/components/icons';
import { createClient } from '@/lib/supabase/client';
import { getSafeImageUrl } from '@/lib/constants';

interface PhotoDropzoneProps {
  value: string;
  onChange: (url: string) => void;
  bucket?: 'campaign-covers' | 'report-photos' | 'news-covers';
  folder?: string;
  label?: string;
  hint?: string;
  defaultFallback?: string;
  compact?: boolean;
}

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const PhotoDropzone: React.FC<PhotoDropzoneProps> = ({
  value,
  onChange,
  bucket = 'campaign-covers',
  folder = 'transparency',
  label,
  hint = 'Tarik & lepas foto ke sini, atau klik untuk pilih file (JPG, PNG, WEBP · maks. 5 MB)',
  defaultFallback = '/assets/placeholder.svg',
  compact = false,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);

  const processFile = async (file: File) => {
    setErrorMsg('');

    if (!file.type.startsWith('image/')) {
      setErrorMsg('File harus berupa gambar (JPG, PNG, atau WEBP).');
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setErrorMsg('Ukuran foto maksimal 5 MB.');
      return;
    }

    setIsUploading(true);
    try {
      const supabase = createClient();
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
      const safeName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const filePath = `${folder}/${safeName}`;

      const { error } = await supabase.storage
        .from(bucket)
        .upload(filePath, file, { cacheControl: '3600', upsert: true });

      if (error) throw error;

      const { data: publicData } = supabase.storage.from(bucket).getPublicUrl(filePath);
      if (publicData?.publicUrl) {
        onChange(publicData.publicUrl);
        setUploadedFileName(file.name);
        return;
      }
      throw new Error('Public URL kosong');
    } catch (err) {
      console.warn('[PhotoDropzone] Fallback DataURL:', err);
      await new Promise<void>((resolve) => {
        const reader = new FileReader();
        reader.onload = (evt) => {
          const res = evt.target?.result;
          if (typeof res === 'string' && res) {
            onChange(res);
            setUploadedFileName(file.name);
          } else {
            setErrorMsg('Gagal membaca file gambar.');
          }
          resolve();
        };
        reader.onerror = () => {
          setErrorMsg('Gagal membaca file gambar.');
          resolve();
        };
        reader.readAsDataURL(file);
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await processFile(file);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await processFile(file);
    }
    e.target.value = '';
  };

  const hasCustomImage = Boolean(value && value.trim().length > 0);
  const previewSrc = getSafeImageUrl(value, defaultFallback);

  return (
    <div className="space-y-1.5">
      {label && (
        <div className="flex items-center justify-between gap-2">
          <label className="block text-[11px] font-semibold text-ink-secondary">
            {label}
          </label>
          <button
            type="button"
            onClick={() => setShowUrlInput((prev) => !prev)}
            className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-primary hover:underline"
          >
            <Link2 size={11} />
            <span>{showUrlInput ? 'Sembunyikan URL' : 'Atau isi URL'}</span>
          </button>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={handleFileChange}
        className="hidden"
      />

      <div
        role="button"
        tabIndex={0}
        onClick={() => !isUploading && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isUploading) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragEnter={handleDragOver}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative rounded-xl border-2 border-dashed transition-all cursor-pointer select-none ${
          compact ? 'p-3' : 'p-3.5'
        } ${
          isDragging
            ? 'border-[#0076F8] bg-blue-50/80 ring-2 ring-blue-200/70'
            : 'border-slate-300 bg-white hover:border-[#0076F8]/70 hover:bg-blue-50/30'
        }`}
      >
        {isUploading ? (
          <div className="flex items-center justify-center gap-2.5 py-4 text-xs font-semibold text-primary">
            <Loader2 size={18} className="animate-spin" />
            <span>Mengunggah foto ke Supabase Storage...</span>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            {/* Preview Thumbnail */}
            <div className="relative w-16 h-14 rounded-lg overflow-hidden border border-surface-border bg-slate-100 shrink-0 flex items-center justify-center">
              {hasCustomImage ? (
                <img
                  src={previewSrc}
                  alt="Pratinjau foto"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = defaultFallback;
                  }}
                />
              ) : (
                <ImageIcon size={20} className="text-[#0076F8]" />
              )}
            </div>

            {/* Drop Instructions */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-ink-primary">
                <Upload size={13} className="text-[#0076F8] shrink-0" />
                <span className="truncate">
                  {isDragging
                    ? 'Lepaskan foto di sini...'
                    : uploadedFileName
                    ? uploadedFileName
                    : 'Tarik & lepas foto atau klik untuk unggah'}
                </span>
              </div>
              <p className="text-[10.5px] text-ink-muted leading-snug mt-0.5 line-clamp-2">
                {uploadedFileName ? (
                  <span className="inline-flex items-center gap-1 text-primary font-semibold">
                    <CheckCircle2 size={11} /> Foto siap disimpan · klik atau drop ulang untuk mengganti
                  </span>
                ) : (
                  hint
                )}
              </p>
            </div>

            {uploadedFileName && (
              <button
                type="button"
                aria-label="Hapus foto yang diunggah"
                title="Reset foto"
                onClick={(e) => {
                  e.stopPropagation();
                  setUploadedFileName('');
                  onChange(defaultFallback);
                }}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
              >
                <X size={14} />
              </button>
            )}
          </div>
        )}
      </div>

      {showUrlInput && (
        <input
          type="text"
          value={value}
          onChange={(e) => {
            setUploadedFileName('');
            onChange(e.target.value);
          }}
          placeholder="https://... atau /assets/placeholder.svg"
          className="w-full h-8 px-2.5 rounded-btn border border-surface-border bg-white text-xs text-ink-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
      )}

      {errorMsg && (
        <p className="text-[11px] font-semibold text-red-600">{errorMsg}</p>
      )}
    </div>
  );
};
