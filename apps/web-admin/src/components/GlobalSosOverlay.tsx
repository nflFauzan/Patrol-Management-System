'use client';

import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '@/lib/api';
import { PanicAlertModal } from './PanicAlertModal';
import { startSiren, stopSiren, unlockSirenAudio } from '../lib/sirenAudio';

interface GlobalSosOverlayProps {
  activeSosAlert: any | null;
  setActiveSosAlert: (alert: any | null) => void;
  isSirenMuted: boolean;
}

export const GlobalSosOverlay: React.FC<GlobalSosOverlayProps> = ({
  activeSosAlert,
  setActiveSosAlert,
  isSirenMuted,
}) => {
  const [dismissedId, setDismissedId] = useState<string | null>(null);

  // Unlock browser AudioContext on first user interaction anywhere in Web Admin
  useEffect(() => {
    const onInteract = () => {
      unlockSirenAudio();
    };
    window.addEventListener('pointerdown', onInteract, { once: true });
    return () => window.removeEventListener('pointerdown', onInteract);
  }, []);

  // Control continuous siren playback
  useEffect(() => {
    if (activeSosAlert && !isSirenMuted && dismissedId !== activeSosAlert.id) {
      startSiren();
    } else {
      stopSiren();
    }
    return () => stopSiren();
  }, [activeSosAlert, isSirenMuted, dismissedId]);

  // Reset dismissedId when a new alert arrives
  useEffect(() => {
    if (activeSosAlert?.id && activeSosAlert.id !== dismissedId) {
      setDismissedId(null);
    }
  }, [activeSosAlert?.id]);

  if (!activeSosAlert || dismissedId === activeSosAlert.id) return null;

  const timeWib = activeSosAlert.triggeredAt
    ? new Date(activeSosAlert.triggeredAt).toLocaleTimeString('id-ID', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta',
      }) + ' WIB'
    : 'Baru saja';

  const handleAcknowledge = async () => {
    stopSiren();
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('patrol_auth_token') || '' : '';
      if (token && activeSosAlert.id) {
        await axios.post(
          `${API_BASE_URL}/sos/${activeSosAlert.id}/acknowledge`,
          {},
          { headers: { Authorization: `Bearer ${token}` } },
        );
      }
    } catch {
      // Best-effort acknowledge
    } finally {
      setActiveSosAlert(null);
    }
  };

  return (
    <PanicAlertModal
      isOpen={true}
      onClose={() => {
        stopSiren();
        setDismissedId(activeSosAlert.id);
      }}
      onAcknowledge={handleAcknowledge}
      areaName={activeSosAlert.siteName || 'Area Fasilitas'}
      timeString={timeWib}
      reporterName={activeSosAlert.officerName || 'Petugas Lapangan'}
      coords={
        activeSosAlert.latitude !== undefined && activeSosAlert.longitude !== undefined
          ? `${Number(activeSosAlert.latitude).toFixed(6)}, ${Number(activeSosAlert.longitude).toFixed(6)}`
          : undefined
      }
    />
  );
};
