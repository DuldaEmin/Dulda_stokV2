'use client';
import { useState, useMemo } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import { addDocumentNonBlocking, updateDocumentNonBlocking, deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import type { CubukStok as CubukStokType } from '@/lib/types';
import type { ActionPermissions } from '@/contexts/AuthContext';
import { Pencil, Trash2, TrendingDown, Save, X, PlusCircle, FileDown } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { exportToPdf } from '@/lib/export-pdf';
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
} from "@/components/ui/alert-dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

interface Props {
  onMessage: (msg: string) => void;
  permissions: ActionPermissions;
}

export function CubukStok({ onMessage, permissions }: Props) {
  const firestore = useFirestore();
  const cubukStokRef = useMemoFirebase(() => firestore ? collection(firestore, 'cubukStok') : null, [firestore]);
  const { data, isLoading } = useCollection<CubukStokType>(cubukStokRef);

  const colorOptionsRef = useMemoFirebase(() => firestore ? collection(firestore, 'colorOptions') : null, [firestore]);
  const { data: colorOptionsData } = useCollection<{ color: string }>(colorOptionsRef);
  const colorOptions = useMemo(() => colorOptionsData?.map(c => c.color) ?? [], [colorOptionsData]);

  const [searchTerm, setSearchTerm] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [reducingId, setReducingId] = useState<string | null>(null);
  const [reduceAmount, setReduceAmount] = useState(1);

  const initialFormState = {
    cap: '',
    length: '2000',
    color: 'Şeffaf',
    bubble: 'Kabarcıksız',
    adet: '',
    hedef: ''
  };

  const [formData, setFormData] = useState(initialFormState);
  const [editData, setEditData] = useState<Partial<CubukStokType>>({});

  const handleAdd = async () => {
    if (!formData.cap || !formData.adet) {
      onMessage('Çap ve Adet zorunludur.');
      return;
    }

    if (colorOptionsRef && formData.color && !colorOptions.includes(formData.color)) {
      addDocumentNonBlocking(colorOptionsRef, { color: formData.color });
    }

    if (cubukStokRef) {
        addDocumentNonBlocking(cubukStokRef, {
        ...formData,
        adet: Number(formData.adet),
        hedef: Number(formData.hedef) || 0
        });
        
        onMessage('Ürün başarıyla eklendi.');
        setFormData(initialFormState);
    }
  };

  const handleUpdate = (id: string) => {
    if(!firestore) return;
    const docRef = doc(firestore, 'cubukStok', id);
    updateDocumentNonBlocking(docRef, editData);
    onMessage('Ürün güncellendi.');
    setEditingId(null);
    setEditData({});
  };

  const handleDelete = (id: string) => {
    if(!firestore) return;
    const docRef = doc(firestore, 'cubukStok', id);
    deleteDocumentNonBlocking(docRef);
    onMessage('Ürün silindi.');
  };

  const handleReduce = (id: string, item: CubukStokType) => {
    if (reduceAmount <= 0 || reduceAmount > item.adet) {
      onMessage('Geçersiz miktar. Lütfen sıfırdan büyük ve mevcut adetten az bir sayı girin.');
      return;
    }

    const newAdet = item.adet - reduceAmount;
    if(!firestore) return;
    const docRef = doc(firestore, 'cubukStok', id);
    updateDocumentNonBlocking(docRef, { adet: newAdet });

    onMessage(`${reduceAmount} adet stoktan düşüldü.`);
    setReducingId(null);
    setReduceAmount(1);
  };

  const filteredData = useMemo(() => {
    const filtered = data?.filter(item => !searchTerm || item.cap.includes(searchTerm)) ?? [];
    // Sort by diameter (çap) from smallest to largest
    return filtered.sort((a, b) => parseFloat(a.cap) - parseFloat(b.cap));
  }, [data, searchTerm]);
  
  const getRowStyle = (adet: number, hedef: number): React.CSSProperties => {
    if (hedef <= 0 || adet >= hedef) {
      return {};
    }
    
    if (adet === 0) {
      return { backgroundColor: 'rgba(239, 68, 68, 0.4)' }; // More intense red for zero stock
    }

    const ratio = adet / hedef;
    
    const alpha = 0.1 + (1 - ratio) * 0.25;

    return { backgroundColor: `rgba(239, 68, 68, ${alpha})` };
  };

  if (isLoading) {
    return <div className="text-center py-8 text-muted-foreground">Yükleniyor...</div>;
  }

  const renderTableRows = () => {
    return filteredData.map((item) => (
      <TableRow key={item.id} style={getRowStyle(item.adet, item.hedef)}>
        {editingId === item.id ? (
          <>
            <TableCell><Input type="text" value={editData.cap ?? item.cap} onChange={(e) => setEditData({ ...editData, cap: e.target.value })} className="w-20" /></TableCell>
            <TableCell><Input type="text" value={editData.length ?? item.length} onChange={(e) => setEditData({ ...editData, length: e.target.value })} className="w-24" /></TableCell>
            <TableCell><Input type="text" value={editData.color ?? item.color} onChange={(e) => setEditData({ ...editData, color: e.target.value })} className="w-24" list="color-options-cubuk" /></TableCell>
            <TableCell>
              <Select value={editData.bubble ?? item.bubble} onValueChange={(value) => setEditData({ ...editData, bubble: value })}>
                <SelectTrigger>
                  <SelectValue placeholder="Kabarcık durumu" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Kabarcıksız">Kabarcıksız</SelectItem>
                  <SelectItem value="Kabarcıklı">Kabarcıklı</SelectItem>
                </SelectContent>
              </Select>
            </TableCell>
            <TableCell><Input type="number" value={editData.adet ?? item.adet} onChange={(e) => setEditData({ ...editData, adet: Number(e.target.value) })} className="w-20" /></TableCell>
            <TableCell><Input type="number" value={editData.hedef ?? item.hedef} onChange={(e) => setEditData({ ...editData, hedef: Number(e.target.value) })} className="w-20" /></TableCell>
            <TableCell className="text-center">
              <div className="flex gap-2 justify-center">
                <Button onClick={() => handleUpdate(item.id)} size="icon" variant="ghost" className="text-green-600 hover:text-green-700"><Save size={18} /></Button>
                <Button onClick={() => setEditingId(null)} size="icon" variant="ghost" className="text-gray-500 hover:text-gray-700"><X size={18} /></Button>
              </div>
            </TableCell>
          </>
        ) : reducingId === item.id ? (
          <>
            <TableCell colSpan={6}>
              <div className="flex gap-2 justify-center items-center">
                <span className="text-sm font-medium">Düşülecek Adet:</span>
                <Input type="number" value={reduceAmount} onChange={(e) => setReduceAmount(Number(e.target.value))} className="w-24" min="1" max={item.adet} />
              </div>
            </TableCell>
            <TableCell className="text-center">
              <div className="flex gap-2 justify-center">
                <Button onClick={() => handleReduce(item.id, item)} size="sm" className="bg-green-600 hover:bg-green-700">Onayla</Button>
                <Button onClick={() => setReducingId(null)} size="sm" variant="secondary">İptal</Button>
              </div>
            </TableCell>
          </>
        ) : (
          <>
            <TableCell className="font-medium">{item.cap}</TableCell>
            <TableCell>{item.length}</TableCell>
            <TableCell>{item.color}</TableCell>
            <TableCell>{item.bubble}</TableCell>
            <TableCell className="font-bold">{item.adet}</TableCell>
            <TableCell>{item.hedef}</TableCell>
            <TableCell className="text-center">
              <div className="flex gap-1 justify-center">
                {permissions.edit && <Button onClick={() => { setEditingId(item.id); setEditData(item); }} size="icon" variant="ghost" title="Düzenle"><Pencil size={16} className="text-blue-600" /></Button>}
                {permissions.edit && <Button onClick={() => setReducingId(item.id)} size="icon" variant="ghost" title="Stoktan Düş"><TrendingDown size={16} className="text-orange-600" /></Button>}
                {permissions.delete && 
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button size="icon" variant="ghost" title="Sil"><Trash2 size={16} className="text-red-600" /></Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Bu işlem geri alınamaz. "{item.cap} mm çap" ürünü kalıcı olarak silinecektir.
                        </AlertDialogDescription>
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
            <CardTitle>Yeni Çubuk Ekle</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-7 gap-3">
                <Input type="text" placeholder="Çap (mm)" value={formData.cap} onChange={(e) => setFormData({ ...formData, cap: e.target.value })} />
                <Input type="text" placeholder="Boy (mm)" value={formData.length} onChange={(e) => setFormData({ ...formData, length: e.target.value })} />
                <Input type="text" placeholder="Renk" value={formData.color} onChange={(e) => setFormData({ ...formData, color: e.target.value })} list="color-options-cubuk" />
                <datalist id="color-options-cubuk">
                  {colorOptions.map(color => (<option key={color} value={color} />))}
                </datalist>
                <Select value={formData.bubble} onValueChange={(value) => setFormData({ ...formData, bubble: value })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Kabarcık durumu" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Kabarcıksız">Kabarcıksız</SelectItem>
                    <SelectItem value="Kabarcıklı">Kabarcıklı</SelectItem>
                  </SelectContent>
                </Select>
                <Input type="number" placeholder="Adet" value={formData.adet} onChange={(e) => setFormData({ ...formData, adet: e.target.value })}/>
                <Input type="number" placeholder="Hedef Stok" value={formData.hedef} onChange={(e) => setFormData({ ...formData, hedef: e.target.value })}/>
                <Button onClick={handleAdd} className="w-full"><PlusCircle size={18}/>Ekle</Button>
            </div>
          </CardContent>
        </Card>
      )}
      
      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <CardTitle>Çubuk Stok Listesi</CardTitle>
            <Button onClick={() => exportToPdf('cubuk', filteredData, onMessage)} variant="outline"><FileDown size={18} />PDF Olarak İndir</Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex gap-3 mb-4">
            <Input
              type="text"
              placeholder="Çap ile Ara..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="max-w-xs"
            />
          </div>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Çap</TableHead>
                  <TableHead>Boy</TableHead>
                  <TableHead>Renk</TableHead>
                  <TableHead>Kabarcık</TableHead>
                  <TableHead>Adet</TableHead>
                  <TableHead>Hedef</TableHead>
                  <TableHead className="text-center">İşlemler</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredData.length > 0 ? renderTableRows() : (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                      Kayıt bulunamadı.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
