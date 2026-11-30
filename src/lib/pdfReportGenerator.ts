import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Report } from '@/types';
import { CATEGORY_CONFIG, STATUS_CONFIG } from '@/lib/constants';

interface GeneratePdfOptions {
  reports: Report[];
  selectedCategory?: string;
  selectedStatus?: string;
  selectedRegion?: string;
}

/**
 * Mengonversi gambar URL menjadi Base64 Data URL di browser.
 */
async function getBase64ImageFromUrl(imageUrl: string): Promise<string | null> {
  try {
    const response = await fetch(imageUrl);
    const blob = await response.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/**
 * Menghasilkan Dokumen PDF Rekapitulasi Laporan JageBabel
 * - Desain Kop & Header elegan bernuansa resmi
 * - Ikon Logo JageBabel
 * - Kartu Ringkasan Statistik KPI
 * - Tabel Data Otomatis & Rapi
 * - Footer penomoran halaman
 * - Otomatis download file .pdf dan membuka tab pratinjau di browser.
 */
export async function generateReportSummaryPdf({
  reports,
  selectedCategory = 'all',
  selectedStatus = 'all',
  selectedRegion = 'all'
}: GeneratePdfOptions): Promise<void> {
  // 1. Inisialisasi jsPDF Landscape A4 (297mm x 210mm)
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 210mm

  // 2. Garis Aksen Gradien / Strip Warna Atas (Biru Primer JageBabel)
  doc.setFillColor(0, 118, 248); // #0076F8
  doc.rect(0, 0, pageWidth, 3.5, 'F');
  doc.setFillColor(2, 208, 248); // #02D0F8 Accent
  doc.rect(0, 3.5, pageWidth, 0.8, 'F');

  // 3. Ikon Logo JageBabel
  const logoBase64 = await getBase64ImageFromUrl('/assets/jagebabel-app-icon.png');
  if (logoBase64) {
    try {
      doc.addImage(logoBase64, 'PNG', 14, 8, 16, 16);
    } catch (e) {
      console.warn('[PDF Generator] Logo rendering fallback:', e);
    }
  }

  // 4. Header Identitas Portal JageBabel
  const headerLeftX = logoBase64 ? 33 : 14;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(20, 33, 61); // Navy #14213D
  doc.text('JageBabel', headerLeftX, 14);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(0, 118, 248); // Primary Blue
  doc.text('SISTEM PENGAWASAN & PEMULIHAN KERUSAKAN LINGKUNGAN HIDUP', headerLeftX, 19);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139); // Slate-500
  doc.text('Provinsi Kepulauan Bangka Belitung — Dokumen Resmi Rekapitulasi Data Pengaduan', headerLeftX, 23.5);

  // 5. Kotak Informasi Dokumen (Kanan Atas)
  const infoBoxWidth = 82;
  const infoBoxX = pageWidth - 14 - infoBoxWidth;
  const printDateStr = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }) + ' WIB';

  doc.setFillColor(248, 250, 252); // #F8FAFC
  doc.setDrawColor(226, 232, 240); // #E2E8F0
  doc.roundedRect(infoBoxX, 8, infoBoxWidth, 16.5, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  doc.text('DOKUMEN RESMI DISPOSISI & PENGAWASAN', infoBoxX + 3, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text(`Tanggal Cetak : ${printDateStr}`, infoBoxX + 3, 16);
  doc.text(`Filter Aktif   : Wilayah (${selectedRegion === 'all' ? 'Semua' : selectedRegion}) | Kat (${selectedCategory === 'all' ? 'Semua' : selectedCategory})`, infoBoxX + 3, 20);

  // 6. Garis Pemisah Tipis
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(14, 27, pageWidth - 14, 27);

  // 7. Mini KPI Summary Cards (Total, Menunggu, Diproses, Selesai)
  const totalCount = reports.length;
  const pendingCount = reports.filter(r => r.status === 'belum_ditangani').length;
  const processingCount = reports.filter(r => r.status === 'sedang_ditangani').length;
  const completedCount = reports.filter(r => r.status === 'sudah_ditangani').length;

  const kpis = [
    { label: 'TOTAL PENGADUAN', count: String(totalCount), color: [15, 23, 42] },
    { label: 'MENUNGGU VERIFIKASI', count: String(pendingCount), color: [220, 38, 38] },
    { label: 'SEDANG DITANGANI LAPANGAN', count: String(processingCount), color: [2, 132, 199] },
    { label: 'SELESAI DIPULIHKAN', count: String(completedCount), color: [22, 163, 74] }
  ];

  const kpiWidth = (pageWidth - 28 - (kpis.length - 1) * 4) / kpis.length;
  kpis.forEach((k, idx) => {
    const kX = 14 + idx * (kpiWidth + 4);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(kX, 29, kpiWidth, 12, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(k.color[0], k.color[1], k.color[2]);
    doc.text(k.label, kX + 3, 33.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(k.count, kX + 3, 38.5);
  });

  // 8. Transformasi Data Tabel
  const tableData = reports.map((r, index) => {
    const catLabel = CATEGORY_CONFIG[r.category]?.label || r.category;
    const statusLabel = STATUS_CONFIG[r.status]?.label || r.status;
    const stageNum = r.current_stage || (r.status === 'sudah_ditangani' ? 8 : r.status === 'sedang_ditangani' ? 6 : 1);
    const reporterDisplay = r.is_anonymous ? 'Warga Babel (Anonim)' : (r.reporter_name || 'Mode Tamu');
    const dateFormatted = new Date(r.created_at).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });

    return [
      String(index + 1),
      r.report_code,
      `${r.title}\nLokasi: ${r.location}`,
      catLabel,
      r.region,
      reporterDisplay,
      `${r.support_count ?? 0} Dukungan`,
      `${statusLabel}\n(Tahap ${stageNum}/8)`,
      dateFormatted
    ];
  });

  // 9. Generate Tabel Menggunakan autoTable
  autoTable(doc, {
    startY: 44,
    head: [[
      'NO',
      'KODE TIKET',
      'JUDUL KASUS & LOKASI KEJADIAN',
      'KATEGORI',
      'WILAYAH',
      'PELAPOR',
      'DUKUNGAN',
      'STATUS / TAHAP',
      'TGL MASUK'
    ]],
    body: tableData,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      valign: 'middle'
    },
    headStyles: {
      fillColor: [0, 118, 248], // Primary #0076F8
      textColor: [255, 255, 255],
      fontSize: 7.5,
      fontStyle: 'bold',
      halign: 'left'
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252] // Slate-50
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 }, // NO
      1: { fontStyle: 'bold', textColor: [0, 118, 248], cellWidth: 26 }, // KODE TIKET
      2: { cellWidth: 70 }, // JUDUL & LOKASI
      3: { cellWidth: 28 }, // KATEGORI
      4: { cellWidth: 32 }, // WILAYAH
      5: { cellWidth: 32 }, // PELAPOR
      6: { halign: 'center', fontStyle: 'bold', textColor: [225, 29, 72], cellWidth: 20 }, // DUKUNGAN
      7: { cellWidth: 32 }, // STATUS
      8: { halign: 'center', cellWidth: 20 }  // TANGGAL
    },
    margin: { left: 14, right: 14, bottom: 16 },
    didDrawPage: (data) => {
      // Running Footer di Setiap Halaman
      const footerY = pageHeight - 8;
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(14, footerY - 3, pageWidth - 14, footerY - 3);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(148, 163, 184); // Slate-400
      doc.text(
        'JageBabel Admin Portal • Sistem Pengawasan Terpadu & Restorasi Lingkungan Hidup Kepulauan Bangka Belitung',
        14,
        footerY
      );

      const pageStr = `Halaman ${data.pageNumber}`;
      doc.text(pageStr, pageWidth - 14 - doc.getTextWidth(pageStr), footerY);
    }
  });

  // 10. Otomatis Download & Buka Tab Pratinjau
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `Rekap_Laporan_JageBabel_${dateStamp}.pdf`;

  // A. Trigger Native Download
  doc.save(fileName);

  // B. Otomatis Buka File PDF di Tab Browser Baru
  try {
    const pdfBlob = doc.output('blob');
    const pdfBlobUrl = URL.createObjectURL(pdfBlob);
    window.open(pdfBlobUrl, '_blank');
  } catch (openErr) {
    console.warn('[PDF Generator] Open tab popup prevented:', openErr);
  }
}
