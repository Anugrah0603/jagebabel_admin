'use client';

import React from 'react';

export interface AppIconProps {
  size?: number | string;
  color?: string;
  className?: string;
  strokeWidth?: number;
  filled?: boolean;
  style?: React.CSSProperties;
  'aria-hidden'?: boolean;
}

/**
 * Komponen ikon Material Symbols Rounded — identik dengan Flutter Material Icons
 * (Icons.*_rounded / Icons.*_outlined) pada aplikasi mobile JageBabel.
 */
export const MaterialIcon: React.FC<AppIconProps & { name: string }> = ({
  name,
  size = 18,
  color,
  className = '',
  filled = false,
  style,
  'aria-hidden': ariaHidden = true,
}) => {
  const px = typeof size === 'number' ? `${size}px` : size;
  const numericSize = typeof size === 'number' ? size : parseFloat(size) || 18;
  // Sedikit kompensasi skala Material font (+1.5px) agar ukuran visual pas dengan kotak Lucide sebelumnya
  const fontPx = `${Math.round((numericSize + 1.5) * 10) / 10}px`;

  return (
    <span
      aria-hidden={ariaHidden}
      className={`material-symbols-rounded${filled ? ' material-filled' : ''}${className ? ` ${className}` : ''}`}
      style={{
        fontSize: fontPx,
        width: px,
        height: px,
        color: color,
        ...style,
      }}
    >
      {name}
    </span>
  );
};

function makeMaterialIcon(glyph: string, defaultFilled = false) {
  const Comp: React.FC<AppIconProps> = (props) => (
    <MaterialIcon
      name={glyph}
      filled={props.filled ?? defaultFilled}
      {...props}
    />
  );
  Comp.displayName = `MaterialIcon(${glyph})`;
  return Comp;
}

// ============================================================================
// 1:1 MAPPING DARI FLUTTER MATERIAL ICONS (JageBabel Mobile -> Web Admin)
// ============================================================================

// Kategori Lingkungan (identik 1:1 dengan map_screen.dart & report_screen.dart)
// Trash2 memakai path resmi Material Icons `delete_outline_rounded` (badan bersih tanpa garis vertikal)
export const Trash2: React.FC<AppIconProps> = ({
  size = 18,
  color = 'currentColor',
  className = '',
  style,
  'aria-hidden': ariaHidden = true,
}) => (
  <svg
    aria-hidden={ariaHidden}
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={color}
    className={`shrink-0 inline-block ${className}`}
    style={style}
  >
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V9c0-1.1-.9-2-2-2H8c-1.1 0-2 .9-2 2v10zm3-10h6c.55 0 1 .45 1 1v8c0 .55-.45 1-1 1H9c-.55 0-1-.45-1-1v-8c0-.55.45-1 1-1zm6.5-5l-.71-.71c-.18-.18-.44-.29-.7-.29H9.91c-.26 0-.52.11-.7.29L8.5 4H6c-.55 0-1 .45-1 1s.45 1 1 1h12c.55 0 1-.45 1-1s-.45-1-1-1h-2.5z"
    />
  </svg>
);
export const FlaskConical = makeMaterialIcon('science');
export const Droplet = makeMaterialIcon('water_drop');
export const Wind = makeMaterialIcon('air');
export const Trees = makeMaterialIcon('forest');
export const Leaf = makeMaterialIcon('eco');
// Mountain memakai `terrain` filled (identik 1:1 dengan Icons.terrain_rounded di APK)
export const Mountain = makeMaterialIcon('terrain', true);
export const Waves = makeMaterialIcon('waves');
export const AlertCircle = makeMaterialIcon('error');
export const Flame = makeMaterialIcon('local_fire_department', true);

// Status Laporan (identik 1:1 dengan ReportStatusPill di APK)
export const Radio = makeMaterialIcon('radar');
export const Wrench = makeMaterialIcon('engineering');
export const CheckCircle2 = makeMaterialIcon('verified');

// Pencarian, Filter & Notifikasi
export const Search = makeMaterialIcon('search');
export const Filter = makeMaterialIcon('filter_alt');
export const Bell = makeMaterialIcon('notifications');
export const BellRing = makeMaterialIcon('notifications_active');

// Navigasi & Menu Utama
export const LayoutDashboard = makeMaterialIcon('grid_view');
export const FileText = makeMaterialIcon('description');
export const Map = makeMaterialIcon('map');
export const HeartHandshake = makeMaterialIcon('volunteer_activism');
export const Newspaper = makeMaterialIcon('newspaper');
export const Megaphone = makeMaterialIcon('campaign');
export const MessageSquareText = makeMaterialIcon('chat');
export const Users = makeMaterialIcon('group');
export const User = makeMaterialIcon('person');
export const UserCheck = makeMaterialIcon('how_to_reg');
export const Settings = makeMaterialIcon('settings');
export const LogOut = makeMaterialIcon('logout');
export const PanelLeftClose = makeMaterialIcon('left_panel_close');
export const Menu = makeMaterialIcon('menu');

// Peta, GPS & Rute
export const MapPin = makeMaterialIcon('location_on');
export const LocateFixed = makeMaterialIcon('my_location');
export const Compass = makeMaterialIcon('explore');
export const Layers = makeMaterialIcon('layers');
export const Satellite = makeMaterialIcon('satellite_alt');
export const Navigation = makeMaterialIcon('directions');
export const Car = makeMaterialIcon('directions_car');
export const Bike = makeMaterialIcon('two_wheeler');

// Arah & Kontrol UI
export const X = makeMaterialIcon('close');
export const Plus = makeMaterialIcon('add');
export const ArrowLeft = makeMaterialIcon('arrow_back_ios_new');
export const ArrowRight = makeMaterialIcon('arrow_forward');
export const ArrowUpRight = makeMaterialIcon('north_east');
export const ChevronLeft = makeMaterialIcon('chevron_left');
export const ChevronRight = makeMaterialIcon('chevron_right');
export const ChevronDown = makeMaterialIcon('keyboard_arrow_down');
export const ExternalLink = makeMaterialIcon('open_in_new');

// Aksi, Form & Dokumen
export const Check = makeMaterialIcon('check');
export const CheckCheck = makeMaterialIcon('done_all');
export const Send = makeMaterialIcon('send');
export const Download = makeMaterialIcon('download');
export const Upload = makeMaterialIcon('upload');
export const Save = makeMaterialIcon('save');
export const Eye = makeMaterialIcon('visibility');
export const Edit3 = makeMaterialIcon('edit');
export const Pencil = makeMaterialIcon('edit');
export const FileEdit = makeMaterialIcon('edit_document');
export const FileCheck2 = makeMaterialIcon('task');
export const FileWarning = makeMaterialIcon('report');
export const Archive = makeMaterialIcon('inventory_2');
export const RefreshCw = makeMaterialIcon('sync');
export const RotateCcw = makeMaterialIcon('history');
export const Loader2 = makeMaterialIcon('progress_activity');
export const Link2 = makeMaterialIcon('link');
export const Image = makeMaterialIcon('image');

// Meta, Akun, Keamanan & AI
export const Calendar = makeMaterialIcon('calendar_month');
export const Clock = makeMaterialIcon('schedule');
export const TimerOff = makeMaterialIcon('timer_off');
export const Phone = makeMaterialIcon('smartphone');
export const Smartphone = makeMaterialIcon('smartphone');
export const Mail = makeMaterialIcon('mail');
export const Lock = makeMaterialIcon('lock');
export const ShieldCheck = makeMaterialIcon('verified_user');
export const ShieldAlert = makeMaterialIcon('gpp_maybe');
export const Info = makeMaterialIcon('info');
export const AlertTriangle = makeMaterialIcon('warning');
export const Sparkles = makeMaterialIcon('auto_awesome');
export const Bot = makeMaterialIcon('smart_toy');
export const ThumbsUp = makeMaterialIcon('thumb_up');
export const Receipt = makeMaterialIcon('receipt_long');
export const Wallet = makeMaterialIcon('account_balance_wallet');
export const Building2 = makeMaterialIcon('apartment');
export const Globe = makeMaterialIcon('public');
export const Database = makeMaterialIcon('database');
export const Activity = makeMaterialIcon('monitoring');
export const TrendingUp = makeMaterialIcon('trending_up');
export const Workflow = makeMaterialIcon('account_tree');
