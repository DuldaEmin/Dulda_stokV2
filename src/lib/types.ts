
export type BoruStok = {
  id: string;
  cap: string;
  thickness: string;
  length: string;
  color: string;
  adet: number;
  hedef: number;
};

export type CubukStok = {
  id: string;
  cap: string;
  length: string;
  color: string;
  bubble: string;
  adet: number;
  hedef: number;
};

export interface UrunDetay {
  cap?: string;
  kalinlik?: string;
  renk?: string;
  uzunluk?: string; // Sipariş için
  boy?: string; // Proforma ve Fiyat Listesi için
  [key: string]: any;
}

export interface Musteri {
  id: string;
  ad: string;
  kod?: string; // New Customer Code
  yetkili_kisi?: string;
  telefon?: string;
  email?: string;
  adres?: string;
  notlar?: string;
  iskontoOrani?: number;
}

export interface SiparisUrun {
  urun_tipi: 'boru' | 'cubuk';
  urun_detay: UrunDetay;
  adet: number;
  uretim_notu?: string;
}


export interface Siparis {
  id: string;
  musteri_id: string;
  musteri_adi: string; // Denormalized for display purposes
  musteri_kodu?: string; // Denormalized customer code for privacy
  urunler: SiparisUrun[]; // Changed from single product to an array
  durum: 'beklemede' | 'hazirlaniyor' | 'sevkiyata_hazir' | 'tamamlandi' | 'iptal';
  siparis_tarihi: string;
  teslim_tarihi?: string;
  teslim_edilen_tarih?: string;
  notlar?: string;
  created_by?: string;
  updated_by?: string;
  olusturan_kullanici?: string;
  proforma_no?: string;
  isIcTalep?: boolean; // UI flag for Internal Requests
  talep_no?: string;
  revision_pending?: boolean;
  last_revision_date?: string;
  previous_data?: any; // Using any to be flexible or Partial<Siparis>
}

export interface IcTalep {
  id: string;
  talep_eden_kullanici_id: string;
  talep_eden_kullanici_adi: string;
  urun_tipi: 'boru' | 'cubuk';
  urun_detay: UrunDetay;
  adet: number;
  durum: 'beklemede' | 'hazirlaniyor' | 'sevkiyata_hazir' | 'tamamlandi' | 'iptal';
  talep_tarihi: string;
  teslim_tarihi?: string;
  notlar?: string;
  talep_no?: string; // e.g. DLDİ-001
  revision_pending?: boolean;
  last_revision_date?: string;
  previous_data?: Partial<IcTalep>; // Snapshot of data before revision
}

export interface FiyatListesiUrunu {
  id: string;
  urun_tipi: 'boru' | 'cubuk';
  urun_detay: UrunDetay;
  birimFiyat: number;
}

export interface ProformaUrun {
  id: string;
  urun_tipi: 'boru' | 'cubuk';
  urun_detay: UrunDetay;
  adet: number;
  birim: 'Adet' | 'Metre' | 'Kg';
  birimFiyat: number;
  toplamFiyat: number;
}

export interface Proforma {
  id: string;
  proformaNo: string;
  proformaTarihi: string;
  dolarKuru: number;
  musteriId: string;
  musteriAdi: string;
  urunler: ProformaUrun[];
  iskontoOrani: number;
  indirimTutari: number;
  araToplam: number;
  kdvOrani: number;
  kdvTutari: number;
  genelToplam: number;
  genelToplamTL: number;
  odemeSekli: string;
  teslimKosullari: string;
  teslimTarihi?: string; // Delivery Date
  notlar?: string;
  durum: 'teklif' | 'onaylandi';
  olusturanKullanici: string;
}

export interface BankaHesabi {
  id: string;
  bankaAdi: string;
  subeKodu: string;
  hesapNo: string;
  iban: string;
}

export interface ProformaAyar {
  id: string;
  logoBase64?: string;
  notlar?: string;
  bankaHesaplari?: BankaHesabi[];
}
