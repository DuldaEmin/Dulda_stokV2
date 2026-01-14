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
  XCircle, Truck, Factory
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Card, CardContent } from '@/components/ui/card';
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

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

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
      const updateData = {
        ...dataToSave,
        talep_eden_kullanici_id: originalTalep?.talep_eden_kullanici_id || currentUser.firebaseUid,
        talep_eden_kullanici_adi: originalTalep?.talep_eden_kullanici_adi || currentUser.username,
        durum: originalTalep?.durum || 'beklemede',
      };
      updateDocumentNonBlocking(docRef, updateData);
      onMessage('Talep güncellendi');
    } else {
      addDocumentNonBlocking(baseTaleplerRef, {
        ...dataToSave,
        talep_tarihi: new Date().toISOString(),
      });
      onMessage('İç talep başarıyla oluşturuldu.');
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
          if (talep.urun_tipi === 'fcubuk' && talep.urun_detay.kabarcik) queryConstraints.push(where('bubble', '==', talep.urun_detay.kabarcik)); // Add bubble check for rods if needed, though strictly 'cubuk' might not standardly use it in stock query unless defined. kept as is for now or added if strict stock match needed. For now sticking to existing strict logic plus potential bubble.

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
      tamamlandi: 'Tamamlandı',
      iptal: 'İptal'
    };
    return labels[durum as keyof typeof labels] || 'Bilinmiyor';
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
            </div>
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
          </div>

          <div className="flex flex-col gap-2 ml-4">
            {currentUser?.permissions.icTalepler.edit && talep.durum === 'beklemede' && permissions.edit && (
              <>
                <Button onClick={() => handleStatusChange(talep.id, 'hazirlaniyor')} size="sm"><PackageIcon size={14} /> Hazırla</Button>
                <Button onClick={() => handleStatusChange(talep.id, 'iptal')} size="sm" variant="destructive"><XCircle size={14} /> İptal</Button>
              </>
            )}
            {currentUser?.permissions.icTalepler.edit && talep.durum === 'hazirlaniyor' && permissions.edit && (
              <>
                <Button onClick={() => handleStatusChange(talep.id, 'tamamlandi')} size="sm" className="bg-green-600 hover:bg-green-700"><Truck size={14} /> Tamamla</Button>
                <Button onClick={() => handleStatusChange(talep.id, 'beklemede')} size="sm" variant="secondary"><Clock size={14} /> Beklet</Button>
              </>
            )}
            {permissions.edit && talep.durum === 'beklemede' && <Button onClick={() => handleEdit(talep)} size="sm" variant="secondary"><Edit2 size={14} /> Düzenle</Button>}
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

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold">İç Talep Yönetimi</h2>
        {permissions.add && <Button onClick={() => { resetForm(); setShowForm(true); }}><Plus size={20} /> Yeni Talep</Button>}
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
          <TabsTrigger value="tamamlandi">Geçmiş ({talepler?.filter(s => ['tamamlandi', 'iptal'].includes(s.durum)).length ?? 0})</TabsTrigger>
        </TabsList>
        <TabsContent value="beklemede" className="pt-4 grid gap-4">
          {talepler?.filter(s => s.durum === 'beklemede').map(renderTalepKarti)}
          {(talepler?.filter(s => s.durum === 'beklemede').length ?? 0) === 0 && <p className="text-center text-muted-foreground py-8">Beklemede talep yok.</p>}
        </TabsContent>
        <TabsContent value="hazirlaniyor" className="pt-4 grid gap-4">
          {talepler?.filter(s => s.durum === 'hazirlaniyor').map(renderTalepKarti)}
          {(talepler?.filter(s => s.durum === 'hazirlaniyor').length ?? 0) === 0 && <p className="text-center text-muted-foreground py-8">Hazırlanan talep yok.</p>}
        </TabsContent>
        <TabsContent value="tamamlandi" className="pt-4 grid gap-4">
          {talepler?.filter(s => ['tamamlandi', 'iptal'].includes(s.durum)).map(renderTalepKarti)}
          {(talepler?.filter(s => ['tamamlandi', 'iptal'].includes(s.durum)).length ?? 0) === 0 && <p className="text-center text-muted-foreground py-8">Geçmiş talep yok.</p>}
        </TabsContent>
      </Tabs>
    </div>
  );
}
