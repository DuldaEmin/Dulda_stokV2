# Fabrika Stok Takip (Vite Sürümü)

Bu proje, orijinal "Firebase Studio" projesinin **Vite + React** teknolojisiyle yeniden oluşturulmuş, canlıya uygun versiyonudur.

## Kurulum
Bu klasörde (`fabrik_stok_takip`) bir terminal açın ve aşağıdaki komutu çalıştırın:

```bash
npm install
```

Eğer kurulumda hata alırsanız, zorla kurulum yapmayı deneyin:
```bash
npm install --force
```

## Geliştirme Modunda Çalıştırma (Ön İzleme)
Projeyi tarayıcıda görmek için:

```bash
npm run dev
```

## Canlıya Hazırlama (Build)
Projeyi yayına hazırlamak için derleyin:

```bash
npm run build
```

## Firebase'e Yükleme (Deploy)
1. Firebase araçlarını yükleyin (eğer yoksa):
   ```bash
   npm install -g firebase-tools
   ```
2. Giriş yapın:
   ```bash
   firebase login
   ```
3. Projeyi başlatın (Hosting seçin):
   ```bash
   firebase init hosting
   ```
4. Yayına alın:
   ```bash
   firebase deploy
   ```
