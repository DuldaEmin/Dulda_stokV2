'use client';

import { useState } from 'react';
import { useProductCosts } from '@/hooks/useProductCosts';
import type { CostProduct, SalesReport, SalesReportItem } from '@/types/productCost';
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    CardDescription,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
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
import { Input } from '@/components/ui/input';
import { PlusCircle, Edit, Trash2, Loader2, MoveLeft, Save, X } from 'lucide-react';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface Props {
    onMessage: (msg: string) => void;
}

export function SalesReports({ onMessage }: Props) {
    const { salesReports: initialReports, products: allProducts, createSalesReport, deleteSalesReport, updateSalesReport } = useProductCosts();

    const [currentView, setCurrentView] = useState<'list' | 'detail'>('list');
    const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
    const [selectedReportData, setSelectedReportData] = useState<SalesReport | null>(null);

    // New Dialog State
    const [isNewReportDialogOpen, setIsNewReportDialogOpen] = useState(false);
    const [newReportName, setNewReportName] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Detail View State
    const [reportItems, setReportItems] = useState<SalesReportItem[]>([]);
    // Temp add item
    const [selectedProductId, setSelectedProductId] = useState<string>('');
    const [quantity, setQuantity] = useState<string>('1');
    const [salePrice, setSalePrice] = useState<string>('');

    const handleNewReport = async () => {
        if (!newReportName.trim()) {
            onMessage("Rapor adı boş olamaz.");
            return;
        }
        setIsSubmitting(true);
        try {
            await createSalesReport(newReportName, []); // Create empty report
            onMessage('Yeni rapor oluşturuldu.');
            setNewReportName('');
            setIsNewReportDialogOpen(false);
        } catch (error: any) {
            onMessage(error.message || "Rapor oluşturulamadı");
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleEditReport = (report: SalesReport) => {
        setSelectedReportId(report.id);
        setSelectedReportData(report);
        setReportItems(report.items || []);
        setCurrentView('detail');
    };

    const handleDeleteReport = async (id: string) => {
        try {
            await deleteSalesReport(id);
            onMessage("Rapor silindi.");
        } catch (error: any) {
            onMessage(error.message || "Rapor silinemedi.");
        }
    };

    const handleBackToList = () => {
        setSelectedReportId(null);
        setSelectedReportData(null);
        setReportItems([]);
        setCurrentView('list');
    };

    // --- DETAIL VIEW LOGIC ---

    const calculateTotals = () => {
        const totalRevenue = reportItems.reduce((sum, item) => sum + (item.salePricePerUnit * item.quantity), 0);
        const totalCost = reportItems.reduce((sum, item) => sum + (item.costPerUnit * item.quantity), 0);
        const profit = totalRevenue - totalCost;
        const profitMargin = totalRevenue > 0 ? (profit / totalRevenue) * 100 : 0;
        return { totalRevenue, totalCost, profit, profitMargin };
    };

    const handleAddItem = () => {
        if (!selectedProductId || !quantity || !salePrice) {
            onMessage("Lütfen ürün, adet ve satış fiyatı giriniz.");
            return;
        }

        const product = allProducts?.find(p => p.id === selectedProductId);
        if (!product) return;

        const newItem: SalesReportItem = {
            id: Math.random().toString(36).substr(2, 9),
            productId: product.id,
            productName: product.name,
            quantity: Number(quantity),
            unit: 'adet', // Assuming products are unit based for now
            costPerUnit: product.totalCost || 0,
            salePricePerUnit: Number(salePrice)
        };

        setReportItems([...reportItems, newItem]);
        setSelectedProductId('');
        setQuantity('1');
        setSalePrice('');
    };

    const handleRemoveItem = (itemId: string) => {
        setReportItems(reportItems.filter(i => i.id !== itemId));
    };

    const handleSaveDetail = async () => {
        if (!selectedReportId) return;
        try {
            await updateSalesReport(selectedReportId, { items: reportItems });
            onMessage("Rapor güncellendi.");
            // Don't modify view mode, just save
        } catch (error: any) {
            onMessage("Kaydetme hatası: " + error.message);
        }
    };

    // --- RENDER ---

    if (currentView === 'detail' && selectedReportData) {
        const totals = calculateTotals();

        return (
            <div className="space-y-6">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <Button variant="outline" size="icon" onClick={handleBackToList}>
                            <MoveLeft className="h-4 w-4" />
                        </Button>
                        <div>
                            <h2 className="text-2xl font-bold tracking-tight">{selectedReportData.name}</h2>
                            <p className="text-muted-foreground">Satış verilerini düzenleyin.</p>
                        </div>
                    </div>
                </div>

                {/* SUMMARY CARDS */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Card>
                        <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Toplam Ciro</CardTitle></CardHeader>
                        <CardContent><div className="text-2xl font-bold">{totals.totalRevenue.toFixed(2)} USD</div></CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Toplam Maliyet</CardTitle></CardHeader>
                        <CardContent><div className="text-2xl font-bold text-muted-foreground">{totals.totalCost.toFixed(2)} USD</div></CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Net Kâr</CardTitle></CardHeader>
                        <CardContent>
                            <div className={`text-2xl font-bold ${totals.profit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                {totals.profit.toFixed(2)} USD
                                <span className="text-sm font-normal text-muted-foreground ml-2">(%{totals.profitMargin.toFixed(1)})</span>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                <Card>
                    <CardHeader>
                        <CardTitle>Satış Kalemleri</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {/* Add Item Toolbar */}
                        <div className="flex flex-wrap gap-4 p-4 bg-secondary/10 rounded-lg mb-6 border items-end">
                            <div className="flex-1 min-w-[200px]">
                                <label className="text-xs font-semibold mb-1 block">Ürün Seç</label>
                                <Select value={selectedProductId} onValueChange={setSelectedProductId}>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Ürün..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {allProducts?.map(p => (
                                            <SelectItem key={p.id} value={p.id}>{p.code} - {p.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="w-24">
                                <label className="text-xs font-semibold mb-1 block">Miktar</label>
                                <Input type="number" value={quantity} onChange={e => setQuantity(e.target.value)} />
                            </div>
                            <div className="w-32">
                                <label className="text-xs font-semibold mb-1 block">Satış Fiyatı (Birim)</label>
                                <Input type="number" value={salePrice} onChange={e => setSalePrice(e.target.value)} placeholder="USD" />
                            </div>
                            <Button onClick={handleAddItem}>Ekle</Button>
                        </div>

                        {/* Items Table */}
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Ürün</TableHead>
                                    <TableHead>Miktar</TableHead>
                                    <TableHead>Birim Maliyet</TableHead>
                                    <TableHead>Birim Satış</TableHead>
                                    <TableHead>Toplam Kâr</TableHead>
                                    <TableHead></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {reportItems.map(item => {
                                    const itemProfit = (item.salePricePerUnit - item.costPerUnit) * item.quantity;
                                    return (
                                        <TableRow key={item.id}>
                                            <TableCell>{item.productName}</TableCell>
                                            <TableCell>{item.quantity}</TableCell>
                                            <TableCell>{item.costPerUnit.toFixed(2)}</TableCell>
                                            <TableCell>{item.salePricePerUnit.toFixed(2)}</TableCell>
                                            <TableCell className={itemProfit >= 0 ? "text-green-600 font-medium" : "text-red-600 font-medium"}>
                                                {itemProfit.toFixed(2)} USD
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => handleRemoveItem(item.id)}>
                                                    <X className="h-4 w-4" />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    )
                                })}
                                {reportItems.length === 0 && (
                                    <TableRow>
                                        <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Henüz satış eklenmemiş.</TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>

                        <div className="mt-4 flex justify-end">
                            <Button onClick={handleSaveDetail} className="w-full md:w-auto">
                                <Save className="mr-2 h-4 w-4" /> Raporu Kaydet
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            </div>
        );
    }

    return (
        <Card>
            <CardHeader>
                <div className="flex justify-between items-center">
                    <div>
                        <CardTitle>Satış Raporları</CardTitle>
                        <CardDescription>
                            Satışlarınızı kaydederek ciro, maliyet ve kârlılık analizi yapın.
                        </CardDescription>
                    </div>
                    <AlertDialog open={isNewReportDialogOpen} onOpenChange={setIsNewReportDialogOpen}>
                        <AlertDialogTrigger asChild>
                            <Button>
                                <PlusCircle className="mr-2 h-4 w-4" /> Yeni Rapor Oluştur
                            </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>Yeni Satış Raporu</AlertDialogTitle>
                                <AlertDialogDescription>Raporunuz için bir isim belirleyin (örn: 2025 Kasım Satışları).</AlertDialogDescription>
                            </AlertDialogHeader>
                            <Input
                                value={newReportName}
                                onChange={(e) => setNewReportName(e.target.value)}
                                placeholder="Rapor Adı"
                                onKeyDown={(e) => e.key === 'Enter' && handleNewReport()}
                            />
                            <AlertDialogFooter>
                                <AlertDialogCancel>İptal</AlertDialogCancel>
                                <AlertDialogAction onClick={handleNewReport} disabled={isSubmitting}>
                                    {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                    Oluştur
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                </div>
            </CardHeader>
            <CardContent>
                <div className="space-y-4">
                    {initialReports?.length === 0 ? (
                        <div className="flex h-40 flex-col items-center justify-center rounded-md border-2 border-dashed bg-muted/50 text-center">
                            <p className="text-sm font-medium text-muted-foreground">Henüz hiç rapor oluşturulmadı.</p>
                        </div>
                    ) : (
                        <div className="border rounded-md">
                            {initialReports?.sort((a, b) => a.name.localeCompare(b.name)).map(report => (
                                <div key={report.id} className="flex items-center justify-between p-4 border-b last:border-b-0 hover:bg-muted/50 transition-colors">
                                    <span className="font-medium flex items-center gap-2">
                                        <span className="h-2 w-2 rounded-full bg-blue-500"></span>
                                        {report.name}
                                    </span>
                                    <div className="flex items-center gap-2">
                                        <Button variant="outline" size="sm" onClick={() => handleEditReport(report)}>
                                            <Edit className="mr-2 h-4 w-4" /> Görüntüle / Düzenle
                                        </Button>
                                        <AlertDialog>
                                            <AlertDialogTrigger asChild>
                                                <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive">
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            </AlertDialogTrigger>
                                            <AlertDialogContent>
                                                <AlertDialogHeader>
                                                    <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                                                    <AlertDialogDescription>
                                                        "{report.name}" raporunu ve içindeki tüm satış verilerini kalıcı olarak silmek istediğinizden emin misiniz?
                                                    </AlertDialogDescription>
                                                </AlertDialogHeader>
                                                <AlertDialogFooter>
                                                    <AlertDialogCancel>İptal</AlertDialogCancel>
                                                    <AlertDialogAction onClick={() => handleDeleteReport(report.id)} className="bg-destructive">Sil</AlertDialogAction>
                                                </AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}
