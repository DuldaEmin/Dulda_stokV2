'use client';

import { useState } from 'react';
import { useProductCosts } from '@/hooks/useProductCosts';
import type { CostProduct, ProductComponentSnapshot, CostComponent } from '@/types/productCost';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Pencil, Trash2, PlusCircle, Save, X, Search, ChevronRight, ChevronDown, MoveLeft, Printer } from 'lucide-react';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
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
import { Badge } from '@/components/ui/badge';

interface Props {
    onMessage: (msg: string) => void;
}

export function ProductBuilder({ onMessage }: Props) {
    const { products, components, isLoading, addProduct, updateProduct, deleteProduct } = useProductCosts();

    // View State
    const [viewMode, setViewMode] = useState<'list' | 'detail' | 'print'>('list');
    const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
    const [expandedProductId, setExpandedProductId] = useState<string | null>(null);
    const [search, setSearch] = useState('');

    // Form State for DETAIL view
    const [formData, setFormData] = useState<Partial<CostProduct>>({});
    const [recipeItems, setRecipeItems] = useState<ProductComponentSnapshot[]>([]);

    // Temp State for adding component
    const [selectedComponentId, setSelectedComponentId] = useState<string>('');
    const [quantity, setQuantity] = useState<string>('1');
    const [isCustom, setIsCustom] = useState(false);
    const [customName, setCustomName] = useState('');
    const [customPrice, setCustomPrice] = useState('');
    const [customUnit, setCustomUnit] = useState('adet');

    const handleNewProduct = () => {
        setSelectedProductId(null);
        setFormData({});
        setRecipeItems([]);
        setViewMode('detail');
    };

    const handleEditProduct = (product: CostProduct) => {
        setSelectedProductId(product.id);
        setFormData(product);
        setRecipeItems(product.components || []);
        setViewMode('detail');
    };

    const handleBackToList = () => {
        setViewMode('list');
        setSelectedProductId(null);
        setFormData({});
        setRecipeItems([]);
    };

    const calculateTotalCost = (items: ProductComponentSnapshot[]) => {
        return items.reduce((sum, item) => sum + (item.unitPrice * item.quantity), 0);
    };

    const handleAddComponentToRecipe = () => {
        if (isCustom) {
            if (!customName || !customPrice || !quantity) {
                onMessage('Lütfen özel bileşen için tüm alanları doldurun.');
                return;
            }
            const newItem: ProductComponentSnapshot = {
                id: Math.random().toString(36).substr(2, 9),
                componentId: null,
                name: customName,
                code: 'OZEL',
                unit: customUnit,
                unitPrice: Number(customPrice),
                quantity: Number(quantity)
            };
            setRecipeItems([...recipeItems, newItem]);
            setCustomName(''); setCustomPrice(''); setQuantity('1'); setIsCustom(false);
        } else {
            if (!selectedComponentId || !quantity) {
                onMessage('Lütfen bir bileşen seçin.');
                return;
            }
            const comp = components?.find(c => c.id === selectedComponentId);
            if (!comp) return;

            const newItem: ProductComponentSnapshot = {
                id: Math.random().toString(36).substr(2, 9),
                componentId: comp.id,
                name: comp.name,
                code: comp.code,
                unit: comp.unit,
                unitPrice: comp.unitPrice,
                quantity: Number(quantity)
            };
            setRecipeItems([...recipeItems, newItem]);
            setSelectedComponentId(''); setQuantity('1');
        }
    };

    const handleSaveProduct = async () => {
        if (!formData.name || recipeItems.length === 0) {
            onMessage('Ürün adı ve en az bir bileşen gereklidir.');
            return;
        }

        try {
            if (selectedProductId) {
                await updateProduct(selectedProductId, {
                    ...formData,
                    components: recipeItems
                });
                onMessage('Ürün güncellendi.');
            } else {
                await addProduct({
                    name: formData.name,
                    code: formData.code || '',
                    description: formData.description || '',
                    components: recipeItems,
                });
                onMessage('Ürün oluşturuldu.');
            }
            handleBackToList();
        } catch (error) {
            onMessage('Hata: ' + error);
        }
    };

    const filteredProducts = products?.filter(p =>
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        (p.code || '').toLowerCase().includes(search.toLowerCase())
    ) || [];

    const currentTotalCost = calculateTotalCost(recipeItems);

    // --- IMAGE HANDLING ---
    const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 1024 * 1024) { // 1MB Limit
            onMessage("Resim boyutu 1MB'dan küçük olmalıdır.");
            return;
        }

        const reader = new FileReader();
        reader.onloadend = () => {
            setFormData({ ...formData, imageDataUrl: reader.result as string });
        };
        reader.readAsDataURL(file);
    };

    const handleRemoveImage = (e: React.MouseEvent) => {
        e.stopPropagation();
        setFormData({ ...formData, imageDataUrl: undefined });
    };

    // --- RENDER ---

    if (viewMode === 'detail') {
        return (
            <div className="space-y-6">
                {/* Header */}
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <Button variant="outline" size="icon" onClick={handleBackToList}>
                            <MoveLeft className="h-4 w-4" />
                        </Button>
                        <div>
                            <h2 className="text-2xl font-bold tracking-tight">{selectedProductId ? "Ürünü Düzenle" : "Yeni Ürün Oluştur"}</h2>
                            <p className="text-muted-foreground">{selectedProductId ? "Mevcut ürün detaylarını ve reçetesini güncelleyin." : "Yeni bir ürün ve reçetesini tanımlayın."}</p>
                        </div>
                    </div>
                    <div className="text-right">
                        <span className="text-sm text-muted-foreground block">TOPLAM MALİYET</span>
                        <span className="text-3xl font-bold text-primary">{currentTotalCost.toFixed(2)} USD</span>
                    </div>
                </div>


                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* LEFT: INFO FORM */}
                    <Card className="lg:col-span-2">
                        <CardHeader>
                            <CardTitle>Ürün Bilgileri</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="text-sm font-medium">Ürün Adı *</label>
                                    <Input value={formData.name || ''} onChange={e => setFormData({ ...formData, name: e.target.value })} placeholder="Örn: Yemek Masası" />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-sm font-medium">Ürün Kodu (SKU)</label>
                                    <Input value={formData.code || ''} onChange={e => setFormData({ ...formData, code: e.target.value })} placeholder="MSA-001" />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium">Açıklama</label>
                                <Input value={formData.description || ''} onChange={e => setFormData({ ...formData, description: e.target.value })} placeholder="Ürün detayları..." />
                            </div>
                        </CardContent>
                    </Card>

                    {/* RIGHT: IMAGE UPLOAD */}
                    <Card className="lg:col-span-1 flex flex-col items-center justify-center p-6 bg-muted/20 relative group cursor-pointer hover:bg-muted/30 transition-colors"
                        onClick={() => document.getElementById('product-image-input')?.click()}>

                        <input
                            type="file"
                            id="product-image-input"
                            className="hidden"
                            accept="image/*"
                            onChange={handleImageUpload}
                        />

                        {formData.imageDataUrl ? (
                            <div className="relative w-full h-40 flex items-center justify-center">
                                <img src={formData.imageDataUrl} alt="Ürün" className="max-h-full max-w-full object-contain rounded-md" />
                                <div className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full p-1 shadow-sm opacity-0 group-hover:opacity-100 transition-opacity"
                                    onClick={handleRemoveImage}>
                                    <X className="h-4 w-4" />
                                </div>
                            </div>
                        ) : (
                            <>
                                <div className="h-40 w-full border-2 border-dashed rounded-lg flex items-center justify-center mb-2 border-muted-foreground/25">
                                    <div className="text-center text-muted-foreground">
                                        <Printer className="mx-auto h-8 w-8 mb-2 opacity-50" />
                                        <span>Görsel Yükle</span>
                                    </div>
                                </div>
                                <p className="text-xs text-center text-muted-foreground">Tıklayarak resim seçin (Max 1MB)</p>
                            </>
                        )}
                    </Card>

                    {/* FULL WIDTH: COMPONENTS (RECIPE) */}
                    <Card className="lg:col-span-3">
                        <CardHeader>
                            <CardTitle>Ürün Bileşenleri (Reçete)</CardTitle>
                            <CardDescription>Bu ürünü oluşturmak için gereken malzemeleri ekleyin.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            {/* ADD TOOLBAR */}
                            <div className="flex flex-wrap gap-4 p-4 bg-secondary/10 rounded-lg mb-6 border">
                                <div className="flex bg-background rounded-md border p-1">
                                    <Button variant={!isCustom ? 'secondary' : 'ghost'} size="sm" onClick={() => setIsCustom(false)}>Kütüphaneden</Button>
                                    <Button variant={isCustom ? 'secondary' : 'ghost'} size="sm" onClick={() => setIsCustom(true)}>Özel Ekle</Button>
                                </div>

                                <div className="flex-1 flex gap-2 items-center">
                                    {!isCustom ? (
                                        <Select value={selectedComponentId} onValueChange={setSelectedComponentId}>
                                            <SelectTrigger className="w-[300px]">
                                                <SelectValue placeholder="Bileşen Seç..." />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {components?.map(c => (
                                                    <SelectItem key={c.id} value={c.id}>{c.code} - {c.name} ({c.unitPrice} USD)</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    ) : (
                                        <>
                                            <Input placeholder="Parça Adı" value={customName} onChange={e => setCustomName(e.target.value)} className="w-[200px]" />
                                            <Input placeholder="Fiyat" type="number" value={customPrice} onChange={e => setCustomPrice(e.target.value)} className="w-[100px]" />
                                            <Input placeholder="Birim" value={customUnit} onChange={e => setCustomUnit(e.target.value)} className="w-[80px]" />
                                        </>
                                    )}
                                    <div className="flex items-center gap-2">
                                        <Input type="number" value={quantity} onChange={e => setQuantity(e.target.value)} className="w-[80px]" placeholder="Adet" />
                                        <Button onClick={handleAddComponentToRecipe}>Ekle</Button>
                                    </div>
                                </div>
                            </div>

                            {/* TABLE */}
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Kod</TableHead>
                                        <TableHead>Malzeme</TableHead>
                                        <TableHead>Birim Fiyat</TableHead>
                                        <TableHead>Miktar</TableHead>
                                        <TableHead className="text-right">Tutar</TableHead>
                                        <TableHead></TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {recipeItems.map(item => (
                                        <TableRow key={item.id}>
                                            <TableCell className="font-mono text-xs text-muted-foreground">{item.code}</TableCell>
                                            <TableCell className="font-medium">{item.name}</TableCell>
                                            <TableCell>{item.unitPrice.toFixed(2)}</TableCell>
                                            <TableCell>{item.quantity} {item.unit}</TableCell>
                                            <TableCell className="text-right font-medium">{(item.unitPrice * item.quantity).toFixed(2)} USD</TableCell>
                                            <TableCell className="text-right">
                                                <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => setRecipeItems(recipeItems.filter(i => i.id !== item.id))}>
                                                    <X className="h-4 w-4" />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                    {recipeItems.length === 0 && (
                                        <TableRow>
                                            <TableCell colSpan={6} className="text-center py-12 text-muted-foreground">Listeye henüz bileşen eklenmedi.</TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </div>

                <div className="flex justify-end pt-4 border-t">
                    <Button size="lg" onClick={handleSaveProduct}>
                        <Save className="mr-2 h-5 w-5" />
                        {selectedProductId ? "Değişiklikleri Kaydet" : "Ürünü Kaydet"}
                    </Button>
                </div>
            </div>
        );
    }

    // LIST VIEW
    return (
        <Card>
            <CardHeader>
                <div className="flex justify-between items-center">
                    <div>
                        <CardTitle>Ürün Yönetimi</CardTitle>
                        <CardDescription>
                            Burada ürünleri tanımlar, bileşen ekleyerek toplam maliyeti hesaplarsınız.
                        </CardDescription>
                    </div>
                    <Button onClick={handleNewProduct}>
                        <PlusCircle className="mr-2 h-4 w-4" />
                        Yeni Ürün Oluştur
                    </Button>
                </div>
            </CardHeader>
            <CardContent>
                <div className="mb-4">
                    <Input
                        placeholder="Ürün Ara (isim, kod)"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>

                <div className="border rounded-md">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-[50px]"></TableHead>
                                <TableHead>Kod</TableHead>
                                <TableHead>Ürün İsmi</TableHead>
                                <TableHead>Açıklama</TableHead>
                                <TableHead className="text-right">Maliyet</TableHead>
                                <TableHead className="text-right">İşlemler</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredProducts.map(product => (
                                <>
                                    <TableRow key={product.id} className="cursor-pointer hover:bg-muted/50" onClick={() => setExpandedProductId(expandedProductId === product.id ? null : product.id)}>
                                        <TableCell>
                                            {expandedProductId === product.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                        </TableCell>
                                        <TableCell className="font-mono text-xs">{product.code}</TableCell>
                                        <TableCell className="font-medium">{product.name}</TableCell>
                                        <TableCell className="text-muted-foreground text-sm">{product.description}</TableCell>
                                        <TableCell className="text-right font-bold text-green-600">{product.totalCost?.toFixed(2)} USD</TableCell>
                                        <TableCell className="text-right space-x-1" onClick={e => e.stopPropagation()}>
                                            <Button size="icon" variant="ghost" className="h-8 w-8 text-blue-600" onClick={() => handleEditProduct(product)}>
                                                <Pencil className="h-4 w-4" />
                                            </Button>
                                            <AlertDialog>
                                                <AlertDialogTrigger asChild>
                                                    <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive"><Trash2 className="h-4 w-4" /></Button>
                                                </AlertDialogTrigger>
                                                <AlertDialogContent>
                                                    <AlertDialogHeader>
                                                        <AlertDialogTitle>Ürünü Sil</AlertDialogTitle>
                                                        <AlertDialogDescription>Bu işlem geri alınamaz.</AlertDialogDescription>
                                                    </AlertDialogHeader>
                                                    <AlertDialogFooter>
                                                        <AlertDialogCancel>İptal</AlertDialogCancel>
                                                        <AlertDialogAction onClick={() => deleteProduct(product.id)}>Sil</AlertDialogAction>
                                                    </AlertDialogFooter>
                                                </AlertDialogContent>
                                            </AlertDialog>
                                        </TableCell>
                                    </TableRow>
                                    {/* EXPANDED DETAILS */}
                                    {expandedProductId === product.id && (
                                        <TableRow className="bg-muted/30 hover:bg-muted/30">
                                            <TableCell colSpan={6} className="p-0">
                                                <div className="p-4 pl-14">
                                                    <h4 className="text-xs font-semibold uppercase text-muted-foreground mb-3">Reçete Detayı</h4>
                                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                                        {product.components.map((comp, i) => (
                                                            <div key={i} className="flex justify-between p-2 bg-background border rounded text-sm">
                                                                <span>{comp.name} <span className="text-muted-foreground text-xs">x{comp.quantity}</span></span>
                                                                <span className="font-mono">{(comp.unitPrice * comp.quantity).toFixed(2)}</span>
                                                            </div>
                                                        ))}
                                                        {product.components.length === 0 && <span className="text-sm italic text-muted-foreground">Bileşen yok.</span>}
                                                    </div>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </>
                            ))}
                            {filteredProducts.length === 0 && (
                                <TableRow>
                                    <TableCell colSpan={6} className="text-center py-12 text-muted-foreground">Ürün bulunamadı.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
            </CardContent>
        </Card>
    );
}
