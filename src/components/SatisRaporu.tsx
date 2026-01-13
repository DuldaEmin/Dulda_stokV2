'use client';
import { useState, useMemo } from 'react';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { Siparis, SiparisUrun } from '@/lib/types';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FileDown } from 'lucide-react';

interface Props {
  onMessage: (msg: string) => void;
  currentPanel: 'boru' | 'cubuk';
}

const COLORS = [
  '#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#AF19FF', '#FF1919',
  '#28B463', '#F39C12', '#3498DB', '#9B59B6', '#E74C3C', '#1ABC9C'
];

export function SatisRaporu({ onMessage, currentPanel }: Props) {
  const firestore = useFirestore();
  const siparislerRef = useMemoFirebase(() => firestore ? collection(firestore, 'siparisler') : null, [firestore]);
  const { data: siparisler, isLoading: loading } = useCollection<Siparis>(siparislerRef);
  
  const [filterDays, setFilterDays] = useState('all');

  const satisKayitlari = useMemo(() => {
    return siparisler?.filter(s => s.durum === 'tamamlandi' && s.teslim_edilen_tarih) ?? [];
  }, [siparisler]);

  const filteredData = useMemo(() => {
    const now = new Date();
    const days = filterDays === 'all' ? Infinity : parseInt(filterDays);
    
    return satisKayitlari.filter(item => {
      if (days !== Infinity) {
        const saleDate = new Date(item.teslim_edilen_tarih!);
        const timeDiff = now.getTime() - saleDate.getTime();
        const daysDiff = timeDiff / (1000 * 3600 * 24);
        if (daysDiff > days) return false;
      }
      
      // Check if any product in the order matches the current panel type
      return item.urunler.some(p => p.urun_tipi === currentPanel);
    });
  }, [satisKayitlari, filterDays, currentPanel]);

  const aggregatedSales = useMemo(() => {
    const agg: { [key: string]: { name: string; value: number } } = {};

    filteredData.forEach(sale => {
      sale.urunler.forEach(urun => {
        if (urun.urun_tipi !== currentPanel) return;

        const detay = urun.urun_detay;
        let key = `${detay.cap || '?'}`;
        if (urun.urun_tipi === 'boru') {
          key += ` / ${detay.kalinlik || '?'}mm`;
        }
        if (detay.renk) {
          key += ` - ${detay.renk}`;
        }

        if (!agg[key]) {
          agg[key] = { name: key, value: 0 };
        }
        agg[key].value += urun.adet;
      });
    });

    return Object.values(agg).sort((a, b) => b.value - a.value);
  }, [filteredData, currentPanel]);

  const totalSales = useMemo(() => {
     return filteredData.reduce((sum, item) => {
        const panelTotal = item.urunler
            .filter(p => p.urun_tipi === currentPanel)
            .reduce((urunSum, urun) => urunSum + urun.adet, 0);
        return sum + panelTotal;
    }, 0);
  }, [filteredData, currentPanel]);
  
  const getRowDescription = (urun: SiparisUrun) => {
    const detay = urun.urun_detay;
    if (urun.urun_tipi === 'boru') {
        return `Ø${detay.cap || '?'}mm, Kalınlık: ${detay.kalinlik || '?'}mm, Renk: ${detay.renk || '?'}`;
    }
    return `Ø${detay.cap || '?'}mm, Renk: ${detay.renk || '?'}`;
  }


  if (loading) {
    return <div className="text-center py-8 text-muted-foreground">Yükleniyor...</div>;
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Satış Raporu</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-4 items-center">
            <Select value={filterDays} onValueChange={setFilterDays}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Zaman Aralığı" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm Zamanlar</SelectItem>
                <SelectItem value="30">Son 30 Gün</SelectItem>
                <SelectItem value="90">Son 90 Gün</SelectItem>
                <SelectItem value="365">Son 1 Yıl</SelectItem>
              </SelectContent>
            </Select>
            <div className="flex-1 text-sm text-muted-foreground">
              {currentPanel === 'boru' ? 'Boru' : 'Çubuk'} satış raporu görüntüleniyor.
            </div>
        </CardContent>
      </Card>
      
      {filteredData.length === 0 ? (
        <Card>
          <CardContent className="text-center py-12 text-muted-foreground">
            Bu kriterlere uygun satış kaydı bulunamadı.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <Card className="lg:col-span-3">
            <CardHeader>
                <CardTitle>Detaylı Satış Listesi</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Müşteri</TableHead>
                      <TableHead>Ürün Detayı</TableHead>
                      <TableHead>Adet</TableHead>
                      <TableHead>Tarih</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredData.flatMap((item) =>
                        item.urunler
                            .filter(p => p.urun_tipi === currentPanel)
                            .map((urun, index) => (
                                <TableRow key={`${item.id}-${index}`}>
                                    <TableCell className="font-medium">{item.musteri_adi}</TableCell>
                                    <TableCell>{getRowDescription(urun)}</TableCell>
                                    <TableCell>{urun.adet}</TableCell>
                                    <TableCell>{new Date(item.teslim_edilen_tarih!).toLocaleDateString('tr-TR')}</TableCell>
                                </TableRow>
                            ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
             <CardHeader>
                <CardTitle>Satış İstatistikleri</CardTitle>
            </CardHeader>
            <CardContent>
                <div className="w-full h-80">
                   <ResponsiveContainer>
                        <PieChart>
                          <Pie
                            data={aggregatedSales}
                            cx="50%"
                            cy="50%"
                            labelLine={false}
                            outerRadius={80}
                            fill="#8884d8"
                            dataKey="value"
                            label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                          >
                            {aggregatedSales.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip formatter={(value) => [`${value} adet`, 'Satış Miktarı']} />
                          <Legend />
                        </PieChart>
                    </ResponsiveContainer>
                </div>
                <div className="text-center mt-4 font-bold text-lg">
                    Toplam Satış: {totalSales} adet
                </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
