'use client';
import { useState, useMemo } from 'react';
import { useFirestore, useCollection, useDoc, useMemoFirebase } from '@/firebase';
import { collection, doc, query, where } from 'firebase/firestore';
import { addDocumentNonBlocking, updateDocumentNonBlocking, deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import type { Musteri as MusteriType, Siparis, Proforma, SiparisUrun, ProformaAyar } from '@/lib/types';
import type { ActionPermissions } from '@/contexts/AuthContext';
import {
  PlusCircle, Edit, Trash2, X, Save, User, Mail, Phone, MapPin, FileText, ChevronDown, Search, Eye, FileDown, Percent
} from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import { Label } from './ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { exportProformaToPdf } from '@/lib/export-pdf';


interface Props {
  onMessage: (msg: string) => void;
  permissions: ActionPermissions;
}

export function Musteriler({ onMessage, permissions }: Props) {
  const firestore = useFirestore();
  const musterilerRef = useMemoFirebase(() => firestore ? collection(firestore, 'musteriler') : null, [firestore]);
  const { data: musteriler, isLoading } = useCollection<MusteriType>(musterilerRef);

  const siparislerRef = useMemoFirebase(() => firestore ? collection(firestore, 'siparisler') : null, [firestore]);
  const proformaRef = useMemoFirebase(() => firestore ? collection(firestore, 'proformalar') : null, [firestore]);
  const settingsRef = useMemoFirebase(() => firestore ? doc(firestore, 'proformaAyarlari', 'default') : null, [firestore]);
  const { data: proformaSettings } = useDoc<ProformaAyar>(settingsRef);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingMusteri, setEditingMusteri] = useState<MusteriType | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeCollapsible, setActiveCollapsible] = useState<string | null>(null);

  const initialFormState: Partial<MusteriType> = { ad: '', yetkili_kisi: '', telefon: '', email: '', adres: '', notlar: '', iskontoOrani: 0 };
  const [formData, setFormData] = useState(initialFormState);

  const handleOpenForm = (musteri: MusteriType | null) => {
    if (musteri) {
      setEditingMusteri(musteri);
      setFormData({
        ...musteri,
        iskontoOrani: musteri.iskontoOrani ?? 0,
      });
    } else {
      setEditingMusteri(null);
      setFormData(initialFormState);
    }
    setIsFormOpen(true);
  };

  const handleCloseForm = () => {
    setIsFormOpen(false);
    setEditingMusteri(null);
    setFormData(initialFormState);
  };

  const handleSubmit = () => {
    if (!formData.ad) {
      onMessage('Müşteri adı zorunludur.');
      return;
    }
    if (!musterilerRef || !firestore) return;
    
    const dataToSave = {
      ...formData,
      iskontoOrani: Number(formData.iskontoOrani) || 0
    };

    if (editingMusteri) {
      const docRef = doc(firestore, 'musteriler', editingMusteri.id);
      updateDocumentNonBlocking(docRef, dataToSave);
      onMessage('Müşteri başarıyla güncellendi.');
    } else {
      addDocumentNonBlocking(musterilerRef, dataToSave);
      onMessage('Müşteri başarıyla eklendi.');
    }
    handleCloseForm();
  };

  const handleDelete = (id: string) => {
    if (!firestore) return;
    const docRef = doc(firestore, 'musteriler', id);
    deleteDocumentNonBlocking(docRef);
    onMessage('Müşteri silindi.');
  };
  
  const filteredData = useMemo(() => {
    return musteriler?.filter(item => 
      !searchTerm || item.ad.toLowerCase().includes(searchTerm.toLowerCase())
    ) ?? [];
  }, [musteriler, searchTerm]);
  
  const { data: siparislerData } = useCollection<Siparis>(
      useMemoFirebase(() => {
          if (!activeCollapsible || !siparislerRef) return null;
          return query(siparislerRef, where('musteri_id', '==', activeCollapsible));
      }, [activeCollapsible, siparislerRef])
  );
  
  const { data: proformalarData } = useCollection<Proforma>(proformaRef);


  const getStatusLabel = (durum: string) => {
    const labels: { [key: string]: string } = {
        beklemede: 'Beklemede',
        hazirlaniyor: 'Hazırlanıyor',
        tamamlandi: 'Tamamlandı',
        iptal: 'İptal'
    };
    return labels[durum] || 'Bilinmiyor';
  };

  const formatUrunDetay = (urun: SiparisUrun) => {
    const { urun_tipi, urun_detay } = urun;
    const parts = [];
    if (urun_detay.cap) parts.push(`Ø${urun_detay.cap}`);
    if (urun_tipi === 'boru' && urun_detay.kalinlik) parts.push(`Kalınlık: ${urun_detay.kalinlik}`);
    if (urun_detay.renk) parts.push(urun_detay.renk);
    if (urun_detay.uzunluk) parts.push(`Boy: ${urun_detay.uzunluk}mm`);
    
    const tip = urun_tipi === 'boru' ? 'Boru' : 'Çubuk';
    
    return `${urun.adet} Adet ${tip} - ${parts.join(' | ') || '-'}`;
  };

    const handleDownloadPdf = async (siparis: Siparis) => {
    if (!siparis.proforma_no) {
        onMessage("Bu sipariş bir proformadan oluşturulmamış.");
        return;
    }
    const ilgiliProforma = proformalarData?.find(p => p.proformaNo === siparis.proforma_no);
    const musteri = musteriler?.find(m => m.id === siparis.musteri_id);

    if (ilgiliProforma && musteri) {
        await exportProformaToPdf(ilgiliProforma, musteri, proformaSettings, onMessage);
    } else {
        onMessage("PDF oluşturulamadı: İlgili proforma veya müşteri bilgisi bulunamadı.");
    }
  };


  if (isLoading) {
    return <div className="text-center py-8 text-muted-foreground">Müşteriler yükleniyor...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <h2 className="text-2xl font-bold flex items-center gap-2"><User /> Müşteri Yönetimi</h2>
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
            {permissions.add && <Button onClick={() => handleOpenForm(null)} className="shrink-0"><PlusCircle size={18} /> Yeni</Button>}
        </div>
      </div>

      <div className="space-y-4">
          {filteredData.length > 0 ? filteredData.map((musteri) => (
            <Collapsible key={musteri.id} onOpenChange={(isOpen) => setActiveCollapsible(isOpen ? musteri.id : null)}>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between p-4">
                  <div>
                    <CardTitle className="text-lg">{musteri.ad}</CardTitle>
                    <p className="text-sm text-muted-foreground">{musteri.yetkili_kisi || 'Yetkili belirtilmemiş'}</p>
                    <p className="text-xs text-muted-foreground">{musteri.telefon || musteri.email}</p>
                  </div>
                  <div className="flex items-center gap-1">
                      <CollapsibleTrigger asChild>
                        <Button size="sm" variant="ghost">
                            <ChevronDown className="h-4 w-4 transition-transform duration-200 data-[state=open]:rotate-180" />
                            Sipariş Geçmişi
                        </Button>
                      </CollapsibleTrigger>
                      {permissions.edit && <Button onClick={() => handleOpenForm(musteri)} size="icon" variant="ghost" title="Düzenle"><Edit size={16} className="text-blue-600" /></Button>}
                      {permissions.delete && 
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button size="icon" variant="ghost" title="Sil"><Trash2 size={16} className="text-red-600" /></Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                              <AlertDialogDescription>Bu işlem geri alınamaz. "{musteri.ad}" müşterisi kalıcı olarak silinecektir.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>İptal</AlertDialogCancel>
                              <AlertDialogAction onClick={() => handleDelete(musteri.id)} className="bg-destructive hover:bg-destructive/90">Sil</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      }
                  </div>
                </CardHeader>
                <CollapsibleContent>
                    <div className="p-4 border-t bg-muted/20">
                      <h4 className="font-semibold text-md mb-2">Sipariş Geçmişi: {musteri.ad}</h4>
                      {siparislerData === null ? (
                        <p className="text-sm text-muted-foreground text-center py-4">Yükleniyor...</p>
                      ) : siparislerData && siparislerData.length > 0 ? (
                      <div className="overflow-x-auto rounded-lg border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Tarih</TableHead>
                                    <TableHead>Sipariş Kodu</TableHead>
                                    <TableHead>Durum</TableHead>
                                    <TableHead className="text-right">İşlemler</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                              {siparislerData.map((siparis) => (
                                <TableRow key={siparis.id}>
                                    <TableCell className="font-medium">{new Date(siparis.siparis_tarihi).toLocaleDateString()}</TableCell>
                                    <TableCell>{siparis.proforma_no || siparis.id.substring(0, 6)}</TableCell>
                                    <TableCell>{getStatusLabel(siparis.durum)}</TableCell>
                                    <TableCell className="text-right">
                                        <Dialog>
                                            <DialogTrigger asChild>
                                                <Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button>
                                            </DialogTrigger>
                                            <DialogContent>
                                                <DialogHeader>
                                                <DialogTitle>Sipariş Detayı: {siparis.proforma_no || siparis.id.substring(0, 6)}</DialogTitle>
                                                <DialogDescription>{siparis.musteri_adi}</DialogDescription>
                                                </DialogHeader>
                                                <div className="space-y-4 py-4">
                                                <h4 className="font-semibold">Ürünler</h4>
                                                <ul className="space-y-2 list-disc list-inside bg-muted p-4 rounded-md">
                                                    {siparis.urunler.map((urun, index) => (
                                                    <li key={index}>{formatUrunDetay(urun)}</li>
                                                    ))}
                                                </ul>
                                                {siparis.notlar && <p><strong>Not:</strong> {siparis.notlar}</p>}
                                                </div>
                                            </DialogContent>
                                        </Dialog>
                                        {siparis.proforma_no && (
                                            <Button variant="ghost" size="icon" onClick={() => handleDownloadPdf(siparis)} title="Proforma PDF'ini İndir">
                                                <FileDown className="h-4 w-4" />
                                            </Button>
                                        )}
                                    </TableCell>
                                </TableRow>
                               ))}
                            </TableBody>
                        </Table>
                      </div>
                      ) : (
                        <p className="text-sm text-muted-foreground text-center py-4">Bu müşteriye ait sipariş bulunamadı.</p>
                      )}
                    </div>
                </CollapsibleContent>
              </Card>
            </Collapsible>
          )) : (
              <div className="text-center py-16 text-muted-foreground">
                  <p>Arama kriterlerine uygun müşteri bulunamadı.</p>
              </div>
          )}
      </div>

      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>{editingMusteri ? 'Müşteri Düzenle' : 'Yeni Müşteri Ekle'}</DialogTitle>
          </DialogHeader>
          <div className="py-4 space-y-4 max-h-[70vh] overflow-y-auto pr-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                  <Label htmlFor="ad"><User className="inline-block mr-1" size={14}/>Müşteri Adı *</Label>
                  <Input id="ad" value={formData.ad} onChange={(e) => setFormData({ ...formData, ad: e.target.value })} />
              </div>
              <div className="space-y-2">
                  <Label htmlFor="yetkili_kisi"><User className="inline-block mr-1" size={14}/>Yetkili Kişi</Label>
                  <Input id="yetkili_kisi" value={formData.yetkili_kisi || ''} onChange={(e) => setFormData({ ...formData, yetkili_kisi: e.target.value })} />
              </div>
              <div className="space-y-2">
                  <Label htmlFor="telefon"><Phone className="inline-block mr-1" size={14}/>Telefon</Label>
                  <Input id="telefon" type="tel" value={formData.telefon || ''} onChange={(e) => setFormData({ ...formData, telefon: e.target.value })} />
              </div>
              <div className="space-y-2">
                  <Label htmlFor="email"><Mail className="inline-block mr-1" size={14}/>Email</Label>
                  <Input id="email" type="email" value={formData.email || ''} onChange={(e) => setFormData({ ...formData, email: e.target.value })} />
              </div>
               <div className="space-y-2 md:col-span-2">
                <Label htmlFor="iskontoOrani"><Percent className="inline-block mr-1" size={14}/>İskonto Oranı (%)</Label>
                <Input id="iskontoOrani" type="number" value={formData.iskontoOrani || ''} onChange={(e) => setFormData({ ...formData, iskontoOrani: parseFloat(e.target.value) || 0 })} placeholder="0" />
            </div>
            </div>
            <div className="space-y-2">
                <Label htmlFor="adres"><MapPin className="inline-block mr-1" size={14}/>Adres</Label>
                <Textarea id="adres" value={formData.adres || ''} onChange={(e) => setFormData({ ...formData, adres: e.target.value })} />
            </div>
            <div className="space-y-2">
                <Label htmlFor="notlar"><FileText className="inline-block mr-1" size={14}/>Notlar</Label>
                <Textarea id="notlar" value={formData.notlar || ''} onChange={(e) => setFormData({ ...formData, notlar: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={handleCloseForm}>İptal</Button>
            <Button onClick={handleSubmit}><Save size={16} /> {editingMusteri ? 'Güncelle' : 'Kaydet'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

    

    