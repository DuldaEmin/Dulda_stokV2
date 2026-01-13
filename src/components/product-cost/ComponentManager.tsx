'use client';

import { useState } from 'react';
import { useProductCosts } from '@/hooks/useProductCosts';
import type { CostComponent } from '@/types/productCost';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Pencil, Trash2, Plus, Save, X } from 'lucide-react';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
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
import { Skeleton } from '@/components/ui/skeleton';

interface Props {
    onMessage: (msg: string) => void;
}

export function ComponentManager({ onMessage }: Props) {
    const { components, isLoading, addComponent, updateComponent, deleteComponent } = useProductCosts();

    const [search, setSearch] = useState('');
    const [editingId, setEditingId] = useState<string | null>(null);

    // State for new/edit form
    const [formData, setFormData] = useState<Partial<CostComponent>>({
        unit: 'adet'
    });

    const filteredComponents = components?.filter(
        (c) =>
            c.name.toLowerCase().includes(search.toLowerCase()) ||
            c.code?.toLowerCase().includes(search.toLowerCase())
    ) || [];

    const handleEdit = (component: CostComponent) => {
        setEditingId(component.id);
        setFormData(component);
        // Scroll to top to see form? No, form is sticky/on the left.
    };

    const handleCancelEdit = () => {
        setEditingId(null);
        setFormData({ unit: 'adet' });
    };

    const handleSubmit = async () => {
        // Validate
        if (!formData.name || !formData.unitPrice) {
            onMessage('Lütfen isim ve fiyat alanlarını doldurun.');
            return;
        }

        try {
            if (editingId) {
                await updateComponent(editingId, formData);
                onMessage('Bileşen güncellendi.');
            } else {
                await addComponent({
                    name: formData.name,
                    code: formData.code || '',
                    unit: formData.unit || 'adet',
                    unitPrice: Number(formData.unitPrice),
                    description: formData.description || ''
                });
                onMessage('Bileşen eklendi.');
            }
            handleCancelEdit(); // Reset form
        } catch (error: any) {
            console.error(error);
            const msg = error?.message?.includes('permission') || error?.code?.includes('permission')
                ? 'Bu işlem için yetkiniz yok.'
                : 'İşlem kaydedilemedi. Lütfen bağlantınızı kontrol edin.';
            onMessage(msg);
        }
    };

    return (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* LEFT COLUMN: FORM */}
            <div className="md:col-span-1">
                <Card className="sticky top-6">
                    <CardHeader>
                        <CardTitle>{editingId ? "Bileşeni Düzenle" : "Yeni Bileşen Ekle"}</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div>
                            <label className="text-sm font-medium">Bileşen İsmi *</label>
                            <Input
                                value={formData.name || ''}
                                onChange={e => setFormData({ ...formData, name: e.target.value })}
                                placeholder="Örn: Alüminyum Profil"
                            />
                        </div>
                        <div>
                            <label className="text-sm font-medium">Bileşen Kodu (opsiyonel)</label>
                            <Input
                                value={formData.code || ''}
                                onChange={e => setFormData({ ...formData, code: e.target.value })}
                                placeholder="Örn: ALU-40x40"
                            />
                        </div>
                        <div>
                            <label className="text-sm font-medium">Birim</label>
                            <Select
                                value={formData.unit || 'adet'}
                                onValueChange={v => setFormData({ ...formData, unit: v })}
                            >
                                <SelectTrigger>
                                    <SelectValue placeholder="Birim seç" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="adet">adet</SelectItem>
                                    <SelectItem value="metre">metre</SelectItem>
                                    <SelectItem value="kg">kg</SelectItem>
                                    <SelectItem value="m2">m2</SelectItem>
                                    <SelectItem value="paket">paket</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div>
                            <label className="text-sm font-medium">Birim Fiyatı (USD)</label>
                            <Input
                                type="number"
                                value={formData.unitPrice || ''}
                                onChange={e => setFormData({ ...formData, unitPrice: Number(e.target.value) })}
                                placeholder="0.00"
                            />
                        </div>
                        <div>
                            <label className="text-sm font-medium">Açıklama (opsiyonel)</label>
                            <Input
                                value={formData.description || ''}
                                onChange={e => setFormData({ ...formData, description: e.target.value })}
                                placeholder="..."
                            />
                        </div>

                        <div className="flex gap-2 pt-2">
                            <Button className="flex-1" onClick={handleSubmit}>
                                {editingId ? <><Save className="mr-2 h-4 w-4" /> Güncelle</> : <><Plus className="mr-2 h-4 w-4" /> Bileşen Ekle</>}
                            </Button>
                            {editingId && (
                                <Button variant="outline" onClick={handleCancelEdit}>İptal</Button>
                            )}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* RIGHT COLUMN: LIST */}
            <div className="md:col-span-2">
                <Card>
                    <CardHeader>
                        <CardTitle>Mevcut Bileşenler</CardTitle>
                        <CardDescription>
                            Burada alüminyum, pleksi, vida, ambalaj vb. tüm bileşenleri tanımlarsın. Ürün oluştururken bu bileşenleri kullanırsın.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="mb-4">
                            <Input
                                placeholder="Bileşen Ara (isim / kod)"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>

                        {isLoading ? (
                            <div className="space-y-2">
                                <Skeleton className="h-12 w-full" />
                                <Skeleton className="h-12 w-full" />
                            </div>
                        ) : (
                            <div className="border rounded-md">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Kod</TableHead>
                                            <TableHead>İsim</TableHead>
                                            <TableHead>Birim</TableHead>
                                            <TableHead>Fiyat</TableHead>
                                            <TableHead className="text-right"></TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {filteredComponents.map(comp => (
                                            <TableRow key={comp.id}>
                                                <TableCell className="font-mono text-xs">{comp.code}</TableCell>
                                                <TableCell className="font-medium">{comp.name}</TableCell>
                                                <TableCell>{comp.unit}</TableCell>
                                                <TableCell>{comp.unitPrice?.toFixed(2)}</TableCell>
                                                <TableCell className="text-right space-x-1">
                                                    <Button size="icon" variant="ghost" className="h-8 w-8 text-blue-600" onClick={() => handleEdit(comp)}>
                                                        <Pencil className="h-4 w-4" />
                                                    </Button>
                                                    <AlertDialog>
                                                        <AlertDialogTrigger asChild>
                                                            <Button size="icon" variant="ghost" className="h-8 w-8 text-red-600"><Trash2 className="h-4 w-4" /></Button>
                                                        </AlertDialogTrigger>
                                                        <AlertDialogContent>
                                                            <AlertDialogHeader>
                                                                <AlertDialogTitle>Bileşeni Sil</AlertDialogTitle>
                                                                <AlertDialogDescription>Silmek istediğinize emin misiniz?</AlertDialogDescription>
                                                            </AlertDialogHeader>
                                                            <AlertDialogFooter>
                                                                <AlertDialogCancel>İptal</AlertDialogCancel>
                                                                <AlertDialogAction onClick={() => deleteComponent(comp.id)}>Sil</AlertDialogAction>
                                                            </AlertDialogFooter>
                                                        </AlertDialogContent>
                                                    </AlertDialog>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                        {filteredComponents.length === 0 && (
                                            <TableRow>
                                                <TableCell colSpan={5} className="h-32 text-center text-muted-foreground border-dashed">
                                                    <div className="flex flex-col items-center justify-center h-full">
                                                        <span className="mb-2 block">Henüz hiç bileşen eklenmedi veya bulunamadı.</span>
                                                        <span className="text-xs">Başlamak için soldaki formu kullanın.</span>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
