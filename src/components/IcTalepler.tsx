'use client';
import { useState, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, doc, query, where, runTransaction, getDocs, limit, QueryConstraint } from 'firebase/firestore';
import { addDocumentNonBlocking, updateDocumentNonBlocking, deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import type { IcTalep as IcTalepType, UrunDetay, BoruStok, CubukStok } from '@/lib/types';
import type { ActionPermissions } from '@/contexts/AuthContext';
import {
  Plus, X, Edit2, Check, Clock, Package as PackageIcon,
  XCircle, Truck, Factory, Archive, Search, ChevronLeft, Trash2, Eye
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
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


interface Props {
  onMessage: (msg: string) => void;
  permissions: ActionPermissions;
}

export function IcTalepler({ onMessage, permissions }: Props) {
  const firestore = useFirestore();
  const { user: currentUser } = useAuth();

  const baseTaleplerRef = useMemoFirebase(() => firestore ? collection(firestore, 'icTalepler') : null, [firestore]);

  const taleplerQuery = useMemoFirebase(() => {
    if (!baseTaleplerRef || !currentUser) return null;

    if (permissions.view) {
      return baseTaleplerRef;
    }

    return query(baseTaleplerRef, where('talep_eden_kullanici_id', '==', currentUser.firebaseUid || ''));
  }, [baseTaleplerRef, currentUser?.firebaseUid, permissions.view]);


  const { data: talepler, isLoading: loadingTalepler } = useCollection<IcTalepType>(taleplerQuery);
  const archiveRef = useMemoFirebase(() => firestore ? query(collection(firestore, 'icTalepler'), where('durum', 'in', ['tamamlandi', 'iptal'])) : null, [firestore]);
  const { data: archiveRequests, isLoading: loadingArchive } = useCollection<IcTalepType>(archiveRef);

  const [showForm, setShowForm] = useState(false);
  const [showArchive, setShowArchive] = useState(false);
  const [archiveSearchTerm, setArchiveSearchTerm] = useState('');
  const [archiveStartDate, setArchiveStartDate] = useState('');
  const [archiveEndDate, setArchiveEndDate] = useState('');
  const [archiveRequesterFilter, setArchiveRequesterFilter] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedArchiveRequest, setSelectedArchiveRequest] = useState<IcTalepType | null>(null);

  const archiveFilteredRequests = useMemo(() => {
    if (!archiveRequests) return [];
    return archiveRequests.filter(talep => {
      const searchLower = archiveSearchTerm.toLowerCase();
      // General Search
      if (archiveSearchTerm) {
        const matchesName = talep.talep_eden_kullanici_adi.toLowerCase().includes(searchLower);
        const matchesType = talep.urun_tipi.toLowerCase().includes(searchLower);
        // You might want to add more fields to search here if needed
        if (!matchesName && !matchesType) return false;
      }

      // Date Range Filter
      if (archiveStartDate) {
        const start = new Date(archiveStartDate);
        if (new Date(talep.talep_tarihi) < start) return false;
      }
      if (archiveEndDate) {
        const end = new Date(archiveEndDate);
        // Set end date to end of day
        end.setHours(23, 59, 59, 999);
        if (new Date(talep.talep_tarihi) > end) return false;
      }

      return true;
    }).sort((a, b) => new Date(b.talep_tarihi).getTime() - new Date(a.talep_tarihi).getTime());
  }, [archiveRequests, archiveSearchTerm, archiveStartDate, archiveEndDate]);

  const initialFormState = {
    urun_tipi: 'boru' as 'boru' | 'cubuk',
    cap: '',
    kalinlik: '',
    renk: '',
    uzunluk: '',
    adet: '',
    kabarcik: '', // New field
    teslim_tarihi: '',
    notlar: ''
  };

  const [formData, setFormData] = useState(initialFormState);

  const resetForm = () => {
    setFormData(initialFormState);
    setShowForm(false);
    setEditingId(null);
  };

  const handleSubmit = async () => {
    if (!formData.adet || !currentUser || !currentUser.firebaseUid) {
      onMessage('Adet zorunludur ve kullanıcı girişi gereklidir.');
      return;
    }
    if (!baseTaleplerRef) return;

    const urun_detay: UrunDetay = {};
    if (formData.cap) urun_detay.cap = formData.cap;
    if (formData.renk) urun_detay.renk = formData.renk;
    if (formData.urun_tipi === 'boru' && formData.kalinlik) urun_detay.kalinlik = formData.kalinlik;
    if (formData.uzunluk) urun_detay.uzunluk = formData.uzunluk;
    if (formData.kabarcik) urun_detay.kabarcik = formData.kabarcik; // Save new field

    const adet = parseInt(formData.adet);

    const dataToSave = {
      talep_eden_kullanici_id: currentUser.firebaseUid,
      talep_eden_kullanici_adi: currentUser.username,
      urun_tipi: formData.urun_tipi,
      urun_detay,
      adet,
      durum: 'beklemede',
      teslim_tarihi: formData.teslim_tarihi || '',
      notlar: formData.notlar || '',
    };

    if (editingId) {
      if (!firestore) return;
      const docRef = doc(firestore, 'icTalepler', editingId);
      const originalTalep = talepler?.find(t => t.id === editingId);

      const isPreparing = originalTalep?.durum === 'hazirlaniyor';

      const updateData: any = {
        ...dataToSave,
        talep_eden_kullanici_id: originalTalep?.talep_eden_kullanici_id || currentUser.firebaseUid,
        talep_eden_kullanici_adi: originalTalep?.talep_eden_kullanici_adi || currentUser.username,
        durum: originalTalep?.durum || 'beklemede',
      };

      // If editing while in 'hazirlaniyor', mark as revision pending and save previous data
      if (isPreparing) {
        updateData.revision_pending = true;
        updateData.last_revision_date = new Date().toISOString();
        // Save relevant fields to previous_data
        updateData.previous_data = {
          adet: originalTalep?.adet,
          urun_detay: originalTalep?.urun_detay,
          notlar: originalTalep?.notlar,
          teslim_tarihi: originalTalep?.teslim_tarihi
        };
      }

      updateDocumentNonBlocking(docRef, updateData);
      onMessage(isPreparing ? 'Talep revize edildi, üretim uyarılacak.' : 'Talep güncellendi');
    } else {
      // Create new request with Sequential ID logic
      if (!firestore) return;

      try {
        await runTransaction(firestore, async (transaction) => {
          const counterRef = doc(firestore, 'settings', 'counters');
          const counterDoc = await transaction.get(counterRef);

          let newCounter = 1;
          if (counterDoc.exists()) {
            const data = counterDoc.data();
            newCounter = (data.internalRequestCount || 0) + 1;
          }

          // Format: DLDİ 001
          const talepNo = `DLDİ ${newCounter.toString().padStart(3, '0')}`;

          // Create the new request document
          const newTalepRef = doc(collection(firestore, 'icTalepler'));
          transaction.set(newTalepRef, {
            ...dataToSave,
            talep_tarihi: new Date().toISOString(),
            talep_no: talepNo,
          });

          // Update the counter
          transaction.set(counterRef, { internalRequestCount: newCounter }, { merge: true });
        });
        onMessage(`İç talep başarıyla oluşturuldu.`);
      } catch (error: any) {
        console.error("Error creating request:", error);
        onMessage(`Hata oluştu: ${error.message}`);
      }
    }
    resetForm();
  };

  const handleEdit = (talep: IcTalepType) => {
    setFormData({
      urun_tipi: talep.urun_tipi,
      cap: talep.urun_detay.cap || '',
      kalinlik: talep.urun_detay.kalinlik || '',
      renk: talep.urun_detay.renk || '',
      uzunluk: talep.urun_detay.uzunluk || '',
      kabarcik: talep.urun_detay.kabarcik || '', // Load new field
      adet: talep.adet.toString(),
      teslim_tarihi: talep.teslim_tarihi ? new Date(talep.teslim_tarihi).toISOString().split('T')[0] : '',
      notlar: talep.notlar || ''
    });
    setEditingId(talep.id);
    setShowForm(true);
  };

  const handleStatusChange = async (id: string, newStatus: IcTalepType['durum']) => {
    if (!firestore) return;

    if (newStatus === 'tamamlandi') {
      const talep = talepler?.find(t => t.id === id);
      if (!talep) {
        onMessage("Talep bulunamadı.");
        return;
      }

      try {
        await runTransaction(firestore, async (transaction) => {
          const stokCollectionName = talep.urun_tipi === 'boru' ? 'boruStok' : 'cubukStok';
          const stokRef = collection(firestore, stokCollectionName);

          const queryConstraints: QueryConstraint[] = [];
          if (talep.urun_detay.cap) queryConstraints.push(where('cap', '==', talep.urun_detay.cap));
          if (talep.urun_detay.renk) queryConstraints.push(where('color', '==', talep.urun_detay.renk));
          if (talep.urun_tipi === 'cubuk' && talep.urun_detay.kabarcik) queryConstraints.push(where('bubble', '==', talep.urun_detay.kabarcik)); // Add bubble check for rods if needed, though strictly 'cubuk' might not standardly use it in stock query unless defined. kept as is for now or added if strict stock match needed. For now sticking to existing strict logic plus potential bubble.

          if (talep.urun_tipi === 'boru' && talep.urun_detay.kalinlik) {
            queryConstraints.push(where('thickness', '==', talep.urun_detay.kalinlik));
          }

          if (queryConstraints.length === 0) {
            onMessage("Stoktan düşülecek ürün detayları eksik. Ürün özel üretildi olarak varsayıldı.");
            const talepRef = doc(firestore, 'icTalepler', id);
            transaction.update(talepRef, { durum: 'tamamlandi' });
            return;
          }

          queryConstraints.push(limit(1));
          const finalQuery = query(stokRef, ...queryConstraints);

          const stokDocs = await getDocs(finalQuery);

          if (stokDocs.empty) {
            onMessage("Stokta uygun ürün bulunamadı. Ürün özel üretildi olarak varsayıldı.");
            const talepRef = doc(firestore, 'icTalepler', id);
            transaction.update(talepRef, { durum: 'tamamlandi' });
          } else {
            const stokDoc = stokDocs.docs[0];
            const stokData = stokDoc.data() as BoruStok | CubukStok;
            if (stokData.adet < talep.adet) {
              throw new Error(`Stok yetersiz. Stokta ${stokData.adet} adet var, talep edilen ${talep.adet}.`);
            }
            const newAdet = stokData.adet - talep.adet;
            transaction.update(stokDoc.ref, { adet: newAdet });

            const talepRef = doc(firestore, 'icTalepler', id);
            transaction.update(talepRef, { durum: 'tamamlandi' });
          }
        });
        onMessage(`Talep tamamlandı ve stok güncellendi.`);
      } catch (error: any) {
        onMessage(`Hata: ${error.message}`);
      }
    } else {
      const talepRef = doc(firestore, 'icTalepler', id);
      updateDocumentNonBlocking(talepRef, { durum: newStatus });
      onMessage(`Talep durumu güncellendi: ${getStatusLabel(newStatus)}`);
    }
  };

  const handleApproveRevision = async (id: string) => {
    if (!firestore) return;
    const talepRef = doc(firestore, 'icTalepler', id);
    updateDocumentNonBlocking(talepRef, { revision_pending: false });
    onMessage('Revizyon onaylandı, üretime devam edilebilir.');
  };

  const handleDelete = async (id: string) => {
    if (!firestore) return;
    const docRef = doc(firestore, 'icTalepler', id);
    deleteDocumentNonBlocking(docRef);
    onMessage('Talep silindi');
  };

  const getStatusBadge = (durum: string) => {
    const badges = {
      beklemede: { bg: 'bg-yellow-100 dark:bg-yellow-900/50', text: 'text-yellow-700 dark:text-yellow-300', icon: Clock },
      hazirlaniyor: { bg: 'bg-blue-100 dark:bg-blue-900/50', text: 'text-blue-700 dark:text-blue-300', icon: PackageIcon },
      sevkiyata_hazir: { bg: 'bg-indigo-100 dark:bg-indigo-900/50', text: 'text-indigo-700 dark:text-indigo-300', icon: Truck },
      tamamlandi: { bg: 'bg-green-100 dark:bg-green-900/50', text: 'text-green-700 dark:text-green-300', icon: Check },
      iptal: { bg: 'bg-red-100 dark:bg-red-900/50', text: 'text-red-700 dark:text-red-300', icon: XCircle }
    };
    const config = badges[durum as keyof typeof badges] || badges.beklemede;
    const Icon = config.icon;
    return (
      <span className={`px-3 py-1 rounded-full text-xs font-medium ${config.bg} ${config.text} flex items-center gap-1`}>
        <Icon size={14} />
        {getStatusLabel(durum)}
      </span>
    );
  };

  const getStatusLabel = (durum: string) => {
    const labels = {
      beklemede: 'Beklemede',
      hazirlaniyor: 'Hazırlanıyor',
      sevkiyata_hazir: 'Teslim Bekliyor',
      tamamlandi: 'Tamamlandı',
      iptal: 'İptal'
    };
    return labels[durum as keyof typeof labels] || 'Bilinmiyor';
  };

  // Helper to render diff value
  const RenderDiff = ({ oldVal, newVal, label, suffix = '' }: { oldVal: any, newVal: any, label: string, suffix?: string }) => {
    if (oldVal === newVal || (oldVal === undefined && newVal === undefined)) {
      return <p><strong>{label}:</strong> {newVal} {suffix}</p>;
    }
    return (
      <div className="flex flex-col sm:flex-row sm:gap-2">
        <p className="opacity-50 line-through text-xs sm:text-sm"><strong>{label}:</strong> {oldVal || '-'} {suffix}</p>
        <p className="text-green-600 font-bold"><strong>{label}:</strong> {newVal || '-'} {suffix} (YENİ)</p>
      </div>
    );
  };

  // Helper for Detail Diff
  const RenderDetailDiff = ({ oldDetay, newDetay, tip }: { oldDetay: UrunDetay, newDetay: UrunDetay, tip: string }) => {
    // If complete match or no old data, return standard view
    const oldStr = formatUrunDetay(oldDetay || {}, tip);
    const newStr = formatUrunDetay(newDetay, tip);

    if (oldStr === newStr) return <p className="col-span-2"><strong>Detay:</strong> {newStr}</p>;

    return (
      <div className="col-span-2 flex flex-col gap-1 mt-1 p-2 bg-yellow-50 dark:bg-yellow-900/10 rounded border border-yellow-200 dark:border-yellow-800">
        <span className="text-xs font-semibold text-muted-foreground">Detay Değişikliği:</span>
        <span className="line-through opacity-60 text-xs">{oldStr}</span>
        <span className="text-sm font-bold text-green-600 block">{newStr}</span>
      </div>
    );
  };

  const formatUrunDetay = (detay: UrunDetay, tip: string) => {
    const parts = [];
    if (detay.cap) parts.push(`Ø${detay.cap}`);
    if (tip === 'boru' && detay.kalinlik) parts.push(`Kalınlık: ${detay.kalinlik}`);
    if (detay.renk) parts.push(detay.renk);
    if (detay.uzunluk) parts.push(`Boy: ${detay.uzunluk}mm`);
    if (detay.kabarcik && detay.kabarcik !== 'yok') parts.push(`Kabarcıklı`); // Show bubble if exists
    return parts.join(' | ') || '-';
  };

  const renderTalepKarti = (talep: IcTalepType) => (
    <Card key={talep.id}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between mb-3">
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <h3 className="text-lg font-semibold">{talep.talep_eden_kullanici_adi}</h3>
              {getStatusBadge(talep.durum)}
              {/* Revision Approved Badge for Requester */}
              {talep.previous_data && !(talep as any).revision_pending && (
                <span className="bg-green-100 text-green-800 text-xs px-2 py-0.5 rounded border border-green-200 dark:bg-green-900/30 dark:text-green-300">
                  Revizyon Onaylandı
                </span>
              )}
            </div>

            {(talep.previous_data) ? (
              // Render Diff View if history exists
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-muted-foreground">
                <p><strong>Ürün:</strong> {talep.urun_tipi === 'boru' ? 'Boru' : 'Çubuk'}</p>
                <RenderDiff oldVal={talep.previous_data.adet} newVal={talep.adet} label="Adet" />

                <RenderDetailDiff oldDetay={talep.previous_data.urun_detay as UrunDetay} newDetay={talep.urun_detay} tip={talep.urun_tipi} />

                <p><strong>Talep Tarihi:</strong> {new Date(talep.talep_tarihi).toLocaleDateString('tr-TR')}</p>

                {/* Date Diff */}
                {(talep.previous_data.teslim_tarihi !== talep.teslim_tarihi) ? (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <span className="line-through opacity-50 text-xs">Eski Teslim: {talep.previous_data.teslim_tarihi ? new Date(talep.previous_data.teslim_tarihi).toLocaleDateString('tr-TR') : '-'}</span>
                    <span className="font-bold text-green-600">Yeni Teslim: {talep.teslim_tarihi ? new Date(talep.teslim_tarihi).toLocaleDateString('tr-TR') : '-'}</span>
                  </div>
                ) : (
                  talep.teslim_tarihi && <p><strong>İstenen Teslim:</strong> {new Date(talep.teslim_tarihi).toLocaleDateString('tr-TR')}</p>
                )}

                {/* Notes Diff */}
                {(talep.previous_data.notlar !== talep.notlar) ? (
                  <div className="col-span-2">
                    <span className="line-through opacity-50 text-xs block">Eski Not: {talep.previous_data.notlar || '-'}</span>
                    <span className="font-bold text-green-600 block">Yeni Not: {talep.notlar}</span>
                  </div>
                ) : (
                  talep.notlar && <p className="col-span-2"><strong>Not:</strong> {talep.notlar}</p>
                )}
              </div>
            ) : (
              // Standard View
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-muted-foreground">
                <p><strong>Ürün:</strong> {talep.urun_tipi === 'boru' ? 'Boru' : 'Çubuk'}</p>
                <p><strong>Adet:</strong> {talep.adet}</p>
                <p className="col-span-2"><strong>Detay:</strong> {formatUrunDetay(talep.urun_detay, talep.urun_tipi)}</p>
                <p><strong>Talep Tarihi:</strong> {new Date(talep.talep_tarihi).toLocaleDateString('tr-TR')}</p>
                {talep.teslim_tarihi && (
                  <p><strong>İstenen Teslim:</strong> {new Date(talep.teslim_tarihi).toLocaleDateString('tr-TR')}</p>
                )}
                {talep.notlar && (
                  <p className="col-span-2"><strong>Not:</strong> {talep.notlar}</p>
                )}
              </div>
            )}

          </div>

          <div className="flex flex-col gap-2 ml-4">
            {currentUser?.permissions.icTalepler.edit && talep.durum === 'beklemede' && permissions.edit && (
              <>
                <Button onClick={() => handleStatusChange(talep.id, 'hazirlaniyor')} size="sm"><PackageIcon size={14} /> Hazırla</Button>
                <Button onClick={() => handleStatusChange(talep.id, 'iptal')} size="sm" variant="destructive"><XCircle size={14} /> İptal</Button>
              </>
            )}

            {/* Revision Warning Block */}
            {talep.durum === 'hazirlaniyor' && (talep as any).revision_pending && (
              <div className="bg-red-100 border border-red-400 text-red-700 px-3 py-2 rounded relative mb-2 animate-pulse dark:bg-red-900/50 dark:border-red-600 dark:text-red-200">
                <strong className="block font-bold items-center flex gap-2"><XCircle size={16} /> DİKKAT: REVİZE EDİLDİ</strong>
                <span className="text-xs">Sipariş detayları değiştirildi. Lütfen kontrol edin.</span>

                {/* Show Approve button ONLY if user is NOT the requester (i.e. Production/Admin) */}
                {permissions.edit && currentUser?.firebaseUid !== talep.talep_eden_kullanici_id && (
                  <Button onClick={() => handleApproveRevision(talep.id)} size="sm" variant="destructive" className="w-full mt-2">
                    Revizyonu Onayla
                  </Button>
                )}

                {/* Show Waiting Message if user IS the requester */}
                {currentUser?.firebaseUid === talep.talep_eden_kullanici_id && (
                  <div className="mt-2 text-xs font-semibold bg-white/50 p-1 rounded text-center">
                    Revizyon onayı bekleniyor...
                  </div>
                )}
              </div>
            )}

            {currentUser?.permissions.icTalepler.edit && talep.durum === 'hazirlaniyor' && permissions.edit && !(talep as any).revision_pending && (
              <>
                <Button onClick={() => handleStatusChange(talep.id, 'sevkiyata_hazir')} size="sm" className="bg-indigo-600 hover:bg-indigo-700 text-white"><Check size={14} className="mr-1" /> Üretimi Tamamla</Button>
                <Button onClick={() => handleStatusChange(talep.id, 'beklemede')} size="sm" variant="secondary"><Clock size={14} /> Beklemeye Al</Button>
              </>
            )}
            {/* Logic for 'Tamamla' (Confirm Receipt) - likely available to Viewers (Requesters) or Admins? 
                Assuming the Requester confirms receipt. Or anyone with Edit. 
                Let's use Edit permission for now as a safe default, or View if it's their own? 
                Keeping uniform with permissions.edit */}
            {talep.durum === 'sevkiyata_hazir' && (permissions.edit || currentUser?.firebaseUid === talep.talep_eden_kullanici_id) && (
              <Button onClick={() => handleStatusChange(talep.id, 'tamamlandi')} size="sm" className="bg-green-600 hover:bg-green-700 w-full"><Check size={14} className="mr-2" /> Teslim Aldım (Tamamla)</Button>
            )}
            {permissions.edit && (talep.durum === 'beklemede' || talep.durum === 'hazirlaniyor') && <Button onClick={() => handleEdit(talep)} size="sm" variant="secondary"><Edit2 size={14} /> Düzenle</Button>}
            {permissions.delete && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button size="sm" variant="ghost" className="text-red-500 hover:text-red-600"><X size={14} /> Sil</Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Bu işlem geri alınamaz. İç talep kalıcı olarak silinecektir.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>İptal</AlertDialogCancel>
                    <AlertDialogAction onClick={() => handleDelete(talep.id)} className="bg-red-600 hover:bg-red-700">Sil</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );

  if (loadingTalepler) {
    return <div className="text-center py-8 text-muted-foreground">Yükleniyor...</div>;
  }

  if (showArchive) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" className="pl-0" onClick={() => setShowArchive(false)}>
            <ChevronLeft className="mr-2 h-4 w-4" /> Geri Dön (Aktif Talepler)
          </Button>
          <h2 className="text-2xl font-bold flex items-center gap-2"><Archive /> İç Talep Arşivi</h2>
        </div>

        <div className="bg-white dark:bg-zinc-900 p-4 rounded-lg shadow-sm border space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Başlangıç Tarihi</label>
              <Input type="date" value={archiveStartDate} onChange={(e) => setArchiveStartDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Bitiş Tarihi</label>
              <Input type="date" value={archiveEndDate} onChange={(e) => setArchiveEndDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Talep Eden / Ürün</label>
              <Input placeholder="İsim veya ürün tipi ile ara..." value={archiveSearchTerm} onChange={(e) => setArchiveSearchTerm(e.target.value)} />
            </div>
          </div>

          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Talep Eden</TableHead>
                      <TableHead>Ürün</TableHead>
                      <TableHead>Adet</TableHead>
                      <TableHead>Detay</TableHead>
                      <TableHead>Talep Tarihi</TableHead>
                      <TableHead>Durum</TableHead>
                      <TableHead className="text-right">İşlemler</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {archiveFilteredRequests.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center h-24 text-muted-foreground">
                          Arşivde kayıt bulunamadı.
                        </TableCell>
                      </TableRow>
                    ) : (
                      archiveFilteredRequests.map(talep => (
                        <TableRow key={talep.id}>
                          <TableCell>{talep.talep_eden_kullanici_adi}</TableCell>
                          <TableCell className="uppercase">{talep.urun_tipi}</TableCell>
                          <TableCell>{talep.adet}</TableCell>
                          <TableCell className="text-xs">
                            <div className="flex flex-col gap-1">
                              {talep.urun_detay.cap && <span>Çap: Ø{talep.urun_detay.cap}</span>}
                              {talep.urun_detay.kalinlik && <span>Et: {talep.urun_detay.kalinlik}</span>}
                              {talep.urun_detay.uzunluk && <span>Boy: {talep.urun_detay.uzunluk}</span>}
                              {talep.urun_detay.renk && <span>Renk: {talep.urun_detay.renk}</span>}
                            </div>
                          </TableCell>
                          <TableCell>{new Date(talep.talep_tarihi).toLocaleDateString()}</TableCell>
                          <TableCell>
                            {talep.durum === 'iptal'
                              ? <span className="bg-red-100 text-red-800 text-xs px-2 py-1 rounded dark:bg-red-900/30 dark:text-red-300">İptal</span>
                              : <span className="bg-green-100 text-green-800 text-xs px-2 py-1 rounded dark:bg-green-900/30 dark:text-green-300">Tamamlandı</span>}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button variant="outline" size="sm" onClick={() => setSelectedArchiveRequest(talep)}>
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
                                      <AlertDialogAction onClick={() => handleDelete(talep.id)} className="bg-red-600 hover:bg-red-700">Sil</AlertDialogAction>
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

          {/* Details Dialog */}
          <Dialog open={!!selectedArchiveRequest} onOpenChange={(open) => !open && setSelectedArchiveRequest(null)}>
            <DialogContent className="max-w-3xl">
              <DialogHeader>
                <DialogTitle>İç Talep Detayı: {selectedArchiveRequest?.talep_no || '-'}</DialogTitle>
                <DialogDescription>{selectedArchiveRequest?.talep_eden_kullanici_adi}</DialogDescription>
              </DialogHeader>
              {selectedArchiveRequest && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4 text-sm border p-4 rounded-md">
                    <div><span className="font-semibold">Talep Eden:</span> {selectedArchiveRequest.talep_eden_kullanici_adi}</div>
                    <div><span className="font-semibold">Tarih:</span> {new Date(selectedArchiveRequest.talep_tarihi).toLocaleString()}</div>
                    <div><span className="font-semibold">Ürün Tipi:</span> <span className="uppercase">{selectedArchiveRequest.urun_tipi}</span></div>
                    <div><span className="font-semibold">Adet:</span> {selectedArchiveRequest.adet}</div>
                    <div><span className="font-semibold">Durum:</span> {selectedArchiveRequest.durum}</div>
                    {selectedArchiveRequest.teslim_tarihi && <div><span className="font-semibold">Teslim Tarihi:</span> {new Date(selectedArchiveRequest.teslim_tarihi).toLocaleDateString()}</div>}
                  </div>

                  <div className="border rounded-md p-4">
                    <h4 className="font-semibold mb-2 text-sm">Ürün Detayları</h4>
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      {selectedArchiveRequest.urun_detay.cap && <div><span className="text-muted-foreground">Çap:</span> Ø{selectedArchiveRequest.urun_detay.cap}</div>}
                      {selectedArchiveRequest.urun_detay.kalinlik && <div><span className="text-muted-foreground">Kalınlık (Et):</span> {selectedArchiveRequest.urun_detay.kalinlik} mm</div>}
                      {selectedArchiveRequest.urun_detay.uzunluk && <div><span className="text-muted-foreground">Boy:</span> {selectedArchiveRequest.urun_detay.uzunluk} mm</div>}
                      {selectedArchiveRequest.urun_detay.renk && <div><span className="text-muted-foreground">Renk:</span> {selectedArchiveRequest.urun_detay.renk}</div>}
                      {selectedArchiveRequest.urun_detay.kabarcik && <div><span className="text-muted-foreground">Kabarcık:</span> {selectedArchiveRequest.urun_detay.kabarcik === 'var' ? 'Var' : 'Yok'}</div>}
                    </div>
                  </div>

                  {selectedArchiveRequest.notlar && (
                    <div className="bg-muted p-3 rounded text-sm">
                      <span className="font-semibold">Notlar:</span> {selectedArchiveRequest.notlar}
                    </div>
                  )}
                </div>
              )}
              <DialogFooter>
                <Button onClick={() => setSelectedArchiveRequest(null)}>Kapat</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold">İç Talep Yönetimi</h2>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setShowArchive(true)}>
            <Archive className="mr-2 h-4 w-4" /> Arşiv
          </Button>
          {permissions.add && <Button onClick={() => { resetForm(); setShowForm(true); }}><Plus size={20} /> Yeni Talep</Button>}
        </div>
      </div>

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-md"> {/* Reduced width for vertical form */}
          <DialogHeader>
            <DialogTitle>{editingId ? 'Talep Düzenle' : 'Yeni İç Talep Oluştur'}</DialogTitle>
          </DialogHeader>
          <div className="py-4 space-y-4 max-h-[70vh] overflow-y-auto pr-2">

            {/* 1. Urun Tipi */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Ürün Tipi *</label>
              <Select value={formData.urun_tipi} onValueChange={(v) => setFormData({ ...formData, urun_tipi: v as any })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="boru">Boru</SelectItem>
                  <SelectItem value="cubuk">Çubuk</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* 2. Adet */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Adet *</label>
              <Input type="number" value={formData.adet} onChange={(e) => setFormData({ ...formData, adet: e.target.value })} min="1" />
            </div>

            {/* 3. Cap / Ebat */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Çap / Ebat</label>
              <Input value={formData.cap} onChange={(e) => setFormData({ ...formData, cap: e.target.value })} placeholder={formData.urun_tipi === 'boru' ? 'Örn: 50' : 'Örn: 10'} />
            </div>

            {/* Kalinlik (Conditional) - Kept near Cap for context, but vertically stacked */}
            {formData.urun_tipi === 'boru' && (
              <div className="space-y-2">
                <label className="text-sm font-medium">Kalınlık (mm)</label>
                <Input value={formData.kalinlik} onChange={(e) => setFormData({ ...formData, kalinlik: e.target.value })} placeholder="Örn: 3" />
              </div>
            )}

            {/* 4. Boy */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Boy (mm)</label>
              <Input value={formData.uzunluk} onChange={(e) => setFormData({ ...formData, uzunluk: e.target.value })} placeholder={'Örn: 2000'} />
            </div>

            {/* 5. Renk */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Renk</label>
              <Input value={formData.renk} onChange={(e) => setFormData({ ...formData, renk: e.target.value })} placeholder="Örn: Şeffaf, Siyah" />
            </div>

            {/* 6. Kabarcik (New Field) */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Kabarcık</label>
              <Select value={formData.kabarcik} onValueChange={(v) => setFormData({ ...formData, kabarcik: v })}>
                <SelectTrigger><SelectValue placeholder="Seçiniz" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="yok">Yok (Düz)</SelectItem>
                  <SelectItem value="var">Var (Kabarcıklı)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* 7. Teslim Tarihi */}
            <div className="space-y-2">
              <label className="text-sm font-medium">İstenen Teslim Tarihi</label>
              <Input type="date" value={formData.teslim_tarihi} onChange={(e) => setFormData({ ...formData, teslim_tarihi: e.target.value })} />
            </div>

            {/* 8. Notlar */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Notlar</label>
              <Textarea value={formData.notlar} onChange={(e) => setFormData({ ...formData, notlar: e.target.value })} placeholder="Talep ile ilgili notlar..." />
            </div>

          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={resetForm}>İptal</Button>
            <Button onClick={handleSubmit}>{editingId ? 'Güncelle' : 'Talep Oluştur'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      <Tabs defaultValue="beklemede" className="w-full">
        <TabsList>
          <TabsTrigger value="beklemede">Beklemede ({talepler?.filter(s => s.durum === 'beklemede').length ?? 0})</TabsTrigger>
          <TabsTrigger value="hazirlaniyor">Hazırlanıyor ({talepler?.filter(s => s.durum === 'hazirlaniyor').length ?? 0})</TabsTrigger>
          <TabsTrigger value="teslim_edilenler">Teslim Bekleyen ({talepler?.filter(s => s.durum === 'sevkiyata_hazir').length ?? 0})</TabsTrigger>
        </TabsList>
        <TabsContent value="beklemede" className="pt-4 grid gap-4">
          {talepler?.filter(s => s.durum === 'beklemede').map(renderTalepKarti)}
          {(talepler?.filter(s => s.durum === 'beklemede').length ?? 0) === 0 && <p className="text-center text-muted-foreground py-8">Beklemede talep yok.</p>}
        </TabsContent>
        <TabsContent value="hazirlaniyor" className="pt-4 grid gap-4">
          {talepler?.filter(s => s.durum === 'hazirlaniyor').map(renderTalepKarti)}
          {(talepler?.filter(s => s.durum === 'hazirlaniyor').length ?? 0) === 0 && <p className="text-center text-muted-foreground py-8">Hazırlanan talep yok.</p>}
        </TabsContent>
        <TabsContent value="teslim_edilenler" className="pt-4 grid gap-4">
          {talepler?.filter(s => s.durum === 'sevkiyata_hazir').map(renderTalepKarti)}
          {(talepler?.filter(s => s.durum === 'sevkiyata_hazir').length ?? 0) === 0 && <p className="text-center text-muted-foreground py-8">Teslim bekleyen talep yok.</p>}
        </TabsContent>
      </Tabs>
    </div>
  );
}
