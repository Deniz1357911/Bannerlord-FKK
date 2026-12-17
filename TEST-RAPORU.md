# Calradia · Teslim ve doğrulama raporu

## Teslim edilen kapsam

- Ana oyun Calradia’sından 53 şehir, 67 kale ve 273 köy. Altı başlangıç krallığı. Birleşik İmparatorlukta 19 şehir, 25 kale ve 97 köy.
- Oyun yükseklik verisinden çizilmiş 2265 × 1905 rölyef. Bağımsız yerleşim ve sınır katmanları, 120 bölge, 266 ortak sınır çifti, görsel kara payları, arama, konuma odaklama, tam ekran, fare ve dokunmatik gezinme.
- Yerleşim sahipliği, bağlı köy aktarımı, özel köy yönetimi, ayrı kuşatma kararı, özel krallıklar ve renkler, birleştirme/silme, yerleşim ekleme/düzenleme ve otomatik özel bölge bölme.
- Yönetici oturumları, salt okunur delege ekranı, sunucu tarafında sürüm denetimi, canlı güncellemeler, revizyon tarihçesi, geçmiş harita karşılaştırması, geri alma ve senaryolar.
- Kalıcı veritabanı, bağımsız günlük ve elle alınan siyasi durum yedekleri, geri yükleme ve JSON içe/dışa aktarma.

## Çalıştırılan kontroller

| Alan | Doğrulanan sonuç |
| --- | --- |
| Yerleşim evreni | 393 kimlik, ad, tür, başlangıç krallığı ve köy–merkez ilişkisi karşılaştırıldı. İki koordinat kaynağı arasındaki fark en fazla 0,005 oyun birimi. |
| Coğrafya | 393 noktanın tamamı kendi kara poligonunun içinde. 120 bölgenin ölçülen alanı ve 25 birim² sahipsiz kara, toplam 1.023.814 birim² yönetilebilir alanı veriyor. Deniz ve iç su hücrelerine atama yok. |
| Fetih | Bir şehir ve bir kale devredildi. Bölge payı ve bağlı köyler yeni sahibe geçti. Özel köy sahipliği olan durumda da aktarım kontrol edildi. |
| Krallıklar | Kurma, özel HEX renk, yeniden adlandırma, silme, birleştirme ve eski başlangıç sahibinin korunması sınandı. |
| Yerleşimler | Yeni bir kale için ana bölge bölündü. Merkez, bağlı köy, sahil, göl, ada, sınır komşuluğu, ardışık bölme ve toplam alan korundu. Köy ekleme, yeniden bağlama, düzenleme ve pasifleştirme sınandı. |
| Canlılık | Ayrı oturumlu HTTP istemcileriyle canlı bildirim ve revizyon okuması test edildi. Ayrıca masaüstü ve 390 piksel genişliğindeki mobil Chrome görünümü açıkken test yöneticisi Poros’u devretti. İki ekran yenileme yapılmadan Sturgiya’yı ve fetih kaydını gösterdi. |
| Eşzamanlılık | Aynı sürümü kullanan iki yazmanın biri kabul edildi, diğeri HTTP 409 aldı. Aynı işlem kimliğiyle tekrar gönderim ikinci kayıt oluşturmadı. |
| Yetki | Oturumsuz yazma ve dışa aktarma, hatalı parola ve farklı kökenden gelen yazma reddedildi. İlk kayıt site sahibine ayrıldı. |
| Kalıcılık | Yerel sunucu işlemi durdurulup aynı SQLite dosyasıyla yeniden başlatıldı. Son revizyon, eski fetih ve 120 coğrafi kayıt korundu. |
| Senaryo ve yedek | Senaryo kaydetme, sıfırlama, geri yükleme, geri alma, dışa aktarma ve yeniden içe aktarma test edildi. Ayrı depodaki adlandırılmış ve günlük yedekler boş bir veritabanına geri yüklendi. |
| Tarayıcı | Masaüstü görünümü, yakınlaştırma/uzaklaştırma, merkezleme, katmanlar, arama, köy/şehir dosyası, hızlı seçim, denize tıklama, hareket eşiği, tam ekran görünümü, istatistik tablosu ve tarihçe açıldı. Sürüklemede görüntü değişti, seçili Poros korundu. |
| Hatalı veri | Suya ve harita dışına konum, yinelenen kimlik/ad, eksik temel yerleşim, geçersiz sahip ve bozuk köy bağı reddedildi. |

Otomatik test komutu `npm test`. Son çalıştırmada 14 test geçti, 0 test başarısız oldu. Tarayıcı kontrolleri ayrıdır. Başlangıç verisine test fetihleri eklenmez.

## Sınırlar ve kapsam dışında kalan doğrulamalar

Kontrol poligonları, gerçek yerleşim ve kara ağına göre üretilmiş MUN sınırlarıdır. Yüzölçümleri harita birimi² cinsinden verilir. Alan yüzdesi, gezinilebilir kara alanı üzerinden hesaplanır. Oyun motorunun resmî idari hudutlarını gösteren bir veri seti doğrulanmadı. Rölyefte deniz rengi ve kıyı taraması görseldir. War Sails ayrı coğrafyası kapsam dışıdır. Fiziksel telefon, Safari/Firefox uyumluluğu ve tam konferans süresinde çok sayıda eşzamanlı delegeyle yük testi yapılmadı.

Üç girdinin ikisi okunabilir projeydi. `OKComputer_Kimi_Özellikleri.zip` içinde süre aşımına uğramış erişim yanıtı vardı. Bu dosyadan özellik ya da veri kurtarılamadı. Diğer girdiler kendi arşivlerinde duruyor. İlk projedeki Anadolu biçimli şematik harita ve ikinci projedeki 304 kayıt, doğrulanan ana oyun atlasıyla değiştirildi.

## Erişim

Site sahibi ilk yönetici hesabını **Kriz ekibi** üzerinden oluşturur. Delegeler Site paylaşımında görüntüleyici eklenerek erişir. Windows ve kendine ait sunucu kurulumu README.md içinde anlatılır. Veri kaynakları ve hak bilgileri `public/kaynaklar.md` dosyasındadır.
