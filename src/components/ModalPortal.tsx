'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

interface ModalPortalProps {
  children: React.ReactNode;
}

/**
 * ModalPortal: Merender jendela modal langsung di document.body.
 * Menghindari modal terkurung di dalam container <main> atau terpengaruh CSS transform/stacking context,
 * sehingga backdrop blur dipastikan 100% full menutupi seluruh layar (termasuk Sidebar dan TopHeader).
 */
export const ModalPortal: React.FC<ModalPortalProps> = ({ children }) => {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  if (!mounted || typeof document === 'undefined') return null;

  return createPortal(children, document.body);
};
