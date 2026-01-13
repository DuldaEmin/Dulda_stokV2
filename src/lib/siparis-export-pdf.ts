
// @ts-nocheck
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import type { Siparis, SiparisUrun } from './types';

interface jsPDFWithAutoTable extends jsPDF {
    autoTable: (options: any) => jsPDF;
}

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

const formatUrunAciklama = (urun: SiparisUrun): string => {
    const { urun_tipi, urun_detay } = urun;
    const parts: string[] = [];
    if (urun_tipi) parts.push(urun_tipi === 'boru' ? 'BORU' : 'CUBUK');
    if (urun_detay.renk) parts.push(urun_detay.renk.toUpperCase());
    if (urun_detay.cap) parts.push(`Ø${urun_detay.cap}`);
    if (urun_tipi === 'boru' && urun_detay.kalinlik) parts.push(`X${urun_detay.kalinlik}`);
    if (urun_detay.boy) parts.push(`L:${urun_detay.boy}`);
    if (urun_detay.uzunluk) parts.push(`L:${urun_detay.uzunluk}`);
    return parts.join(' ');
};

export const exportHazirlananSiparislerToPdf = (
    siparisler: Siparis[],
    notes: Record<string, string>, // key: siparisId-productIndex
    onMessage: (msg: string) => void
) => {
    if (!siparisler || siparisler.length === 0) {
        onMessage("Listelenecek sipariş bulunamadı.");
        return;
    }

    const doc = new jsPDF() as jsPDFWithAutoTable;
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageMargin = 15;

    doc.setFont('helvetica', 'normal');

    // Title
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text(sanitizeTurkishChars('URETIM SIPARIS LISTESI'), pageMargin, 20);

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(sanitizeTurkishChars(`Oluşturma Tarihi: ${new Date().toLocaleDateString('tr-TR')} ${new Date().toLocaleTimeString('tr-TR')}`), pageMargin, 26);

    let currentY = 35;

    siparisler.forEach((siparis, index) => {
        // Order Info Header
        doc.setFontSize(11);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(0, 0, 0);

        // Check page break for header
        if (currentY > doc.internal.pageSize.getHeight() - 40) {
            doc.addPage();
            currentY = 20;
        }

        const musteriKoduText = siparis.musteri_kodu ? `MUSTERI KODU: ${siparis.musteri_kodu}` : (siparis.musteri_adi || 'MUSTERI ISMI GIZLI');
        doc.text(sanitizeTurkishChars(musteriKoduText), pageMargin, currentY);

        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        const siparisTarihi = siparis.siparis_tarihi ? new Date(siparis.siparis_tarihi).toLocaleDateString('tr-TR') : '-';
        const teslimTarihi = siparis.teslim_tarihi ? new Date(siparis.teslim_tarihi).toLocaleDateString('tr-TR') : '-';
        const datesText = `Siparis: ${siparisTarihi} | Teslim: ${teslimTarihi}`;
        doc.text(sanitizeTurkishChars(datesText), pageWidth - pageMargin, currentY, { align: 'right' });

        if (siparis.proforma_no) {
            currentY += 5;
            doc.text(sanitizeTurkishChars(`Proforma: ${siparis.proforma_no}`), pageMargin, currentY);
        }

        currentY += 5;

        // Products Table using autoTable
        const tableBody = siparis.urunler.map((urun, urunIndex) => {
            const noteKey = `${siparis.id}-${urunIndex}`;
            // Use note from map (if present, meaning it might have been edited in this session) 
            // OR fallback to the saved note in the data model.
            // Note: The map is initialized with saved notes when dialog opens. 
            // So checking map first is correct. If map doesn't have it (e.g. cleared), check model? 
            // Actually, if map is initialized, map is the source of truth for the export moment.
            // But if 'notes' param is somehow empty (e.g. called from elsewhere), fallback to model.

            let note = notes[noteKey];
            if (note === undefined) {
                // If key is missing in notes map, check the model
                note = urun.uretim_notu || '';
            }

            return [
                sanitizeTurkishChars(formatUrunAciklama(urun)),
                `${urun.adet} ${sanitizeTurkishChars("Adet")}`,
                sanitizeTurkishChars(note)
            ];
        });

        doc.autoTable({
            head: [[sanitizeTurkishChars("Urun Detayi"), sanitizeTurkishChars("Miktar"), sanitizeTurkishChars("Uretim Notlari")]],
            body: tableBody,
            startY: currentY,
            theme: 'grid',
            headStyles: { fillColor: [240, 240, 240], textColor: [0, 0, 0], fontStyle: 'bold', lineWidth: 0.1, lineColor: [200, 200, 200] },
            styles: { font: 'helvetica', fontSize: 9, textColor: [0, 0, 0], lineWidth: 0.1, lineColor: [200, 200, 200] },
            columnStyles: {
                0: { cellWidth: 'auto' },
                1: { cellWidth: 30 },
                2: { cellWidth: 60 } // Fixed width for notes
            },
            margin: { left: pageMargin, right: pageMargin }
        });

        currentY = (doc as any).lastAutoTable.finalY + 15;
    });

    const fileName = `Uretim_Listesi_${new Date().toISOString().slice(0, 10)}.pdf`;
    doc.save(fileName);
    onMessage(sanitizeTurkishChars("Üretim listesi PDF'i başarıyla indirildi."));
};
