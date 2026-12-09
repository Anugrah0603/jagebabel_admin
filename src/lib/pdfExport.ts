import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Report } from '@/types';
import { CATEGORY_CONFIG, REGIONS, STATUS_CONFIG, matchRegion } from '@/lib/constants';
import { getCurrentAdminSession } from '@/lib/donationUtils';

interface ExportReportPdfOptions {
  reports: Report[];
  filterSummary?: string;
}

function formatDateId(date: Date): string {
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function formatShortDateId(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

let cachedLogoDataUrl: string | null = null;

async function loadBrandLogoDataUrl(): Promise<string | null> {
  if (cachedLogoDataUrl) return cachedLogoDataUrl;
  if (typeof window === 'undefined') return null;
  try {
    const resp = await fetch('/assets/jagebabel-app-icon.png');
    if (!resp.ok) return null;
    const blob = await resp.blob();
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    if (dataUrl) cachedLogoDataUrl = dataUrl;
    return dataUrl;
  } catch {
    return null;
  }
}

function drawAppHeader(
  doc: jsPDF,
  pageWidth: number,
  isFirstPage: boolean,
  logoDataUrl: string | null
) {
  // Logo resmi JageBabel (sama persis dengan Web Admin BrandLogo)
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, 'PNG', 14, 11, 10.5, 10.5);
  } else {
    doc.setFillColor(0, 118, 248);
    doc.roundedRect(14, 11.5, 9.5, 9.5, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.text('JB', 18.75, 17.5, { align: 'center' });
  }

  // Wordmark JAGE (navy) + BABEL (biru primer) persis BrandLogo.tsx
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(27, 42, 78); // #1B2A4E navy
  doc.text('JAGE', 27, 16);
  const jageWidth = doc.getTextWidth('JAGE');
  doc.setTextColor(0, 118, 248); // #0076F8 primary blue
  doc.text('BABEL', 27 + jageWidth, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Platform Monitoring & Pelaporan Lingkungan Kepulauan Bangka Belitung',
    27,
    20.4
  );

  // Badge kanan atas: Dokumen Aplikasi
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(191, 219, 254);
  doc.setLineWidth(0.3);
  doc.roundedRect(pageWidth - 58, 12.2, 44, 7.5, 1.8, 1.8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(0, 118, 248);
  doc.text('DOKUMEN RESMI APLIKASI', pageWidth - 36, 17, { align: 'center' });

  // Garis aksen biru aplikasi
  doc.setDrawColor(0, 118, 248);
  doc.setLineWidth(0.7);
  doc.line(14, 24.5, pageWidth - 14, 24.5);

  if (isFirstPage) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      'REKAPITULASI LAPORAN PENGADUAN LINGKUNGAN',
      pageWidth / 2,
      32.5,
      { align: 'center' }
    );
  }
}

function drawAppFooter(
  doc: jsPDF,
  pageWidth: number,
  pageHeight: number,
  pageNumber: number,
  totalPages: number,
  printDate: string
) {
  const y = pageHeight - 10;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(14, y - 4, pageWidth - 14, y - 4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `© ${new Date().getFullYear()} JageBabel App  •  Dokumen Digital Aplikasi  •  Dicetak ${printDate}`,
    14,
    y
  );
  doc.text(`Halaman ${pageNumber} dari ${totalPages}`, pageWidth - 14, y, {
    align: 'right',
  });
}

/**
 * Export Rekapitulasi Laporan Pengaduan dalam format PDF Resmi (Kop Header + Footer)
 * Selaras dengan template PDF resmi pada Aplikasi Mobile JageBabel.
 */
export async function exportReportsRecapPdf({
  reports,
  filterSummary,
}: ExportReportPdfOptions): Promise<void> {
  const logoDataUrl = await loadBrandLogoDataUrl();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const now = new Date();
  const printDate = formatDateId(now);
  const currentAdmin = getCurrentAdminSession();

  // Hitung statistik KPI
  const total = reports.length;
  const selesai = reports.filter((r) => r.status === 'sudah_ditangani').length;
  const proses = reports.filter((r) => r.status === 'sedang_ditangani').length;
  const menunggu = reports.filter((r) => r.status === 'belum_ditangani').length;
  const rate = total > 0 ? ((selesai / total) * 100).toFixed(1) : '0.0';

  // Header Aplikasi Halaman 1
  drawAppHeader(doc, pageWidth, true, logoDataUrl);

  // Subjudul periode / filter & akun pencetak
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  const subtitle = filterSummary
    ? `Filter: ${filterSummary}  •  Dicetak oleh: ${currentAdmin.name} (${printDate})`
    : `Periode Rekapitulasi Tahun ${now.getFullYear()}  •  Dicetak oleh: ${currentAdmin.name} (${printDate})`;
  doc.text(subtitle, pageWidth / 2, 37.5, { align: 'center' });

  // Kotak Ringkasan KPI (5 kolom)
  const kpiY = 42;
  const kpiH = 16;
  const kpiW = pageWidth - 28;
  const colW = kpiW / 5;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, kpiY, kpiW, kpiH, 2.5, 2.5, 'FD');

  const kpis = [
    { label: 'Total Laporan', value: String(total), color: [15, 23, 42] as [number, number, number] },
    { label: 'Menunggu', value: String(menunggu), color: [3, 105, 161] as [number, number, number] },
    { label: 'Diproses', value: String(proses), color: [180, 83, 9] as [number, number, number] },
    { label: 'Selesai', value: String(selesai), color: [21, 128, 61] as [number, number, number] },
    { label: 'Penyelesaian', value: `${rate}%`, color: [0, 118, 248] as [number, number, number] },
  ];

  kpis.forEach((item, idx) => {
    const xCenter = 14 + colW * idx + colW / 2;
    if (idx > 0) {
      doc.setDrawColor(226, 232, 240);
      doc.line(14 + colW * idx, kpiY + 2.5, 14 + colW * idx, kpiY + kpiH - 2.5);
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(item.label, xCenter, kpiY + 5.6, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(item.color[0], item.color[1], item.color[2]);
    doc.text(item.value, xCenter, kpiY + 12.6, { align: 'center' });
  });

  // Tabel Ringkas Distribusi 7 Wilayah Babel
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(0, 118, 248);
  doc.text('DISTRIBUSI LAPORAN PER WILAYAH', 14, 65);

  const regionRows = REGIONS.map((reg) => {
    const matched = reports.filter((r) => matchRegion(r.region, reg));
    const regDone = matched.filter((r) => r.status === 'sudah_ditangani').length;
    const regProc = matched.filter((r) => r.status === 'sedang_ditangani').length;
    const regWait = matched.filter((r) => r.status === 'belum_ditangani').length;
    return [reg, String(matched.length), String(regWait), String(regProc), String(regDone)];
  });

  autoTable(doc, {
    startY: 67,
    margin: { left: 14, right: 14, top: 30, bottom: 18 },
    head: [['Wilayah Kabupaten / Kota', 'Total', 'Menunggu', 'Diproses', 'Selesai']],
    body: regionRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 2,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [13, 71, 161],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
    },
    columnStyles: {
      0: { halign: 'left', cellWidth: 82 },
      1: { halign: 'center' },
      2: { halign: 'center' },
      3: { halign: 'center' },
      4: { halign: 'center' },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  const afterRegionY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 126;

  // Tabel Rincian Daftar Pengaduan
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(0, 118, 248);
  doc.text('RINCIAN DAFTAR PENGADUAN & TINDAK LANJUT', 14, afterRegionY + 7);

  const detailRows = reports.map((r, idx) => [
    String(idx + 1),
    r.report_code || '-',
    formatShortDateId(r.created_at),
    `${r.title}\n${r.location}`,
    CATEGORY_CONFIG[r.category]?.label || r.category,
    r.region || '-',
    r.is_anonymous ? 'Warga Babel (Anonim)' : (r.reporter_name || '-'),
    STATUS_CONFIG[r.status]?.label || r.status,
  ]);

  autoTable(doc, {
    startY: afterRegionY + 9,
    margin: { left: 14, right: 14, top: 30, bottom: 18 },
    head: [['No', 'Kode Tiket', 'Tanggal', 'Judul & Lokasi', 'Kategori', 'Wilayah', 'Pelapor', 'Status']],
    body: detailRows.length > 0 ? detailRows : [['-', '-', '-', 'Tidak ada data laporan pada filter aktif', '-', '-', '-', '-']],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7,
      cellPadding: 2,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      valign: 'top',
    },
    headStyles: {
      fillColor: [13, 71, 161],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 22 },
      2: { cellWidth: 19 },
      3: { cellWidth: 46 },
      4: { cellWidth: 22 },
      5: { cellWidth: 23 },
      6: { cellWidth: 23 },
      7: { cellWidth: 19, halign: 'center' },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  // Bagian Catatan Dokumen & Cap Digital Aplikasi JageBabel
  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 180;
  let sigY = finalY + 10;
  if (sigY + 26 > pageHeight - 16) {
    doc.addPage();
    sigY = 34;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(30, 41, 59);
  doc.text('Catatan Dokumen Aplikasi:', 14, sigY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    '1. Dokumen ini diterbitkan secara otomatis oleh sistem aplikasi JageBabel.',
    14,
    sigY + 4.5
  );
  doc.text(
    '2. Data laporan tercatat secara real-time beserta koordinat lokasi terverifikasi sistem.',
    14,
    sigY + 8.5
  );
  doc.text(
    '3. Identitas pelapor anonim disamarkan demi menjaga privasi pengguna aplikasi.',
    14,
    sigY + 12.5
  );

  // Cap Digital Aplikasi (kanan)
  const stampW = 62;
  const stampH = 20;
  const stampX = pageWidth - 14 - stampW;
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(0, 118, 248);
  doc.setLineWidth(0.5);
  doc.roundedRect(stampX, sigY - 2, stampW, stampH, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(0, 118, 248);
  doc.text('TERVERIFIKASI SISTEM JAGEBABEL', stampX + stampW / 2, sigY + 3.8, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(51, 65, 85);
  doc.text(`Dicetak: ${printDate}`, stampX + stampW / 2, sigY + 8.4, { align: 'center' });
  doc.text(`Operator: ${currentAdmin.name}`, stampX + stampW / 2, sigY + 12.2, { align: 'center' });
  doc.setFontSize(6.2);
  doc.setTextColor(100, 116, 139);
  doc.text(`Hak Cipta © ${now.getFullYear()} JageBabel App`, stampX + stampW / 2, sigY + 15.8, { align: 'center' });

  // Terapkan Header (halaman 2+) & Footer Aplikasi di SEMUA halaman
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    if (p > 1) {
      drawAppHeader(doc, pageWidth, false, logoDataUrl);
    }
    drawAppFooter(doc, pageWidth, pageHeight, p, totalPages, printDate);
  }

  const fileName = `Rekap_Laporan_JageBabel_${now.toISOString().slice(0, 10)}.pdf`;
  doc.save(fileName);
}
