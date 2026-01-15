'use client';
import React, { useState, useMemo, useEffect, useCallback, Component, ErrorInfo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useFirestore, useCollection, useDoc, useMemoFirebase } from '@/firebase';
import { collection, doc, query, runTransaction, setDoc, where } from 'firebase/firestore';
import { addDocumentNonBlocking, updateDocumentNonBlocking, deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import type { Proforma as ProformaType, ProformaUrun, Musteri, ProformaAyar, BankaHesabi, FiyatListesiUrunu, Siparis } from '@/lib/types';
import type { ActionPermissions } from '@/contexts/AuthContext';
import {
  Circle, DollarSign, ChevronDown, Save, Search, Eye, Percent, Settings, Upload, PlusCircle, CalendarClock, Truck, Archive, ChevronLeft,
  FileText, Plus, Trash2, Edit, Check, CheckCircle, User, FileDown, Clock
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from '@/lib/utils';
import { exportProformaToPdf } from '@/lib/export-pdf';
import { v4 as uuidv4 } from 'uuid';
import { Separator } from './ui/separator';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

const birimOptions = ["Adet", "Metre", "Kg"];

interface Props {
  onMessage: (msg: string) => void;
  permissions: ActionPermissions;
}

const formatNumber = (num: number) => {
  return new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(num);
};

const formatUrunDetayFiyatListesi = (urun: FiyatListesiUrunu) => {
  const { urun_tipi, urun_detay } = urun;
  const parts: string[] = [];
  if (urun_tipi) parts.push(urun_tipi === 'boru' ? 'Boru' : 'Çubuk');
  if (urun_detay.cap) parts.push(`Ø${urun_detay.cap}`);
  if (urun_tipi === 'boru' && urun_detay.kalinlik) parts.push(`x${urun_detay.kalinlik}`);
  if (urun_detay.boy) parts.push(`${urun_detay.boy}mm`);
  if (urun_detay.renk) parts.push(urun_detay.renk);
  return parts.join(' ');
};


class ErrorBoundary extends Component<{ children: React.ReactNode, onMessage: (msg: string) => void }, { hasError: boolean, error: Error | null }> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Proforma Component Error:", error, errorInfo);
    this.props.onMessage(`Hata oluştu: ${error.message}`);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-4 border border-red-500 bg-red-50 rounded-md m-4">
          <h2 className="text-xl font-bold text-red-700 mb-2">Beklenmedik bir hata oluştu!</h2>
          <p className="text-red-600 mb-4">Lütfen bu ekranın görüntüsünü geliştiriciye iletin:</p>
          <pre className="bg-white p-3 rounded border text-xs overflow-auto max-h-[200px]">
            {this.state.error?.toString()}
            {this.state.error?.stack}
          </pre>
          <Button
            variant="destructive"
            className="mt-4"
            onClick={() => {
              this.setState({ hasError: false });
              window.location.reload();
            }}
          >
            Sayfayı Yenile
          </Button>
        </div>
      );
    }

    return this.props.children;
  }
}

function ProformaSettings({ onMessage }: { onMessage: (msg: string) => void }) {
  const firestore = useFirestore();
  const settingsRef = useMemoFirebase(() => firestore ? doc(firestore, 'proformaAyarlari', 'default') : null, [firestore]);
  const { data: settingsData, isLoading } = useDoc<ProformaAyar>(settingsRef);

  const [settings, setSettings] = useState<Omit<ProformaAyar, 'id'>>({ notlar: '', logoBase64: '', bankaHesaplari: [] });
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const initialBankaState = { id: '', bankaAdi: '', subeKodu: '', hesapNo: '', iban: '' };
  const [newBanka, setNewBanka] = useState(initialBankaState);

  useEffect(() => {
    if (settingsData) {
      setSettings({
        notlar: settingsData.notlar || '',
        logoBase64: settingsData.logoBase64 || '',
        bankaHesaplari: settingsData.bankaHesaplari || []
      });
    }
  }, [settingsData]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const base64 = e.target?.result as string;
        setSettings(prev => ({ ...prev, logoBase64: base64 }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAddBanka = () => {
    if (!newBanka.bankaAdi || !newBanka.iban) {
      onMessage("Banka adı ve IBAN zorunludur.");
      return;
    }
    setSettings(prev => ({
      ...prev,
      bankaHesaplari: [...(prev.bankaHesaplari || []), { ...newBanka, id: uuidv4() }]
    }));
    setNewBanka(initialBankaState);
  }

  const handleDeleteBanka = (id: string) => {
    setSettings(prev => ({
      ...prev,
      bankaHesaplari: prev.bankaHesaplari?.filter(b => b.id !== id)
    }));
  }

  const handleSaveSettings = async () => {
    if (!settingsRef) return;
    try {
      await setDoc(settingsRef, settings, { merge: true });
      onMessage('Proforma ayarları başarıyla kaydedildi.');
      setIsSettingsOpen(false); // Close dialog on save
    } catch (error) {
      console.error("Error saving proforma settings:", error);
      onMessage('Ayarları kaydederken bir hata oluştu.');
    }
  };

  return (
    <Dialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline"><Settings className="mr-2" /> Ayarlar</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Proforma Ayarları</DialogTitle>
          <DialogDescription>
            PDF çıktılarında kullanılacak olan logo, banka hesapları ve varsayılan notları buradan düzenleyebilirsiniz.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4 space-y-6 max-h-[70vh] overflow-y-auto pr-4">
          <div className="space-y-2">
            <h3 className="text-sm font-medium">Logo</h3>
            <div className="flex items-center gap-4">
              <Input id="logo-upload" type="file" accept="image/png, image/jpeg" onChange={handleFileChange} className="hidden" />
              <label htmlFor="logo-upload" className="inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 border border-input bg-background hover:bg-accent hover:text-accent-foreground h-10 px-4 py-2 cursor-pointer">
                <Upload className="mr-2 h-4 w-4" /> Logo Değiştir
              </label>
              {settings.logoBase64 && (
                <div className="p-2 border rounded-md bg-muted">
                  <img src={settings.logoBase64} alt="Logo Önizleme" className="h-10 object-contain" />
                </div>
              )}
            </div>
            <p className="text-xs text-muted-foreground">En iyi sonuç için PNG veya JPG formatında bir logo yükleyin.</p>
          </div>

          <Separator />

          <div className="space-y-4">
            <h3 className="text-sm font-medium">Banka Hesapları</h3>
            <div className="p-4 border rounded-md space-y-3">
              {settings.bankaHesaplari && settings.bankaHesaplari.length > 0 && (
                <div className="space-y-2">
                  {settings.bankaHesaplari.map(hesap => (
                    <div key={hesap.id} className="flex items-center justify-between p-2 bg-muted/50 rounded-md">
                      <div>
                        <p className="font-semibold">{hesap.bankaAdi}</p>
                        <p className="text-xs text-muted-foreground">{hesap.iban}</p>
                      </div>
                      <Button size="icon" variant="ghost" onClick={() => handleDeleteBanka(hesap.id)}>
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Input placeholder="Banka Adı" value={newBanka.bankaAdi} onChange={(e) => setNewBanka({ ...newBanka, bankaAdi: e.target.value })} />
                <Input placeholder="Şube Kodu" value={newBanka.subeKodu} onChange={(e) => setNewBanka({ ...newBanka, subeKodu: e.target.value })} />
                <Input placeholder="Hesap No" value={newBanka.hesapNo} onChange={(e) => setNewBanka({ ...newBanka, hesapNo: e.target.value })} />
                <Input placeholder="IBAN" value={newBanka.iban} onChange={(e) => setNewBanka({ ...newBanka, iban: e.target.value })} />
              </div>
              <Button onClick={handleAddBanka} size="sm" className="w-full"><PlusCircle className="mr-2" /> Hesap Ekle</Button>
            </div>
          </div>

          <Separator />

          <div className="space-y-2">
            <h3 className="text-sm font-medium">Varsayılan Notlar</h3>
            <Textarea
              value={settings.notlar || ''}
              onChange={(e) => setSettings(prev => ({ ...prev, notlar: e.target.value }))}
              rows={10}
              placeholder="Satış koşulları gibi proforma altına eklenecek standart notları buraya girin."
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={() => setIsSettingsOpen(false)}>İptal</Button>
          <Button onClick={handleSaveSettings}>
            <Save className="mr-2" /> Ayarları Kaydet
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function Proforma(props: Props) {
  return (
    <ErrorBoundary onMessage={props.onMessage}>
      <ProformaContent {...props} />
    </ErrorBoundary>
  );
}

function ProformaContent({ onMessage, permissions }: Props) {
  const firestore = useFirestore();
  const { user: currentUser } = useAuth();

  const proformaRef = useMemoFirebase(() => firestore ? collection(firestore, 'proformalar') : null, [firestore]);
  const { data: proformalar, isLoading: loadingProformalar } = useCollection<ProformaType>(proformaRef);

  const musterilerRef = useMemoFirebase(() => firestore ? collection(firestore, 'musteriler') : null, [firestore]);
  const { data: musteriler, isLoading: loadingMusteriler } = useCollection<Musteri>(musterilerRef);

  const fiyatListesiRef = useMemoFirebase(() => firestore ? collection(firestore, 'fiyatListesi') : null, [firestore]);
  const { data: fiyatListesi, isLoading: loadingFiyatListesi } = useCollection<FiyatListesiUrunu>(fiyatListesiRef);

  const sevkiyatRef = useMemoFirebase(() => firestore ? query(collection(firestore, 'siparisler'), where('durum', 'in', ['beklemede', 'hazirlaniyor', 'sevkiyata_hazir'])) : null, [firestore]);
  const { data: sevkiyatSiparisleri, isLoading: loadingSevkiyat } = useCollection<Siparis>(sevkiyatRef);

  const archiveRef = useMemoFirebase(() => firestore ? query(collection(firestore, 'siparisler'), where('durum', 'in', ['tamamlandi', 'iptal'])) : null, [firestore]);
  const { data: archiveOrders, isLoading: loadingArchive } = useCollection<Siparis>(archiveRef);


  const settingsRef = useMemoFirebase(() => firestore ? doc(firestore, 'proformaAyarlari', 'default') : null, [firestore]);
  const { data: proformaSettings } = useDoc<ProformaAyar>(settingsRef);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [showArchive, setShowArchive] = useState(false);
  const [archiveSearchTerm, setArchiveSearchTerm] = useState('');
  const [archiveStartDate, setArchiveStartDate] = useState('');
  const [archiveEndDate, setArchiveEndDate] = useState('');
  const [archiveCustomerFilter, setArchiveCustomerFilter] = useState('');
  const [selectedArchiveOrder, setSelectedArchiveOrder] = useState<Siparis | null>(null);

  const initialFormState: Omit<ProformaType, 'id' | 'proformaNo' | 'proformaTarihi' | 'olusturanKullanici'> & { musteriId: string } = {
    musteriId: '',
    musteriAdi: '',
    dolarKuru: 0,
    urunler: [],
    iskontoOrani: 0,
    indirimTutari: 0,
    araToplam: 0,
    kdvOrani: 0,
    kdvTutari: 0,
    genelToplam: 0,
    genelToplamTL: 0,
    odemeSekli: 'Peşin',
    teslimKosullari: 'Depo Teslim',
    teslimTarihi: '', // Initialize delivery date
    notlar: '',
    durum: 'teklif',
  };

  const initialNewUrunState = {
    urun_id: '',
    adet: 1,
    birim: 'Adet' as "Adet" | "Metre" | "Kg"
  }

  const [formData, setFormData] = useState(initialFormState);
  const [newUrun, setNewUrun] = useState(initialNewUrunState);
  const [editingUrunIndex, setEditingUrunIndex] = useState<number | null>(null);
  const [musteriPopoverOpen, setMusteriPopoverOpen] = useState(false);
  const [urunPopoverOpen, setUrunPopoverOpen] = useState(false);
  const [urunTipiFilter, setUrunTipiFilter] = useState<'boru' | 'cubuk' | 'all'>('all');
  const [capFilter, setCapFilter] = useState('');

  const filteredFiyatListesi = useMemo(() => {
    return fiyatListesi?.filter(item => {
      const typeMatch = urunTipiFilter === 'all' || item.urun_tipi === urunTipiFilter;
      const capMatch = !capFilter || item.urun_detay.cap?.startsWith(capFilter);
      return typeMatch && capMatch;
    }) ?? [];
  }, [fiyatListesi, urunTipiFilter, capFilter]);

  // --- REVISION STATE & LOGIC ---
  const [isRevisionOpen, setIsRevisionOpen] = useState(false);
  const [editingRevisionId, setEditingRevisionId] = useState<string | null>(null);
  const [revisionFormData, setRevisionFormData] = useState<Partial<Siparis>>({});
  const initialRevisionUrunState = {
    urun_id: '', adet: 1, birim: 'Adet', urun_tipi: 'boru' as 'boru' | 'cubuk', urun_detay: { cap: '', kalinlik: '', renk: '', uzunluk: '' }
  };
  const [revisionNewUrun, setRevisionNewUrun] = useState<any>(initialRevisionUrunState);
  const [revisionEditingUrunIndex, setRevisionEditingUrunIndex] = useState<number | null>(null);

  const handleOpenRevision = (siparis: Siparis) => {
    setEditingRevisionId(siparis.id);
    setRevisionFormData({
      musteri_id: siparis.musteri_id,
      musteri_adi: siparis.musteri_adi,
      urunler: [...siparis.urunler],
      notlar: siparis.notlar || '',
      teslim_tarihi: siparis.teslim_tarihi || ''
    });
    setRevisionNewUrun(initialRevisionUrunState);
    setRevisionEditingUrunIndex(null);
    setIsRevisionOpen(true);
  };

  const handleRevisionUrunSubmit = () => {
    let urunToSubmit = { ...revisionNewUrun };
    // Normalize fields
    if (!urunToSubmit.urun_detay.cap) urunToSubmit.urun_detay.cap = '';

    let urunler = [...(revisionFormData.urunler || [])];
    if (revisionEditingUrunIndex !== null) {
      urunler[revisionEditingUrunIndex] = urunToSubmit;
    } else {
      urunler.push(urunToSubmit);
    }
    setRevisionFormData({ ...revisionFormData, urunler });
    setRevisionNewUrun(initialRevisionUrunState);
    setRevisionEditingUrunIndex(null);
  }

  const handleEditRevisionUrun = (index: number) => {
    setRevisionEditingUrunIndex(index);
    const urun = revisionFormData.urunler![index];
    setRevisionNewUrun({
      urun_id: (urun as any).id || '',
      adet: urun.adet,
      birim: (urun as any).birim || 'Adet',
      urun_tipi: urun.urun_tipi,
      urun_detay: { ...urun.urun_detay }
    });
  }

  const handleRevisionSubmit = async () => {
    if (revisionEditingUrunIndex !== null) {
      const confirmDiscard = window.confirm("Düzenlemekte olduğunuz ürünü güncellemediniz! \n\n'Tamam' derseniz: Değişiklikler KAYDEDİLMEDEN revizyon gönderilir.\n'İptal' derseniz: İşlem durur, geri dönüp 'Güncelle' butonuna basabilirsiniz.");
      if (!confirmDiscard) return;
    }
    if (!editingRevisionId || !revisionFormData.musteri_id) return;
    const docRef = doc(firestore!, 'siparisler', editingRevisionId);
    const originalOrder = sevkiyatSiparisleri?.find(s => s.id === editingRevisionId);

    const updateData = {
      urunler: revisionFormData.urunler,
      notlar: revisionFormData.notlar,
      teslim_tarihi: revisionFormData.teslim_tarihi,
      // Trigger Revision Flag
      revision_pending: true,
      last_revision_date: new Date().toISOString(),
      previous_data: {
        urunler: originalOrder?.urunler,
        notlar: originalOrder?.notlar,
        teslim_tarihi: originalOrder?.teslim_tarihi
      }
    };

    await updateDocumentNonBlocking(docRef, updateData);
    setIsRevisionOpen(false);
    onMessage('Sipariş revize edildi. Üretim onayı bekleniyor.');
  }


  const calculateTotals = useCallback((urunler: ProformaUrun[], kdvOrani: number, dolarKuru: number, iskontoOrani: number) => {
    const araToplam = urunler.reduce((sum, urun) => sum + (Number(urun.toplamFiyat) || 0), 0);
    const indirimTutari = araToplam * ((iskontoOrani || 0) / 100);
    const kdvMatrahi = araToplam - indirimTutari;
    const kdvTutari = kdvMatrahi * ((kdvOrani || 0) / 100);
    const genelToplam = kdvMatrahi + kdvTutari;
    const genelToplamTL = genelToplam * (dolarKuru || 0);
    return { araToplam, indirimTutari, kdvTutari, genelToplam, genelToplamTL };
  }, []);

  useEffect(() => {
    const { araToplam, indirimTutari, kdvTutari, genelToplam, genelToplamTL } = calculateTotals(formData.urunler, formData.kdvOrani, formData.dolarKuru, formData.iskontoOrani);
    setFormData(prev => ({ ...prev, araToplam, indirimTutari, kdvTutari, genelToplam, genelToplamTL }));
  }, [formData.urunler, formData.kdvOrani, formData.dolarKuru, formData.iskontoOrani, calculateTotals]);

  const handleMusteriSelect = (musteriId: string) => {
    const selectedMusteri = musteriler?.find(m => m.id === musteriId);
    if (selectedMusteri) {
      setFormData({
        ...formData,
        musteriId: selectedMusteri.id,
        musteriAdi: selectedMusteri.ad,
        iskontoOrani: selectedMusteri.iskontoOrani ?? 0
      });
    }
    setMusteriPopoverOpen(false);
  };


  const handleOpenForm = (proforma: ProformaType | null) => {
    if (proforma) {
      setEditingId(proforma.id);
      setFormData({ ...initialFormState, ...proforma, kdvOrani: proforma.kdvOrani ?? 0 });
    } else {
      setEditingId(null);
      setFormData({ ...initialFormState });
    }
    setNewUrun(initialNewUrunState);
    setEditingUrunIndex(null);
    setIsFormOpen(true);
  };

  const handleCloseForm = () => {
    setIsFormOpen(false);
    setEditingId(null);
  };

  const handleUrunSubmit = () => {
    const secilenUrun = fiyatListesi?.find(f => f.id === newUrun.urun_id);
    if (!secilenUrun) {
      onMessage("Lütfen listeden geçerli bir ürün seçin.");
      return;
    }

    let urunler = [...formData.urunler];
    const urunToSubmit: ProformaUrun = {
      id: secilenUrun.id,
      urun_tipi: secilenUrun.urun_tipi,
      urun_detay: secilenUrun.urun_detay,
      adet: newUrun.adet,
      birim: newUrun.birim,
      birimFiyat: secilenUrun.birimFiyat,
      toplamFiyat: newUrun.adet * secilenUrun.birimFiyat,
    };

    if (editingUrunIndex !== null) {
      urunler[editingUrunIndex] = urunToSubmit;
    } else {
      urunler.push(urunToSubmit);
    }
    setFormData({ ...formData, urunler });
    setNewUrun(initialNewUrunState);
    setEditingUrunIndex(null);
    setCapFilter('');
  };

  const handleEditUrun = (index: number) => {
    setEditingUrunIndex(index);
    const urun = formData.urunler[index];
    setNewUrun({ urun_id: urun.id, adet: urun.adet, birim: urun.birim });
  };

  const handleRemoveUrun = (index: number) => {
    const newUrunler = formData.urunler.filter((_, i) => i !== index);
    setFormData({ ...formData, urunler: newUrunler });
  };

  const handleSubmit = async () => {
    if (!formData.musteriId) {
      onMessage("Müşteri seçimi zorunludur.");
      return;
    }
    if (!formData.dolarKuru || formData.dolarKuru <= 0) {
      onMessage("Geçerli bir dolar kuru girilmesi zorunludur.");
      return;
    }
    if (!proformaRef || !currentUser) return;

    const selectedMusteri = musteriler?.find(m => m.id === formData.musteriId);
    if (!selectedMusteri) {
      onMessage("Müşteri bulunamadı.");
      return;
    }

    if (editingId) {
      const docRef = doc(firestore, 'proformalar', editingId);
      updateDocumentNonBlocking(docRef, { ...formData, musteriAdi: selectedMusteri.ad });
      onMessage('Proforma güncellendi.');
    } else {
      const proformaCount = proformalar?.length ?? 0;
      const proformaNo = `DLD-${(proformaCount + 1).toString().padStart(3, '0')}`;

      const newProforma = {
        ...formData,
        proformaNo,
        proformaTarihi: new Date().toISOString(),
        musteriAdi: selectedMusteri.ad,
        olusturanKullanici: currentUser.username,
      };
      addDocumentNonBlocking(proformaRef, newProforma);
      onMessage('Proforma oluşturuldu.');
    }
    handleCloseForm();
  };

  const handleDelete = (id: string) => {
    if (!firestore) return;
    const docRef = doc(firestore, 'proformalar', id);
    deleteDocumentNonBlocking(docRef);
    onMessage('Proforma silindi.');
  };

  const handleApprove = async (proforma: ProformaType) => {
    if (!firestore) return;
    if (proforma.urunler.length === 0) {
      onMessage("Onaylanacak ürün bulunmuyor.");
      return;
    }

    try {
      await runTransaction(firestore, async (transaction) => {
        const proformaDocRef = doc(firestore, 'proformalar', proforma.id);
        const siparislerColRef = collection(firestore, 'siparisler');

        transaction.update(proformaDocRef, { durum: 'onaylandi' });

        const currentMusteri = musteriler?.find(m => m.id === proforma.musteriId);

        const yeniSiparis = {
          musteri_id: proforma.musteriId,
          musteri_adi: proforma.musteriAdi,
          musteri_kodu: currentMusteri?.kod || '', // Add customer code
          urunler: proforma.urunler.map(urun => ({
            urun_tipi: urun.urun_tipi,
            urun_detay: urun.urun_detay,
            adet: urun.adet
          })),
          durum: 'beklemede' as const,
          siparis_tarihi: new Date().toISOString(),
          teslim_tarihi: proforma.teslimTarihi || '',
          notlar: `Proforma No: ${proforma.proformaNo}\n${proforma.notlar || ''}`,
          olusturan_kullanici: proforma.olusturanKullanici,
          proforma_no: proforma.proformaNo
        };

        const newSiparisRef = doc(siparislerColRef);
        transaction.set(newSiparisRef, yeniSiparis);
      });
      onMessage(`Proforma ${proforma.proformaNo} onaylandı ve tek bir sipariş oluşturuldu.`);
    } catch (e) {
      console.error("Transaction failed: ", e);
      onMessage("Proforma onaylanırken bir hata oluştu.");
    }
  };

  const handleDownloadPdf = async (proforma: ProformaType) => {
    const musteri = musteriler?.find(m => m.id === proforma.musteriId);
    if (!musteri) {
      onMessage("PDF oluşturulamadı: Müşteri bilgisi bulunamadı.");
      return;
    }
    await exportProformaToPdf(proforma, musteri, proformaSettings, onMessage);
  };

  const handleSevkEt = async (siparis: Siparis) => {
    if (!firestore) return;
    const docRef = doc(firestore, 'siparisler', siparis.id);
    updateDocumentNonBlocking(docRef, {
      durum: 'tamamlandi',
      teslim_edilen_tarih: new Date().toISOString()
    });
    onMessage('Sipariş sevk edildi ve tamamlandı.');
  };


  const formatUrunDetay = (urun: ProformaUrun) => {
    const { urun_tipi, urun_detay } = urun;
    const parts: string[] = [];
    if (urun_tipi) parts.push(urun_tipi === 'boru' ? 'Boru' : 'Çubuk');
    if (urun_detay.cap) parts.push(`Ø${urun_detay.cap}`);
    if (urun_tipi === 'boru' && urun_detay.kalinlik) parts.push(`x${urun_detay.kalinlik}`);
    if (urun_detay.boy) parts.push(`${urun_detay.boy}mm`);
    if (urun_detay.renk) parts.push(urun_detay.renk);
    return parts.join(' ');
  };

  const filteredData = useMemo(() => {
    return proformalar?.filter(item =>
      !searchTerm || item.musteriAdi.toLowerCase().includes(searchTerm.toLowerCase())
    ) ?? [];
  }, [proformalar, searchTerm]);

  const teklifler = filteredData.filter(p => p.durum === 'teklif');
  const onaylananlar = filteredData.filter(p => p.durum === 'onaylandi');


  const renderProformaCard = (proforma: ProformaType) => (
    <Collapsible key={proforma.id} className="w-full">
      <Card>
        <CardHeader>
          <div className="flex justify-between items-start">
            <div>
              <CardTitle>{proforma.proformaNo}</CardTitle>
              <p className="text-sm text-muted-foreground">{proforma.musteriAdi}</p>
              <p className="text-xs text-muted-foreground">{new Date(proforma.proformaTarihi).toLocaleDateString('tr-TR')}</p>
              {proforma.teslimTarihi && <p className="text-xs font-semibold text-blue-600 mt-1">Teslim: {new Date(proforma.teslimTarihi).toLocaleDateString('tr-TR')}</p>}
            </div>
            <span className={`px-3 py-1 rounded-full text-xs font-medium ${proforma.durum === 'teklif' ? 'bg-yellow-100 text-yellow-800' : 'bg-green-100 text-green-800'}`}>
              {proforma.durum === 'teklif' ? 'Teklif' : 'Onaylandı'}
            </span>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex justify-between items-center mb-4">
            <p className="text-2xl font-bold">${formatNumber(proforma.genelToplam || 0)}</p>
            <p className="text-lg text-muted-foreground">(₺{formatNumber(proforma.genelToplamTL || 0)})</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <CollapsibleTrigger asChild>
              <Button variant="ghost" size="sm"><ChevronDown className="h-4 w-4" /> Detaylar</Button>
            </CollapsibleTrigger>
            {permissions.edit && (
              <Button variant="outline" size="sm" onClick={() => handleOpenForm(proforma)}><Edit size={14} /> Düzenle</Button>
            )}
            {permissions.delete && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" size="sm"><Trash2 size={14} /> Sil</Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Bu işlem geri alınamaz. Proforma kalıcı olarak silinecektir.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>İptal</AlertDialogCancel>
                    <AlertDialogAction onClick={() => handleDelete(proforma.id)} className="bg-destructive hover:bg-destructive/90">Sil</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
            {proforma.durum === 'teklif' && permissions.edit && (
              <Button variant="default" size="sm" className="bg-green-600 hover:bg-green-700" onClick={() => handleApprove(proforma)}>
                <CheckCircle size={14} /> Onayla
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={() => handleDownloadPdf(proforma)}><FileDown size={14} /> PDF İndir</Button>
          </div>
        </CardContent>
        <CollapsibleContent>
          <div className="p-4 border-t">
            <h4 className="text-sm font-semibold mb-2">Proforma Detayları</h4>
            <div className="space-y-2">
              {proforma.urunler.map(urun => (
                <div key={urun.id} className="flex justify-between items-center p-2 bg-muted/50 rounded-md text-sm">
                  <span className="flex-1">{formatUrunDetay(urun)}</span>
                  <span className="w-20 text-center">{urun.adet} {urun.birim}</span>
                  <span className="w-24 text-right font-medium">${formatNumber(Number(urun.toplamFiyat) || 0)}</span>
                </div>
              ))}
            </div>
          </div>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );

  const renderOnaylananRow = (proforma: ProformaType) => (
    <TableRow key={proforma.id}>
      <TableCell className="font-medium">{proforma.proformaNo}</TableCell>
      <TableCell>{proforma.musteriAdi}</TableCell>
      <TableCell>{new Date(proforma.proformaTarihi).toLocaleDateString('tr-TR')}</TableCell>
      <TableCell className="text-right font-semibold">${formatNumber(proforma.genelToplam || 0)}</TableCell>
      <TableCell className="text-right">
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Proforma Detayı: {proforma.proformaNo}</DialogTitle>
              <DialogDescription>{proforma.musteriAdi}</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4 max-h-[60vh] overflow-y-auto">
              <h4 className="font-semibold">Ürünler</h4>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Açıklama</TableHead>
                    <TableHead>Adet</TableHead>
                    <TableHead className="text-right">Toplam Fiyat</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {proforma.urunler.map((urun) => (
                    <TableRow key={urun.id}>
                      <TableCell>{formatUrunDetay(urun)}</TableCell>
                      <TableCell>{urun.adet} {urun.birim}</TableCell>
                      <TableCell className="text-right">${formatNumber(Number(urun.toplamFiyat) || 0)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="flex justify-end pt-4 border-t">
                <div className="w-64 space-y-2">
                  <div className="flex justify-between"><span>Ara Toplam:</span><span>${formatNumber(proforma.araToplam)}</span></div>
                  <div className="flex justify-between text-red-600"><span>İndirim (%{proforma.iskontoOrani}):</span><span>-${formatNumber(proforma.indirimTutari)}</span></div>
                  <div className="flex justify-between"><span>KDV (%{proforma.kdvOrani}):</span><span>${formatNumber(proforma.kdvTutari)}</span></div>
                  <div className="flex justify-between font-bold text-lg"><span>Genel Toplam:</span><span>${formatNumber(proforma.genelToplam)}</span></div>
                  <div className="flex justify-between font-bold"><span>Genel Toplam (TL):</span><span>{formatNumber(proforma.genelToplamTL)} TL</span></div>
                </div>
              </div>
              {proforma.notlar && <div className="pt-4 border-t"><p className="font-semibold">Notlar:</p><p className="text-sm text-muted-foreground">{proforma.notlar}</p></div>}
            </div>
            <DialogFooter>
              <Button onClick={() => handleDownloadPdf(proforma)}><FileDown size={16} /> PDF İndir</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        {permissions.delete && <Button variant="ghost" size="icon" onClick={() => handleDelete(proforma.id)}><Trash2 className="h-4 w-4 text-red-500" /></Button>}
      </TableCell>
    </TableRow>
  );


  /* ----------------------------------------------------------------------------------
   *  ARCHIVE FILTERING LOGIC (ADDED FOR FULL PAGE VIEW)
   * ---------------------------------------------------------------------------------- */
  const archiveFilteredOrders = useMemo(() => {
    if (!archiveOrders) return [];
    return archiveOrders.filter(s => {
      // Only external orders (sales)
      if (s.isIcTalep) return false;

      // Search Term (General)
      if (archiveSearchTerm) {
        const term = archiveSearchTerm.toLowerCase();
        if (!s.musteri_adi?.toLowerCase().includes(term) &&
          !s.musteri_kodu?.toLowerCase().includes(term) &&
          !s.proforma_no?.toLowerCase().includes(term)) {
          return false;
        }
      }

      // Date Range
      if (archiveStartDate) {
        if (!s.siparis_tarihi) return false;
        const start = new Date(archiveStartDate);
        start.setHours(0, 0, 0, 0);
        if (new Date(s.siparis_tarihi) < start) return false;
      }
      if (archiveEndDate) {
        if (!s.siparis_tarihi) return false;
        const end = new Date(archiveEndDate);
        end.setHours(23, 59, 59, 999);
        if (new Date(s.siparis_tarihi) > end) return false;
      }

      // Specific Customer Filter
      if (archiveCustomerFilter) {
        const filter = archiveCustomerFilter.toLowerCase();
        if (!s.musteri_adi?.toLowerCase().includes(filter) &&
          !s.musteri_kodu?.toLowerCase().includes(filter)) {
          return false;
        }
      }

      return true;
    }).sort((a, b) => {
      const dateA = a.siparis_tarihi ? new Date(a.siparis_tarihi).getTime() : 0;
      const dateB = b.siparis_tarihi ? new Date(b.siparis_tarihi).getTime() : 0;
      return dateB - dateA;
    });
  }, [archiveOrders, archiveSearchTerm, archiveStartDate, archiveEndDate, archiveCustomerFilter]);

  if (loadingProformalar || loadingMusteriler || loadingFiyatListesi) {
    return <div className="text-center py-8 text-muted-foreground">Yükleniyor...</div>;
  }

  return (
    <div className="space-y-8">
      {showArchive ? (
        <div className="space-y-6 animate-in slide-in-from-right-10 duration-300">
          <div className="flex items-center gap-4 mb-6">
            <Button variant="ghost" onClick={() => setShowArchive(false)} className="gap-2 hover:bg-slate-100 dark:hover:bg-slate-800">
              <ChevronLeft size={20} /> Geri Dön (Aktif Satışlar)
            </Button>
            <h2 className="text-2xl font-bold flex items-center gap-2"><Archive /> Satış Arşivi</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-muted/30 rounded-lg border">
            <div className="space-y-2">
              <label className="text-sm font-medium">Başlangıç Tarihi</label>
              <Input type="date" value={archiveStartDate} onChange={(e) => setArchiveStartDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Bitiş Tarihi</label>
              <Input type="date" value={archiveEndDate} onChange={(e) => setArchiveEndDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Müşteri / Firma</label>
              <Input placeholder="Firma adı ile ara..." value={archiveCustomerFilter} onChange={(e) => setArchiveCustomerFilter(e.target.value)} />
            </div>
          </div>

          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Firma Adı</TableHead>
                      <TableHead>Proforma No</TableHead>
                      <TableHead>Sipariş Tarihi</TableHead>
                      <TableHead>Ürün Sayısı</TableHead>
                      <TableHead>Durum</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {archiveFilteredOrders.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center h-24 text-muted-foreground">
                          Arşivde kayıt bulunamadı.
                        </TableCell>
                      </TableRow>
                    ) : (
                      archiveFilteredOrders.map(siparis => (
                        <TableRow key={siparis.id}>
                          <TableCell className="font-medium">
                            <div>{siparis.musteri_adi}</div>
                            {siparis.musteri_kodu && <div className="text-xs text-muted-foreground">{siparis.musteri_kodu}</div>}
                          </TableCell>
                          <TableCell>{siparis.proforma_no || '-'}</TableCell>
                          <TableCell>{new Date(siparis.siparis_tarihi).toLocaleDateString()}</TableCell>
                          <TableCell>{siparis.urunler.length} Kalem</TableCell>
                          <TableCell>
                            {siparis.durum === 'iptal'
                              ? <span className="bg-red-100 text-red-800 text-xs px-2 py-1 rounded dark:bg-red-900/30 dark:text-red-300">İptal</span>
                              : <span className="bg-green-100 text-green-800 text-xs px-2 py-1 rounded dark:bg-green-900/30 dark:text-green-300">Sevk Edildi</span>}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Button variant="outline" size="sm" onClick={() => setSelectedArchiveOrder(siparis)}>
                                <Eye size={16} className="mr-2" /> İncele
                              </Button>
                              {permissions.delete && currentUser?.username === 'admin' && (
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button variant="ghost" size="icon" className="text-red-500 hover:text-red-700 hover:bg-red-50">
                                      <Trash2 size={16} />
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent>
                                    <AlertDialogHeader>
                                      <AlertDialogTitle>Arşivden Sil?</AlertDialogTitle>
                                      <AlertDialogDescription>Bu işlem geri alınamaz. Kayıt kalıcı olarak silinecektir.</AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel>İptal</AlertDialogCancel>
                                      <AlertDialogAction onClick={() => handleDelete(siparis.id)} className="bg-red-600 hover:bg-red-700">Sil</AlertDialogAction>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>


          <Dialog open={!!selectedArchiveOrder} onOpenChange={(open) => !open && setSelectedArchiveOrder(null)}>
            <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Sipariş Detayı: {selectedArchiveOrder?.proforma_no || '-'}</DialogTitle>
                <DialogDescription>{selectedArchiveOrder?.musteri_adi}</DialogDescription>
              </DialogHeader>
              {selectedArchiveOrder && (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="font-semibold">Müşteri Kodu:</span> {selectedArchiveOrder.musteri_kodu || '-'}
                    </div>
                    <div>
                      <span className="font-semibold">Sipariş Tarihi:</span> {new Date(selectedArchiveOrder.siparis_tarihi).toLocaleDateString()}
                    </div>
                    <div>
                      <span className="font-semibold">Durum:</span> {selectedArchiveOrder.durum}
                    </div>
                    {selectedArchiveOrder.teslim_edilen_tarih && (
                      <div>
                        <span className="font-semibold">Teslim Tarihi:</span> {new Date(selectedArchiveOrder.teslim_edilen_tarih).toLocaleDateString()}
                      </div>
                    )}
                  </div>

                  <div>
                    <h4 className="font-semibold mb-2">Ürünler</h4>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Ürün</TableHead>
                          <TableHead>Detay</TableHead>
                          <TableHead>Adet</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {selectedArchiveOrder.urunler.map((urun, idx) => (
                          <TableRow key={idx}>
                            <TableCell>{urun.urun_tipi === 'boru' ? 'Boru' : 'Çubuk'}</TableCell>
                            <TableCell className="text-xs">
                              {formatUrunDetayFiyatListesi({ urun_tipi: urun.urun_tipi, urun_detay: urun.urun_detay } as any)}
                            </TableCell>
                            <TableCell>{urun.adet}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  {selectedArchiveOrder.notlar && (
                    <div className="bg-muted p-3 rounded text-sm">
                      <span className="font-semibold">Notlar:</span> {selectedArchiveOrder.notlar}
                    </div>
                  )}

                </div>
              )}
              <DialogFooter>
                <Button onClick={() => setSelectedArchiveOrder(null)}>Kapat</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

        </div>
      ) : (
        <div>
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-6">
            <h2 className="text-2xl font-bold flex items-center gap-2"><FileText /> Proforma Teklif Yönetimi</h2>
            <div className="flex gap-2 w-full sm:w-auto">
              <div className="relative flex-grow">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Müşteri adıyla ara..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 w-full"
                />
              </div>
              {permissions.add && <Button onClick={() => handleOpenForm(null)} className="shrink-0"><Plus size={20} /> Yeni</Button>}
              <Button variant="outline" onClick={() => setShowArchive(true)}><Archive className="mr-2 h-4 w-4" /> Arşiv</Button>
              {permissions.edit && <ProformaSettings onMessage={onMessage} />}
            </div>
          </div>

          {loadingProformalar ? <p>Yükleniyor...</p> : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {teklifler.sort((a, b) => new Date(b.proformaTarihi).getTime() - new Date(a.proformaTarihi).getTime()).map(renderProformaCard)}
              </div>
              {teklifler.length === 0 && <p className="col-span-full text-center text-muted-foreground py-8">Aktif teklif bulunamadı.</p>}
            </>
          )}



          <div className="mt-8 border-t pt-6">
            <h3 className="text-xl font-bold mb-4 flex items-center gap-2"><CalendarClock className="text-orange-600" /> Üretim Aşamasındaki Siparişler (Hazırlanıyor)</h3>
            {loadingSevkiyat ? <p>Yükleniyor...</p> : (
              <div className="grid gap-4">
                {sevkiyatSiparisleri?.filter(s => !s.isIcTalep && ['beklemede', 'hazirlaniyor'].includes(s.durum)).length === 0 ? (
                  <div className="text-center p-8 border-2 border-dashed rounded-lg bg-orange-50/20 text-muted-foreground w-full">
                    Üretimde bekleyen veya hazırlanan sipariş bulunmuyor.
                  </div>
                ) : (
                  sevkiyatSiparisleri?.filter(s => !s.isIcTalep && ['beklemede', 'hazirlaniyor'].includes(s.durum)).map(siparis => (
                    <Card key={siparis.id} className="border-l-4 border-l-orange-500 bg-orange-50/10">
                      <CardContent className="p-4 flex flex-col sm:flex-row justify-between items-center gap-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-1">
                            <h4 className="font-bold text-lg">{siparis.musteri_adi}</h4>
                            <span className={cn(
                              "text-xs px-2 py-1 rounded-full font-medium flex items-center gap-1",
                              siparis.durum === 'beklemede' ? "bg-yellow-100 text-yellow-800" : "bg-blue-100 text-blue-800"
                            )}>
                              {siparis.durum === 'beklemede' ? <CheckCircle size={12} /> : <Truck size={12} />}
                              {siparis.durum === 'beklemede' ? 'Beklemede' : 'Hazırlanıyor'}
                            </span>
                          </div>
                          <p className="text-sm text-muted-foreground mb-2">
                            <strong>Sipariş No:</strong> {siparis.proforma_no || siparis.id.substring(0, 6)}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {siparis.urunler.map((u, idx) => (
                              <span key={idx} className="bg-background border rounded px-2 py-1 text-xs">
                                {formatUrunDetayFiyatListesi({ urun_tipi: u.urun_tipi, urun_detay: u.urun_detay } as any)}
                              </span>
                            ))}
                          </div>
                        </div>
                        <div className="text-right text-sm text-orange-600 font-medium whitespace-nowrap">
                          <div className="flex items-center gap-1 justify-end">
                            <CalendarClock size={16} />
                            <span>Üretim Sürecinde</span>
                          </div>
                          <div className="text-xs text-muted-foreground mt-1">
                            {new Date(siparis.siparis_tarihi).toLocaleDateString()}
                          </div>
                          {siparis.revision_pending && (
                            <div className="mt-2 text-xs text-center font-bold text-orange-600 bg-orange-50 p-1 rounded border border-orange-200">
                              <Clock className="inline-block w-3 h-3 mr-1" />
                              Revizyon Onayı Bekleniyor
                            </div>
                          )}
                          {!siparis.revision_pending && permissions.edit && (
                            <Button onClick={() => handleOpenRevision(siparis)} size="sm" variant="outline" className="mt-2 w-full border-orange-200 hover:bg-orange-100 hover:text-orange-700">
                              <Edit size={14} className="mr-2" /> Düzenle
                            </Button>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="mt-8">
            <h3 className="text-xl font-bold mb-4 flex items-center gap-2"><Truck className="text-blue-600" /> Sevkiyat Bekleyen Üretimler</h3>
            {loadingSevkiyat ? <p>Yükleniyor...</p> : (
              <div className="grid grid-cols-1 gap-4">
                {sevkiyatSiparisleri?.filter(s => !s.isIcTalep && s.durum === 'sevkiyata_hazir').length === 0 ? (
                  <Card className="bg-muted/50 border-dashed">
                    <CardContent className="flex flex-col items-center justify-center p-6 text-muted-foreground">
                      <Truck size={48} className="mb-2 opacity-20" />
                      <p>Sevkiyat bekleyen sipariş bulunmuyor.</p>
                    </CardContent>
                  </Card>
                ) : (
                  sevkiyatSiparisleri?.filter(s => !s.isIcTalep && s.durum === 'sevkiyata_hazir').map(siparis => (
                    <Card key={siparis.id} className="border-l-4 border-l-blue-500">
                      <CardContent className="p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        <div>
                          <h4 className="font-bold text-lg">{siparis.musteri_adi}</h4>
                          <p className="text-sm text-muted-foreground">Proforma No: {siparis.proforma_no || '-'}</p>
                          <div className="text-sm mt-1">
                            {siparis.urunler.map((u, i) => (
                              <span key={i} className="mr-3 bg-blue-50 text-blue-700 px-2 py-0.5 rounded text-xs border border-blue-100">
                                {u.adet} {u.urun_tipi === 'boru' ? 'Boru' : 'Çubuk'}
                              </span>
                            ))}
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className="text-right text-sm">
                            <p className="font-semibold text-green-600">Üretim Tamamlandı</p>
                            <p className="text-xs text-muted-foreground">{new Date(siparis.siparis_tarihi).toLocaleDateString()} tarihli sipariş</p>
                          </div>
                          <Button onClick={() => handleSevkEt(siparis)} className="bg-blue-600 hover:bg-blue-700 text-white">
                            <CheckCircle size={16} className="mr-2" /> Sevk Et (Tamamla)
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            )}
          </div>







          <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
            <DialogContent className="max-w-4xl">
              <DialogHeader>
                <DialogTitle>{editingId ? 'Proforma Düzenle' : 'Yeni Proforma Oluştur'}</DialogTitle>
              </DialogHeader>
              <div className="max-h-[80vh] overflow-y-auto p-1">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
                  <div className='md:col-span-1'>
                    <label className="text-sm font-medium">Müşteri *</label>
                    <Popover open={musteriPopoverOpen} onOpenChange={setMusteriPopoverOpen}>
                      <PopoverTrigger asChild>
                        <Button variant="outline" role="combobox" className={cn("w-full justify-between", !formData.musteriId && "text-muted-foreground")}>
                          <span className="truncate">
                            {formData.musteriId ? musteriler?.find(m => m.id === formData.musteriId)?.ad : "Müşteri Seçiniz"}
                          </span>
                          <User className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[400px] p-0 z-[1500]" align="start">
                        <Command>
                          <CommandInput placeholder="Müşteri ara..." />
                          <CommandList>
                            <CommandEmpty>Müşteri bulunamadı.</CommandEmpty>
                            <CommandGroup>
                              {musteriler?.map(m => (
                                <CommandItem key={m.id} value={m.ad} onSelect={() => handleMusteriSelect(m.id)} className="border-b last:border-0 cursor-pointer">
                                  <Check className={cn("mr-2 h-4 w-4 shrink-0", formData.musteriId === m.id ? "opacity-100" : "opacity-0")} />
                                  <span className="truncate">{m.ad}</span>
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                  </div>
                  <div className='md:col-span-1'>
                    <label className="text-sm font-medium">Dolar Kuru ($) *</label>
                    <Input type="number" value={formData.dolarKuru || ''} onChange={(e) => setFormData({ ...formData, dolarKuru: parseFloat(e.target.value) || 0 })} />
                  </div>
                  <div className='md:col-span-1'>
                    <label className="text-sm font-medium">İskonto Oranı</label>
                    <div className="relative">
                      <Percent className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input type="number" value={formData.iskontoOrani || ''} onChange={(e) => setFormData({ ...formData, iskontoOrani: parseFloat(e.target.value) || 0 })} className="pl-7" />
                    </div>
                  </div>
                  <div className='md:col-span-1'>
                    <label className="text-sm font-medium">KDV Oranı (%)</label>
                    <div className="relative">
                      <Input type="number" value={formData.kdvOrani} onChange={(e) => setFormData({ ...formData, kdvOrani: parseFloat(e.target.value) || 0 })} />
                    </div>
                  </div>
                  <div className='md:col-span-1'>
                    <label className="text-sm font-medium">Teslim Tarihi</label>
                    <div className="relative">
                      <Input type="date" value={formData.teslimTarihi || ''} onChange={(e) => setFormData({ ...formData, teslimTarihi: e.target.value })} />
                    </div>
                  </div>
                </div>

                <div className="p-4 my-4 rounded-md border bg-muted/50">
                  <h3 className="font-semibold text-md mb-4">{editingUrunIndex !== null ? 'Ürünü Güncelle' : 'Yeni Ürün Ekle'}</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                    <div className="sm:col-span-1">
                      <label className='text-xs'>Ürün Tipi</label>
                      <Select value={urunTipiFilter} onValueChange={(v) => setUrunTipiFilter(v as any)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Tümü</SelectItem>
                          <SelectItem value="boru">Boru</SelectItem>
                          <SelectItem value="cubuk">Çubuk</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="sm:col-span-1">
                      <label className='text-xs'>Çap ile Ara</label>
                      <Input placeholder="Çap..." value={capFilter} onChange={(e) => setCapFilter(e.target.value)} />
                    </div>
                    <div className="sm:col-span-2">
                      <label className='text-xs'>Ürün Seçimi *</label>
                      <Popover open={urunPopoverOpen} onOpenChange={setUrunPopoverOpen}>
                        <PopoverTrigger asChild>
                          <Button variant="outline" role="combobox" className={cn("w-full justify-between", !newUrun.urun_id && "text-muted-foreground")}>
                            {newUrun.urun_id ? formatUrunDetayFiyatListesi(fiyatListesi?.find(f => f.id === newUrun.urun_id)!) : "Ürün Seçiniz"}
                            <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                          <Command>
                            <CommandInput placeholder="Ürün ara..." />
                            <CommandList><CommandEmpty>Ürün bulunamadı.</CommandEmpty>
                              <CommandGroup>
                                {filteredFiyatListesi.map(f => (
                                  <CommandItem key={f.id} value={formatUrunDetayFiyatListesi(f)} onSelect={() => { setNewUrun({ ...newUrun, urun_id: f.id }); setUrunPopoverOpen(false); }}>
                                    <Check className={cn("mr-2 h-4 w-4", newUrun.urun_id === f.id ? "opacity-100" : "opacity-0")} />
                                    {formatUrunDetayFiyatListesi(f)} - ${f.birimFiyat.toFixed(2)}
                                  </CommandItem>
                                ))}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end mt-3">
                    <div className="sm:col-span-1">
                      <label className='text-xs'>Adet</label>
                      <Input type="number" placeholder="Adet" value={newUrun.adet || ''} onChange={(e) => setNewUrun({ ...newUrun, adet: parseInt(e.target.value) || 0 })} />
                    </div>
                    <div className="sm:col-span-3">
                      <Button onClick={handleUrunSubmit} className="w-full mt-4">
                        <Plus size={16} className="mr-2" />
                        {editingUrunIndex !== null ? 'Ürünü Güncelle' : 'Ürünü Ekle'}
                      </Button>
                    </div>
                    {editingUrunIndex !== null &&
                      <div className="sm:col-span-4">
                        <Button variant="secondary" onClick={() => { setEditingUrunIndex(null); setNewUrun(initialNewUrunState) }}>Düzenlemeden Vazgeç</Button>
                      </div>
                    }
                  </div>
                </div>

                <div className="space-y-2 border-t pt-4">
                  <h3 className="font-semibold">Eklenen Ürünler</h3>
                  <div className="border rounded-md overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Açıklama</TableHead>
                          <TableHead>Adet</TableHead>
                          <TableHead>Birim Fiyat</TableHead>
                          <TableHead>Toplam</TableHead>
                          <TableHead className="w-[100px] text-right">İşlem</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {formData.urunler.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={5} className="text-center text-muted-foreground h-24">Henüz ürün eklenmedi.</TableCell>
                          </TableRow>
                        ) : formData.urunler.map((urun, index) => (
                          <TableRow key={urun.id + index}>
                            <TableCell>{formatUrunDetay(urun)}</TableCell>
                            <TableCell>{urun.adet} {urun.birim}</TableCell>
                            <TableCell>${formatNumber(Number(urun.birimFiyat) || 0)}</TableCell>
                            <TableCell className="font-semibold">${formatNumber(Number(urun.toplamFiyat) || 0)}</TableCell>
                            <TableCell className="text-right">
                              <Button variant="ghost" size="icon" onClick={() => handleEditUrun(index)}><Edit className="h-4 w-4" /></Button>
                              <Button variant="ghost" size="icon" onClick={() => handleRemoveUrun(index)}><Trash2 className="h-4 w-4 text-red-500" /></Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                <div className="flex justify-end mt-4 border-t pt-4">
                  <div className="w-full max-w-sm space-y-2">
                    <div className="flex justify-between"><span>Ara Toplam:</span><span>${formatNumber(formData.araToplam)}</span></div>
                    <div className="flex justify-between text-red-600"><span>İndirim (%{formData.iskontoOrani}):</span><span>-${formatNumber(formData.indirimTutari)}</span></div>
                    <div className="flex justify-between font-bold border-t pt-2"><span>KDV Öncesi Tutar:</span><span>${formatNumber(formData.araToplam - formData.indirimTutari)}</span></div>
                    <div className="flex justify-between"><span>KDV (%{formData.kdvOrani}):</span><span>${formatNumber(formData.kdvTutari)}</span></div>
                    <div className="flex justify-between font-bold text-lg border-t pt-2"><span>Genel Toplam:</span><span>${formatNumber(formData.genelToplam)}</span></div>
                    <div className="flex justify-between font-bold"><span>Genel Toplam (TL):</span><span>{formatNumber(formData.genelToplamTL)} TL</span></div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 border-t pt-4">
                  <div>
                    <label className="text-sm font-medium">Ödeme Şekli</label>
                    <Input value={formData.odemeSekli} onChange={e => setFormData({ ...formData, odemeSekli: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Teslim Koşulları</label>
                    <Input value={formData.teslimKosullari} onChange={e => setFormData({ ...formData, teslimKosullari: e.target.value })} />
                  </div>
                  <div className="col-span-2">
                    <label className="text-sm font-medium">Proformaya Özel Notlar</label>
                    <Textarea value={formData.notlar ?? ''} onChange={e => setFormData({ ...formData, notlar: e.target.value })} placeholder="Bu proformaya özel notlar..." />
                  </div>
                </div>

              </div>
              <DialogFooter>
                <Button variant="secondary" onClick={handleCloseForm}>İptal</Button>
                <Button onClick={handleSubmit}><Save className="mr-2 h-4 w-4" />{editingId ? 'Proformayı Güncelle' : 'Proformayı Kaydet'}</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>


        </div>
      )
      }

      <Dialog open={isRevisionOpen} onOpenChange={setIsRevisionOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Sipariş Revizyonu (Düzenle)</DialogTitle>
            <DialogDescription>
              Dikkat: Yaptığınız değişiklikler "Revizyon" olarak işaretlenecek ve üretim onayı gerektirecektir.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4 max-h-[70vh] overflow-y-auto pr-2">
            <div className="p-3 my-4 rounded-md border bg-muted/50 space-y-3">
              <h3 className="font-semibold text-md">{revisionEditingUrunIndex !== null ? 'Ürünü Güncelle' : 'Ürün Ekle'}</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 items-end">
                <div className="space-y-1">
                  <label className='text-xs'>Tip</label>
                  <Select value={revisionNewUrun.urun_tipi} onValueChange={(v) => setRevisionNewUrun({ ...revisionNewUrun, urun_tipi: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="boru">Boru</SelectItem>
                      <SelectItem value="cubuk">Çubuk</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <label className='text-xs'>Adet</label>
                  <Input type="number" value={revisionNewUrun.adet} onChange={(e) => setRevisionNewUrun({ ...revisionNewUrun, adet: parseInt(e.target.value) || 1 })} min="1" />
                </div>
                <div className="space-y-1">
                  <label className='text-xs'>Çap</label>
                  <Input value={revisionNewUrun.urun_detay.cap} onChange={(e) => setRevisionNewUrun({ ...revisionNewUrun, urun_detay: { ...revisionNewUrun.urun_detay, cap: e.target.value } })} />
                </div>
                {revisionNewUrun.urun_tipi === 'boru' && (
                  <div className="space-y-1">
                    <label className='text-xs'>Kalınlık</label>
                    <Input value={revisionNewUrun.urun_detay.kalinlik} onChange={(e) => setRevisionNewUrun({ ...revisionNewUrun, urun_detay: { ...revisionNewUrun.urun_detay, kalinlik: e.target.value } })} />
                  </div>
                )}
                <div className="space-y-1">
                  <label className='text-xs'>Renk</label>
                  <Input value={revisionNewUrun.urun_detay.renk} onChange={(e) => setRevisionNewUrun({ ...revisionNewUrun, urun_detay: { ...revisionNewUrun.urun_detay, renk: e.target.value } })} />
                </div>
                <div className="space-y-1">
                  <label className='text-xs'>Boy</label>
                  <Input value={revisionNewUrun.urun_detay.uzunluk} onChange={(e) => setRevisionNewUrun({ ...revisionNewUrun, urun_detay: { ...revisionNewUrun.urun_detay, uzunluk: e.target.value } })} />
                </div>
              </div>
              <Button onClick={handleRevisionUrunSubmit} className="w-full">
                {revisionEditingUrunIndex !== null ? 'Güncelle' : 'Ekle'}
              </Button>
            </div>

            <div className="space-y-2 border-t pt-4">
              <h3 className="font-semibold">Ürün Listesi</h3>
              <ul className="space-y-2">
                {revisionFormData.urunler?.length === 0 ? (
                  <li className="text-center text-muted-foreground py-4">Ürün yok.</li>
                ) : revisionFormData.urunler?.map((urun, index) => (
                  <li key={index} className="flex justify-between items-center bg-background p-2 rounded-md border text-sm">
                    <span>{formatUrunDetayFiyatListesi({ urun_tipi: urun.urun_tipi, urun_detay: urun.urun_detay } as any)} - {urun.adet} Adet</span>
                    <div className="flex gap-2">
                      <Button variant="ghost" size="icon" onClick={() => handleEditRevisionUrun(index)}><Edit className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" onClick={() => {
                        const newUrunler = [...(revisionFormData.urunler || [])];
                        newUrunler.splice(index, 1);
                        setRevisionFormData({ ...revisionFormData, urunler: newUrunler });
                      }}><Trash2 className="h-4 w-4 text-red-500" /></Button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2 border-t pt-4">
              <label className="text-sm font-medium">Teslim Tarihi</label>
              <Input type="date" value={revisionFormData.teslim_tarihi || ''} onChange={(e) => setRevisionFormData({ ...revisionFormData, teslim_tarihi: e.target.value })} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Notlar</label>
              <Textarea value={revisionFormData.notlar || ''} onChange={(e) => setRevisionFormData({ ...revisionFormData, notlar: e.target.value })} placeholder="Revizyon notu..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setIsRevisionOpen(false)}>İptal</Button>
            <Button onClick={handleRevisionSubmit} className="bg-orange-600 hover:bg-orange-700">Revize Et ve Onaya Gönder</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div >
  );
}
