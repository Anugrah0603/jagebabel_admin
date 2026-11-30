'use client';

import React from 'react';
import { AlertCircle } from 'lucide-react';
import { ModalPortal } from './ModalPortal';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isDestructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  description,
  confirmLabel = 'Konfirmasi',
  cancelLabel = 'Batal',
  isDestructive = true,
  onConfirm,
  onCancel
}) => {
  if (!isOpen) return null;

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
        <div 
          className="w-full max-w-md bg-white rounded-card p-6 shadow-dropdown border border-surface-border transform transition-all animate-scaleUp"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start gap-4 mb-4">
            <div className={`p-2.5 rounded-xl shrink-0 ${isDestructive ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-primary'}`}>
              <AlertCircle size={22} />
            </div>
            <div>
              <h3 className="text-base font-semibold text-ink-primary mb-1">{title}</h3>
              <p className="text-xs text-ink-secondary leading-relaxed">{description}</p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 mt-6 pt-3 border-t border-surface-border">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-xs font-medium text-ink-secondary hover:text-ink-primary hover:bg-slate-100 rounded-btn transition-colors"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className={`px-4 py-2 text-xs font-semibold rounded-btn transition-colors shadow-sm ${
                isDestructive 
                  ? 'bg-red-600 hover:bg-red-700 text-white' 
                  : 'btn-primary-gradient'
              }`}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
