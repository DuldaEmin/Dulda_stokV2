
'use client';

import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { BoruStok } from '@/components/BoruStok';
import { CubukStok } from '@/components/CubukStok';
import { SatisRaporu } from '@/components/SatisRaporu';
import { Siparisler } from '@/components/Siparisler';
import { IcTalepler } from '@/components/IcTalepler';
import { Musteriler } from '@/components/Musteriler';
import { Proforma } from '@/components/Proforma';
import { MessageBox } from '@/components/MessageBox';
import { FiyatListesi } from '@/components/FiyatListesi';
import { Login } from '@/components/Login';
import { YonetimPaneli } from '@/components/YonetimPaneli';
import { CostDashboard } from '@/components/product-cost/CostDashboard';
import { Package, TrendingUp, Users, LogOut, ShoppingCart, Briefcase, ChevronDown, Warehouse, Factory, FileText, Tags, Shield, Calculator } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

type Panel = 'boru' | 'cubuk' | 'stats' | 'siparisler' | 'musteriler' | 'icTalepler' | 'proforma' | 'fiyatListesi' | 'yonetim' | 'productCost';

export default function AppContent() {
  const { user, isAuthenticated, isAuthLoading, logout } = useAuth();
  const [activePanel, setActivePanel] = useState<Panel>('boru');
  const [dataPanel, setDataPanel] = useState<'boru' | 'cubuk'>('boru');
  const [message, setMessage] = useState('');

  if (isAuthLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-100 dark:bg-gray-900">
        <div className="flex flex-col items-center">
          <div className="animate-spin rounded-full border-8 border-gray-200 border-t-[#3498db] h-32 w-32 mb-4"></div>
          <p className="text-xl font-semibold text-gray-700 dark:text-gray-200">Uygulama Yükleniyor...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Login onMessage={setMessage} />;
  }

  const { permissions } = user;

  const handlePanelChange = (panel: Panel) => {
    setActivePanel(panel);
    if (panel === 'boru' || panel === 'cubuk') {
      setDataPanel(panel);
    }
  };

  const showMessage = (msg: string) => {
    setMessage(msg);
  };

  const renderPanel = () => {
    if (!permissions) {
      return <div className="text-center py-8 text-muted-foreground">Yetkiler yüklenemedi. Lütfen sayfayı yenileyin.</div>;
    }
    switch (activePanel) {
      case 'boru':
        return <BoruStok onMessage={showMessage} permissions={permissions.boruStok} />;
      case 'cubuk':
        return <CubukStok onMessage={showMessage} permissions={permissions.cubukStok} />;
      case 'stats':
        return <SatisRaporu onMessage={showMessage} currentPanel={dataPanel} />;
      case 'siparisler':
        return <Siparisler onMessage={showMessage} permissions={permissions.siparisler} />;
      case 'icTalepler':
        return <IcTalepler onMessage={showMessage} permissions={permissions.icTalepler} />;
      case 'musteriler':
        return <Musteriler onMessage={showMessage} permissions={permissions.musteriler} />;
      case 'proforma':
        return <Proforma onMessage={showMessage} permissions={permissions.proforma} />;
      case 'fiyatListesi':
        return <FiyatListesi onMessage={showMessage} permissions={permissions.fiyatListesi} />;
      case 'yonetim':
        return <YonetimPaneli onMessage={showMessage} permissions={permissions.yonetimPaneli} />;
      case 'productCost':
        return <CostDashboard onMessage={showMessage} permissions={permissions.yonetimPaneli} />;
      default:
        return <BoruStok onMessage={showMessage} permissions={permissions.boruStok} />;
    }
  }

  const isStokPanelActive = ['boru', 'cubuk'].includes(activePanel);
  const isOtherPanelActive = ['musteriler', 'stats', 'fiyatListesi', 'yonetim'].includes(activePanel);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-200">
      <MessageBox message={message} onClose={() => setMessage('')} />

      <div className="container mx-auto px-4 py-8 max-w-7xl">
        <Card className="mb-6">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Package className="text-primary" size={32} />
                <h1 className="text-3xl font-bold">Boru & Çubuk Stok Yönetimi</h1>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <p className="text-sm font-medium">{user?.username}</p>
                </div>
                <Button onClick={logout} variant="ghost" size="icon" title="Çıkış Yap">
                  <LogOut size={20} className="text-muted-foreground" />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex gap-2 flex-wrap">

                {permissions?.boruStok?.view && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant={isStokPanelActive ? 'default' : 'secondary'}>
                        <Warehouse className="mr-2 h-4 w-4" />
                        Stoklar
                        <ChevronDown className="ml-2 h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem onClick={() => handlePanelChange('boru')}>
                        Boru Stok
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handlePanelChange('cubuk')}>
                        Çubuk Stok
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}

                {permissions?.siparisler?.view && <Button onClick={() => handlePanelChange('siparisler')} variant={activePanel === 'siparisler' ? 'default' : 'secondary'}><ShoppingCart size={18} />Siparişler</Button>}

                {permissions?.icTalepler?.view && <Button onClick={() => handlePanelChange('icTalepler')} variant={activePanel === 'icTalepler' ? 'default' : 'secondary'}><Factory size={18} />İç Talepler</Button>}

                {permissions?.proforma?.view && <Button onClick={() => handlePanelChange('proforma')} variant={activePanel === 'proforma' ? 'default' : 'secondary'}><FileText size={18} />Proforma Teklif</Button>}

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant={isOtherPanelActive ? 'default' : 'secondary'}>
                      Diğer Paneller
                      <ChevronDown className="ml-2 h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    {permissions?.fiyatListesi?.view && (
                      <DropdownMenuItem onClick={() => handlePanelChange('fiyatListesi')}>
                        <Tags className="mr-2 h-4 w-4" />
                        <span>Fiyat Listesi</span>
                      </DropdownMenuItem>
                    )}
                    {permissions?.musteriler?.view && (
                      <DropdownMenuItem onClick={() => handlePanelChange('musteriler')}>
                        <Briefcase className="mr-2 h-4 w-4" />
                        <span>Müşteriler</span>
                      </DropdownMenuItem>
                    )}
                    {permissions?.satisRaporu?.view && (
                      <DropdownMenuItem onClick={() => handlePanelChange('stats')}>
                        <TrendingUp className="mr-2 h-4 w-4" />
                        <span>Satış Raporu</span>
                      </DropdownMenuItem>
                    )}
                    {permissions?.yonetimPaneli?.view && (
                      <DropdownMenuItem onClick={() => handlePanelChange('yonetim')}>
                        <Shield className="mr-2 h-4 w-4" />
                        <span>Yönetim Paneli</span>
                      </DropdownMenuItem>
                    )}
                    {permissions?.yonetimPaneli?.view && (
                      <DropdownMenuItem onClick={() => handlePanelChange('productCost')}>
                        <Calculator className="mr-2 h-4 w-4" />
                        <span>Maliyet Analizi</span>
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            {renderPanel()}
          </CardContent>
        </Card>

        <div className="mt-6 text-center text-sm text-muted-foreground">
          <p>Pleksi Stok Takip Sistemi - Firebase Studio Sürümü</p>
        </div>
      </div>
    </div>
  );
}
