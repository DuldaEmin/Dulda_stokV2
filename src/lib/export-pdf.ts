
// @ts-nocheck
// The 'jspdf' and 'jspdf-autotable' libraries are not strongly typed in this environment.
// Using @ts-nocheck to bypass type-checking for this file.

import jsPDF from 'jspdf';
import 'jspdf-autotable';
import type { BoruStok, CubukStok, Proforma, Musteri, ProformaUrun, ProformaAyar } from './types';

// We need to extend the jsPDF type to include the autoTable method from the plugin
interface jsPDFWithAutoTable extends jsPDF {
  autoTable: (options: any) => jsPDF;
}

/**
 * Replaces Turkish characters with their closest Latin counterparts
 * to prevent encoding issues in jsPDF's standard fonts.
 * @param {string} text The input string.
 * @returns {string} The sanitized string.
 */
const sanitizeTurkishChars = (text: any): string => {
  if (typeof text !== 'string') {
    return String(text);
  }
  return text
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'I')
    .replace(/ş/g, 's')
    .replace(/Ş/g, 'S')
    .replace(/ğ/g, 'g')
    .replace(/Ğ/g, 'G')
    .replace(/ü/g, 'u')
    .replace(/Ü/g, 'U')
    .replace(/ö/g, 'o')
    .replace(/Ö/g, 'O')
    .replace(/ç/g, 'c')
    .replace(/Ç/g, 'C');
};


export const exportToPdf = (
  panel: 'boru' | 'cubuk',
  data: (BoruStok | CubukStok)[],
  onMessage: (msg: string) => void
) => {
  if (!data || data.length === 0) {
    onMessage(sanitizeTurkishChars("Dışa aktarılacak veri bulunamadı."));
    return;
  }

  const doc = new jsPDF() as jsPDFWithAutoTable;

  const title = panel === 'boru' ? 'Pleksi Boru Urun Listesi' : 'Pleksi Cubuk Urun Listesi';
  const fileName = panel === 'boru' ? 'Boru-Urun-Listesi.pdf' : 'Cubuk-Urun-Listesi.pdf';

  let tableColumn: string[] = [];
  let tableRows: any[][] = [];

  doc.setFont('helvetica');

  doc.setFontSize(18);
  doc.text(title, 14, 22);

  doc.setFontSize(11);
  doc.setTextColor(100);
  doc.text(sanitizeTurkishChars(`Oluşturma Tarihi: ${new Date().toLocaleDateString('tr-TR')}`), 14, 29);

  if (panel === 'boru') {
    tableColumn = [
      sanitizeTurkishChars('Çap (mm)'),
      sanitizeTurkishChars('Kalınlık'),
      sanitizeTurkishChars('Boy (mm)'),
      'Renk'
    ];
    tableRows = (data as BoruStok[]).map(item => [
      sanitizeTurkishChars(item.cap),
      sanitizeTurkishChars(item.thickness),
      sanitizeTurkishChars(item.length),
      sanitizeTurkishChars(item.color),
    ]);
  } else {
    tableColumn = [
      sanitizeTurkishChars('Çap (mm)'),
      sanitizeTurkishChars('Boy (mm)'),
      'Renk',
      sanitizeTurkishChars('Kabarcık')
    ];
    tableRows = (data as CubukStok[]).map(item => [
      sanitizeTurkishChars(item.cap),
      sanitizeTurkishChars(item.length),
      sanitizeTurkishChars(item.color),
      sanitizeTurkishChars(item.bubble),
    ]);
  }

  doc.autoTable({
    head: [tableColumn],
    body: tableRows,
    startY: 35,
    theme: 'grid',
    headStyles: {
      fillColor: [22, 160, 133],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      font: 'helvetica'
    },
    styles: {
      font: 'helvetica',
      fontSize: 10
    },
    columnStyles: {
      3: { cellWidth: 'auto' } // 'Renk' column
    }
  });

  doc.save(fileName);
  onMessage(sanitizeTurkishChars("PDF dosyası başarıyla indirildi."));
};

const formatUrunAciklama = (urun: ProformaUrun): string => {
  const { urun_tipi, urun_detay } = urun;
  const parts: string[] = [];
  if (urun_tipi) parts.push(urun_tipi === 'boru' ? 'BORU PLEKSI' : 'CUBUK PLEKSI');
  if (urun_detay.renk) parts.push(urun_detay.renk.toUpperCase());
  if (urun_detay.cap) parts.push(`Ø${urun_detay.cap}`);
  if (urun_tipi === 'boru' && urun_detay.kalinlik) parts.push(`X${urun_detay.kalinlik}`);
  if (urun_detay.boy) parts.push(`X${urun_detay.boy}MM`);
  return parts.join(' ');
};

export const exportProformaToPdf = async (
  proforma: Proforma,
  musteri: Musteri,
  proformaSettings: ProformaAyar | null,
  onMessage: (msg: string) => void
) => {
  const doc = new jsPDF() as jsPDFWithAutoTable;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageMargin = 15;
  const contentWidth = pageWidth - (pageMargin * 2);

  doc.setFont('helvetica', 'normal');

  // --- Header ---
  if (proformaSettings?.logoBase64) {
    try {
      const imageType = proformaSettings.logoBase64.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG';
      doc.addImage(proformaSettings.logoBase64, imageType, pageMargin, pageMargin, 50, 20);
    } catch (e) {
      console.error("Error adding image to PDF:", e);
      onMessage("Logo eklenirken hata oluştu. Lütfen logonun formatını kontrol edin.");
    }
  }

  // Company Info
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(8);
  let companyX = pageWidth - pageMargin;
  let companyY = pageMargin + 4;
  const companyInfo = [
    'DULDA MERDIVEN SISTEMLERI INS.SAN.TIC.LTD.STI.',
    'S.S ISTANBUL KUCUK MERMERCILER SAN.SIT.YAP.KOOP.29.SOK',
    '3.CADDE NO:10 KOSELER MAH. DILOVASI /KOCAELI',
    'Tel :+90 0262 502 22 11 / Fax : +90 0262 502 22 11',
    'www.dulda.com - sales@dulda.com'
  ];
  companyInfo.forEach(line => {
    const sanitizedLine = sanitizeTurkishChars(line);
    doc.text(sanitizedLine, companyX, companyY, { align: 'right' });
    companyY += 4;
  });


  doc.setLineWidth(0.5);
  doc.line(pageMargin, pageMargin + 28, pageWidth - pageMargin, pageMargin + 28);

  // --- Customer and Proforma Info ---
  let startY = pageMargin + 35;
  doc.setFillColor(240, 240, 240);
  doc.rect(pageMargin, startY, contentWidth / 2 - 5, 30, 'F');
  doc.rect(pageMargin + contentWidth / 2 + 5, startY, contentWidth / 2 - 5, 25, 'F');

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(sanitizeTurkishChars('TEKLIF ALAN'), pageMargin + 5, startY + 6);
  doc.text(sanitizeTurkishChars('TEKLIF DETAYLARI'), pageMargin + contentWidth / 2 + 10, startY + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  let customerInfoY = startY + 12;
  const customerLines = doc.splitTextToSize(sanitizeTurkishChars(musteri.ad), contentWidth / 2 - 20);
  doc.text(customerLines, pageMargin + 5, customerInfoY);
  customerInfoY += (customerLines.length * 5);

  if (musteri.adres) {
    const addressLines = doc.splitTextToSize(sanitizeTurkishChars(musteri.adres), contentWidth / 2 - 20);
    doc.text(addressLines, pageMargin + 5, customerInfoY);
  }

  let detailX = pageMargin + contentWidth / 2 + 10;
  doc.text(`Teklif No: ${proforma.proformaNo}`, detailX, startY + 12);
  doc.text(`Tarih: ${new Date(proforma.proformaTarihi).toLocaleDateString('tr-TR')}`, detailX, startY + 16);
  doc.text(`Dolar Kuru: ${proforma.dolarKuru.toFixed(4)}`, detailX, startY + 20);

  // --- Products Table ---
  const tableHead = [[sanitizeTurkishChars('Açıklama'), 'Adet', 'Birim', 'Birim Fiyat', 'Toplam Fiyat']];
  const tableBody = proforma.urunler.map(urun => [
    sanitizeTurkishChars(formatUrunAciklama(urun)),
    urun.adet,
    sanitizeTurkishChars(urun.birim),
    `$${Number(urun.birimFiyat || 0).toFixed(2)}`,
    `$${Number(urun.toplamFiyat || 0).toFixed(2)}`,
  ]);

  let lastY = 0;
  doc.autoTable({
    head: tableHead,
    body: tableBody,
    startY: startY + 35,
    theme: 'grid',
    headStyles: { fillColor: [52, 73, 94], textColor: 255, font: 'helvetica', fontStyle: 'bold' },
    styles: { font: 'helvetica', fontSize: 9, textColor: [0, 0, 0] },
    didDrawPage: (data) => {
      lastY = data.cursor.y;
    }
  });

  let finalY = doc.autoTable.previous.finalY;

  // --- Totals ---
  const totalsX = pageWidth - pageMargin;
  let totalsY = finalY + 10;

  // Check if totals section needs a new page
  if (totalsY > doc.internal.pageSize.getHeight() - 50) {
    doc.addPage();
    totalsY = pageMargin;
  }

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');

  const addTotalLine = (label: string, value: string) => {
    doc.text(label, totalsX - 80, totalsY, { align: 'left' });
    doc.text(value, totalsX, totalsY, { align: 'right' });
    totalsY += 6;
  }

  addTotalLine('Ara Toplam:', `$${proforma.araToplam.toFixed(2)}`);
  if (proforma.iskontoOrani > 0) {
    doc.setTextColor(220, 53, 69); // Red color for discount
    addTotalLine(`Iskonto (%${proforma.iskontoOrani}):`, `-$${proforma.indirimTutari.toFixed(2)}`);
    doc.setTextColor(0, 0, 0);
    addTotalLine(sanitizeTurkishChars('KDV Matrahı:'), `$${(proforma.araToplam - proforma.indirimTutari).toFixed(2)}`);
  }
  addTotalLine(`KDV (%${proforma.kdvOrani}):`, `$${proforma.kdvTutari.toFixed(2)}`);

  doc.setFontSize(12);
  addTotalLine('Genel Toplam:', `$${proforma.genelToplam.toFixed(2)}`);

  totalsY += 2; // Extra space
  doc.setFontSize(11);
  doc.text(sanitizeTurkishChars('Genel Toplam (TL):'), totalsX - 80, totalsY, { align: 'left' });
  doc.text(`${proforma.genelToplamTL.toFixed(2)} TL`, totalsX, totalsY, { align: 'right' });

  finalY = totalsY;

  // --- Terms and Notes ---
  if (finalY > doc.internal.pageSize.getHeight() - 80) {
    doc.addPage();
    finalY = pageMargin;
  } else {
    finalY += 15;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(sanitizeTurkishChars('ODEME SEKLI:'), pageMargin, finalY);
  doc.text(sanitizeTurkishChars('TESLIM KOSULLARI:'), pageMargin, finalY + 8);

  doc.setFont('helvetica', 'normal');
  doc.text(sanitizeTurkishChars(proforma.odemeSekli), pageMargin + 40, finalY);
  doc.text(sanitizeTurkishChars(proforma.teslimKosullari), pageMargin + 40, finalY + 8);

  finalY += 16;

  // Proforma-specific notes
  if (proforma.notlar) {
    doc.setFont('helvetica', 'bold');
    doc.text(sanitizeTurkishChars('PROFORMA NOTLARI:'), pageMargin, finalY);
    finalY += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const proformaNotesLines = doc.splitTextToSize(sanitizeTurkishChars(proforma.notlar), contentWidth);
    doc.text(proformaNotesLines, pageMargin, finalY);
    finalY += (proformaNotesLines.length * 4) + 5;
  }

  // General notes from settings
  if (proformaSettings?.notlar) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(sanitizeTurkishChars('GENEL AÇIKLAMALAR:'), pageMargin, finalY);
    finalY += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const settingsNotesLines = doc.splitTextToSize(sanitizeTurkishChars(proformaSettings.notlar), contentWidth);
    doc.text(settingsNotesLines, pageMargin, finalY);
    finalY += (settingsNotesLines.length * 4) + 5;
  }

  // Bank accounts table
  if (proformaSettings?.bankaHesaplari && proformaSettings.bankaHesaplari.length > 0) {
    if (finalY > doc.internal.pageSize.getHeight() - 40) {
      doc.addPage();
      finalY = pageMargin;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(sanitizeTurkishChars('BANKA BİLGİLERİ:'), pageMargin, finalY);
    finalY += 2;

    const bankHead = [['Banka Adi', 'Sube Kodu', 'Hesap No', 'IBAN']];
    const bankBody = proformaSettings.bankaHesaplari.map(h => [
      sanitizeTurkishChars(h.bankaAdi),
      sanitizeTurkishChars(h.subeKodu),
      sanitizeTurkishChars(h.hesapNo),
      sanitizeTurkishChars(h.iban),
    ]);

    doc.autoTable({
      head: bankHead,
      body: bankBody,
      startY: finalY,
      theme: 'striped',
      headStyles: { fillColor: [230, 230, 230], textColor: [0, 0, 0], fontStyle: 'bold', fontSize: 8 },
      styles: { font: 'helvetica', fontSize: 8, textColor: [0, 0, 0] },
      columnStyles: {
        3: { cellWidth: 'auto' }
      }
    });
  }

  // Generate PDF as blob and save manually to ensure filename is respected
  const blob = doc.output('blob');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const cleanFileName = `Proforma-${proforma.proformaNo || 'Taslak'}.pdf`;
  link.download = cleanFileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  console.log(`Downloading PDF: ${cleanFileName}`);
  onMessage(sanitizeTurkishChars("Proforma PDF'i başarıyla indirildi."));
};
