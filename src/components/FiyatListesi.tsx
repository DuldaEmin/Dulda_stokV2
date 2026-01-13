'use client';
import { useState, useMemo, useEffect } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { collection, doc, setDoc } from 'firebase/firestore';
import { addDocumentNonBlocking, updateDocumentNonBlocking, deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import type { FiyatListesiUrunu, BoruStok, CubukStok, UrunDetay } from '@/lib/types';
import type { ActionPermissions } from '@/contexts/AuthContext';
import { Pencil, Trash2, Save, X, PlusCircle, DollarSign, Tags } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from './ui/card';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription as AlertDialogDesc, // Renamed to avoid conflict
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

interface Props {
  onMessage: (msg: string) => void;
  permissions: ActionPermissions;
}

// Combined type for display
type DisplayUrun = (BoruStok | CubukStok) & { urun_tipi: 'boru' | 'cubuk', birimFiyat: number };

export function FiyatListesi({ onMessage, permissions }: Props) {
  const firestore = useFirestore();
  
  // Fetch all data sources
  const boruStokRef = useMemoFirebase(() => firestore ? collection(firestore, 'boruStok') : null, [firestore]);
  const { data: boruStokData, isLoading: boruLoading } = useCollection<BoruStok>(boruStokRef);

  const cubukStokRef = useMemoFirebase(() => firestore ? collection(firestore, 'cubukStok') : null, [firestore]);
  const { data: cubukStokData, isLoading: cubukLoading } = useCollection<CubukStok>(cubukStokRef);
  
  const fiyatListesiRef = useMemoFirebase(() => firestore ? collection(firestore, 'fiyatListesi') : null, [firestore]);
  const { data: fiyatListesiData, isLoading: fiyatLoading } = useCollection<FiyatListesiUrunu>(fiyatListesiRef);

  const [searchTerm, setSearchTerm] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingFiyat, setEditingFiyat] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<'boru' | 'cubuk'>('boru');

  const initialFormState: Omit<FiyatListesiUrunu, 'id'> = {
    urun_tipi: 'boru',
    urun_detay: { cap: '', kalinlik: '', boy: '2000', renk: 'Şeffaf' },
    birimFiyat: 0
  };
  const [formData, setFormData] = useState(initialFormState);

  // Combine stock data and prices
  const combinedData = useMemo<DisplayUrun[]>(() => {
    if (!boruStokData || !cubukStokData || !fiyatListesiData) return [];

    const fiyatMap = new Map(fiyatListesiData.map(item => [item.id, item.birimFiyat]));

    const borular: DisplayUrun[] = boruStokData.map(item => ({
      ...item,
      urun_tipi: 'boru',
      birimFiyat: fiyatMap.get(item.id) || 0
    }));

    const cubuklar: DisplayUrun[] = cubukStokData.map(item => ({
      ...item,
      urun_tipi: 'cubuk',
      birimFiyat: fiyatMap.get(item.id) || 0
    }));
    
    // Also add items that are in price list but not in stock
    const fiyatListesiOnly = fiyatListesiData
        .filter(f => !boruStokData.some(b => b.id === f.id) && !cubukStokData.some(c => c.id === f.id))
        .map(f => ({
            id: f.id,
            urun_tipi: f.urun_tipi,
            cap: f.urun_detay.cap || '',
            thickness: f.urun_detay.kalinlik || '',
            length: f.urun_detay.boy || '',
            color: f.urun_detay.renk || '',
            bubble: 'Kabarcıksız', // default
            adet: 0, // Not in stock
            hedef: 0, // Not in stock
            birimFiyat: f.birimFiyat
        }));


    return [...borular, ...cubuklar, ...fiyatListesiOnly];
  }, [boruStokData, cubukStokData, fiyatListesiData]);

  const filteredData = useMemo(() => {
    const filteredByTab = combinedData.filter(item => item.urun_tipi === activeTab);
    const filteredBySearch = filteredByTab.filter(item => {
        if (!searchTerm) return true;
        const search = searchTerm.toLowerCase();
        const cap = item.cap?.toLowerCase() || '';
        const renk = item.color?.toLowerCase() || '';
        return cap.includes(search) || renk.includes(search);
    }) ?? [];
    return filteredBySearch.sort((a, b) => parseFloat(a.cap || '0') - parseFloat(b.cap || '0'));
  }, [combinedData, searchTerm, activeTab]);

  const handleAdd = async () => {
    if (!formData.urun_detay.cap || !formData.birimFiyat) {
      onMessage('Ürün Çapı ve Birim Fiyatı zorunludur.');
      return;
    }

    if (fiyatListesiRef) {
      // This will add a new product directly to the price list, which is not in stock.
      // It will get a new unique ID from Firestore.
      addDocumentNonBlocking(fiyatListesiRef, {
        ...formData,
        birimFiyat: Number(formData.birimFiyat)
      });
      onMessage('Özel ürün fiyat listesine başarıyla eklendi.');
      setFormData(initialFormState);
    }
  };
  
  const handleUpdate = async (urun: DisplayUrun) => {
    if(!firestore || editingFiyat < 0) {
        onMessage("Geçerli bir fiyat girin.");
        return;
    }
    const docRef = doc(firestore, 'fiyatListesi', urun.id);
    
    const urunDetay: UrunDetay = {
        cap: urun.cap,
        boy: urun.length,
        renk: urun.color
    };

    if (urun.urun_tipi === 'boru') {
        urunDetay.kalinlik = (urun as BoruStok).thickness;
    }

    const fiyatData: FiyatListesiUrunu = {
        id: urun.id,
        urun_tipi: urun.urun_tipi,
        urun_detay: urunDetay,
        birimFiyat: editingFiyat
    };

    // Use setDoc with merge to create or update the price entry
    await setDoc(docRef, fiyatData, { merge: true });
    
    onMessage('Ürün fiyatı güncellendi.');
    setEditingId(null);
    setEditingFiyat(0);
  };
  
  const handleDelete = (id: string) => {
    if(!firestore) return;
    const docRef = doc(firestore, 'fiyatListesi', id);
    deleteDocumentNonBlocking(docRef);
    onMessage('Ürün fiyat listesinden silindi. Stok bilgisi etkilenmedi.');
  };
  
  const formatUrunDetay = (item: DisplayUrun) => {
    const parts: string[] = [];
    if (item.cap) parts.push(`Ø${item.cap}`);
    if (item.urun_tipi === 'boru' && (item as BoruStok).thickness) parts.push(`x${(item as BoruStok).thickness}`);
    if (item.length) parts.push(`${item.length}mm`);
    if (item.color) parts.push(item.color);
    if(item.urun_tipi === 'cubuk' && (item as CubukStok).bubble) parts.push((item as CubukStok).bubble);
    return parts.join(' ');
  };
  
  const isLoading = boruLoading || cubukLoading || fiyatLoading;
  if (isLoading) {
    return <div className="text-center py-8 text-muted-foreground">Yükleniyor...</div>;
  }
  
  const renderTableRows = () => {
    return filteredData.map((item) => (
      <TableRow key={item.id}>
        <TableCell>{formatUrunDetay(item)}</TableCell>
        
        {editingId === item.id ? (
          <>
            <TableCell>
              <Input 
                type="number" 
                value={editingFiyat} 
                onChange={(e) => setEditingFiyat(parseFloat(e.target.value) || 0)} 
                className="w-28" 
              />
            </TableCell>
            <TableCell className="text-center">
              <div className="flex gap-2 justify-center">
                <Button onClick={() => handleUpdate(item)} size="icon" variant="ghost" className="text-green-600 hover:text-green-700"><Save size={18} /></Button>
                <Button onClick={() => setEditingId(null)} size="icon" variant="ghost" className="text-gray-500 hover:text-gray-700"><X size={18} /></Button>
              </div>
            </TableCell>
          </>
        ) : (
          <>
            <TableCell className="font-bold">${item.birimFiyat.toFixed(2)}</TableCell>
            <TableCell className="text-center">
              <div className="flex gap-1 justify-center">
                {permissions.edit && <Button onClick={() => { setEditingId(item.id); setEditingFiyat(item.birimFiyat); }} size="icon" variant="ghost" title="Düzenle"><Pencil size={16} className="text-blue-600" /></Button>}
                {permissions.delete && item.birimFiyat > 0 &&
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button size="icon" variant="ghost" title="Sil"><Trash2 size={16} className="text-red-600" /></Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                        <AlertDialogDesc>
                          Bu işlem geri alınamaz. Ürün fiyat listeden kalıcı olarak silinecektir. (Stoktan silinmez)
                        </AlertDialogDesc>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>İptal</AlertDialogCancel>
                        <AlertDialogAction onClick={() => handleDelete(item.id)} className="bg-destructive hover:bg-destructive/90">Sil</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                }
              </div>
            </TableCell>
          </>
        )}
      </TableRow>
    ));
  };
  
  return (
    <div className="space-y-6">
      {permissions.add && (
        <Card>
          <CardHeader>
            <CardTitle>Fiyat Listesine Özel Ürün Ekle</CardTitle>
            <CardDescription>Stokta olmayan, siparişe özel ürünleri buradan fiyat listesine ekleyebilirsiniz.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-7 gap-3 items-end">
                <Select value={formData.urun_tipi} onValueChange={(v) => setFormData({...formData, urun_tipi: v as any, urun_detay: {...formData.urun_detay, kalinlik: v === 'cubuk' ? '' : formData.urun_detay.kalinlik}})}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="boru">Boru</SelectItem>
                        <SelectItem value="cubuk">Çubuk</SelectItem>
                    </SelectContent>
                </Select>
                <Input placeholder="Çap (mm)" value={formData.urun_detay.cap} onChange={(e) => setFormData({ ...formData, urun_detay: {...formData.urun_detay, cap: e.target.value} })} />
                <Input placeholder="Kalınlık (mm)" value={formData.urun_detay.kalinlik} onChange={(e) => setFormData({ ...formData, urun_detay: {...formData.urun_detay, kalinlik: e.target.value} })} disabled={formData.urun_tipi === 'cubuk'} />
                <Input placeholder="Boy (mm)" value={formData.urun_detay.boy} onChange={(e) => setFormData({ ...formData, urun_detay: {...formData.urun_detay, boy: e.target.value} })} />
                <Input placeholder="Renk" value={formData.urun_detay.renk} onChange={(e) => setFormData({ ...formData, urun_detay: {...formData.urun_detay, renk: e.target.value} })} />
                <div className='relative'>
                     <DollarSign className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input type="number" placeholder="Fiyat" value={formData.birimFiyat || ''} onChange={(e) => setFormData({ ...formData, birimFiyat: parseFloat(e.target.value) || 0 })} className="pl-7"/>
                </div>
                <Button onClick={handleAdd} className="w-full"><PlusCircle size={18}/>Ekle</Button>
            </div>
          </CardContent>
        </Card>
      )}
      
      <Card>
        <CardHeader>
          <CardTitle className='flex items-center gap-2'><Tags /> Fiyat Listesi</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as 'boru' | 'cubuk')}>
            <div className="flex justify-between items-center mb-4">
              <TabsList>
                <TabsTrigger value="boru">Boru Fiyatları</TabsTrigger>
                <TabsTrigger value="cubuk">Çubuk Fiyatları</TabsTrigger>
              </TabsList>
              <Input
                type="text"
                placeholder="Çap veya Renk ile Ara..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="max-w-xs"
              />
            </div>
            <TabsContent value="boru">
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Ürün Detayı</TableHead>
                      <TableHead>Birim Fiyat ($)</TableHead>
                      <TableHead className="text-center">İşlemler</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredData.length > 0 ? renderTableRows() : (
                      <TableRow>
                        <TableCell colSpan={3} className="text-center py-8 text-muted-foreground">
                          Kayıt bulunamadı.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>
            <TabsContent value="cubuk">
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Ürün Detayı</TableHead>
                      <TableHead>Birim Fiyat ($)</TableHead>
                      <TableHead className="text-center">İşlemler</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredData.length > 0 ? renderTableRows() : (
                      <TableRow>
                        <TableCell colSpan={3} className="text-center py-8 text-muted-foreground">
                          Kayıt bulunamadı.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
