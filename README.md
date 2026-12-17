# Calradia · The Grand Campaign

Bannerlord MUN kriz komitesi için Türkçe siyasi atlas. Başlangıç senaryosu 1084 ana oyununu, altı krallığı ve birleşik Kalradya İmparatorluğu’nu kullanır. Windows dağıtımında derlenmiş arayüz, yerel sunucu, kaynak kod, veri ve testler birlikte gelir.

## Konferansta açmak

**Yayımlanan sürüm.** Site sahibi ChatGPT hesabıyla siteyi açıp **Kriz ekibi** düğmesinden ilk kullanıcı adını ve en az 4 karakterli şifresini belirler. Kimlik kaydı, sunucunun doğruladığı site sahibi e-postasına bağlıdır. Kriz masası → Genel → Yönetici hesabı ekle ile diğer kriz ekibi üyelerine ayrı hesap açılabilir. Delegeler Site paylaşımından görüntüleyici erişimi alır. Her ziyaretçi uygulamaya delege olarak girer. Yönetim paneline ayrıca kullanıcı adı ve şifreyle giriş yapılır.

**Windows.** Node.js 24 LTS kurulu bilgisayarda dağıtım ZIP’ini bir klasöre çıkarıp `BASLAT.cmd` dosyasını çalıştırın. İlk çalıştırmada kendi kriz ekibi hesabınızı oluşturun. Komut penceresi açıkken tarayıcıdan `http://localhost:3000` adresine gidin. Aynı yerel ağdaki delegeler, sunucu bilgisayarının yerel IP adresi ve 3000 portuyla bağlanabilir. İnternette kendi sunucunuz üzerinden dağıtım için HTTPS sonlandıran bir ters vekil kullanın ve `CAMPAIGN_ORIGIN` değerini o HTTPS kökenine ayarlayın.

**Windows masaüstü uygulaması.** `release/Bannerlord FKK-Setup-x64.exe` kurulum dosyasını çalıştırın. İlk açılışta bu bilgisayardaki uygulama penceresinde **Kriz ekibi** bölümünden ilk yönetici kullanıcı adı ve şifresini oluşturun; bu kurulum yalnızca sunucu bilgisayarından yapılabilir. Uygulama yerel ağı `3000` portunda dinler; delegeler aynı ağdayken sunucu bilgisayarının `ipconfig` çıktısındaki IPv4 adresini `http://IP-ADRESİ:3000` biçiminde açar. Windows Güvenlik Duvarı izin isterse yalnızca özel ağlarda erişime izin verin. Veritabanı ve yedekler Windows kullanıcı profilindeki uygulama verisi klasöründe tutulur. Kaynak koddan kurulum dosyası üretmek için Windows’ta `npm ci` ve `npm run dist:win` komutlarını çalıştırın. Geliştirme sırasında masaüstü penceresini `npm run desktop` ile, tarayıcı sunucusunu `npm start` ile başlatabilirsiniz.

**macOS / Linux.** Dağıtım klasöründe `node scripts/first-run.mjs` komutu aynı ilk kurulumu ve sunucuyu başlatır. Terminalde ek yönetici hesabı için `npm run admin -- kullaniciadi` çalıştırılır.

**Kaynak koddan.** Node.js 24 LTS ile sırasıyla `npm ci`, `npm run build`, `npm test` ve `node scripts/first-run.mjs` çalıştırılır. Hazır dağıtımı kullanırken yeniden derleme veya paket kurulumu gerekmez.

## Harita ve yönetim

- Krallığı seçmek o krallığın topraklarını vurgular. Bir yerleşime ya da kontrol bölgesine tıklamak ayrıntılarını açar. Arama kutusu ve Enter tuşu eşleşmeye odaklanır.
- Fare tekerleği, iki parmakla yakınlaştırma, sürükleme ve harita düğmeleri kullanılabilir. Köyler yakınlaşınca görünür. Katmanlar menüsünden siyasi renkler, sınırlar, yerleşimler, kuşatmalar ve fetih vurguları değiştirilebilir.
- **Toprak** sekmesinde bir şehir veya kale seçin. Yeni sahibi seçip fethi onayladığınızda bölge, merkez ve bağlı köyler aynı işlemle aktarılır. Önceden özel sahip atanmış bağlı köyler de yeni sahibine geçer. Kuşatma işlemi tek başına toprak devretmez.
- **Krallık** sekmesinde ad, kısaltma, serbest HEX rengi, açıklama ve arma düzenlenebilir. Toprak sahibi bir krallığı birleştirmek veya silmek için devralan bir krallık seçilir. Başlangıçlardaki üç imparatorluk kanadı ayrı krallık olarak oluşturulmaz.
- **Yerleşim** sekmesinde şehir, kale ve köy eklenebilir, konum ya da köy bağlantısı düzenlenebilir. Yeni şehir veya kale mevcut bir kara bölgesini böler. Önceki merkez ve bağlı köyleri kendi tarafında kalır. Etkinliği kaldırılan yerleşimin tarihçesi korunur.
- **Genel** sekmesinde kampanya adı ve tarihi, senaryo kaydetme ve geri yükleme, geri alma, sıfırlama, JSON içe/dışa aktarma, bağımsız yedekler ve yönetici hesabı ekleme bulunur. Yönetici ekleme bölümünde kayıtlı kullanıcı adları listelenir; parolalar gösterilmez. JSON dosyası o andaki siyasi durumu taşır. Bir geri yükleme her zaman yeni bir tarihçe kaydı açar.
- Kriz masası → **Alokasyonlar** sekmesinde başlangıç listesindeki 50 karakter alokasyonu hazır gelir. Karakter, krallık, klan hazinesi, asker toplamı ve birlik dağılımı, şehirleri ve kaleleri düzenlenebilir. Her alokasyonun kendi şifresi ayrı üretilir veya yenilenir; delege `/delegeler.html` sayfasında yalnızca kendi kaydını görür.
- Aynı sekmedeki **Köylerden asker topla** işleminde her seçili köy için ayrı rastgele miktar belirlenir: dost köylerde en fazla 20, bağımsız köylerde 12, düşman köylerde 7 asker. Bütçe yetmezse mevcut bütçeyle kısmi alım yapılır. Bir kampanya ayı boyunca asker alınmayan köy bir kıdem seviyesi kazanır (Acemi, Tecrübeli, Kıdemli, Seçkin, Elit); birim fiyatları sırasıyla 20, 40, 70, 120 ve 180 dinardır.
- **Aylık eğitim talimatı** ile alokasyon başına yetiştirilecek asker sayısı, birlik adı ve aylık gider belirlenir. Kampanya ayı ilerlediğinde talimat otomatik işlenir; hazine aylık gideri karşılamıyorsa o ay atlanır ve sonraki ay yeniden denenir.
- **Maliye** sekmesinde şehir, kale ve bağlı köylerden gelir; ordu/garnizon maaşları ile yerleşim bakımı hesaplanır. Kriz ekibi bir kampanya ayında gelir-gider işlemini bir kez kaydedebilir. Delege panelinden alokasyonlar arası transfer, ticaret, haraç, hediye, sübvansiyon ve paralı asker ödemeleri yapılır; transfer/ticarette ücret %2 (10–500 dinar), diğer işlemler ücretsizdir. Hareketler alokasyon ve yönetici defterlerine yazılır.
- Tarihçedeki **Haritada gör** bir kaydın bütün siyasi haritasını açar. **Güncelle karşılaştır** o tarihteki ve güncel durumdaki yerleşim sahiplerini yan yana gösterir.

## Veri, canlı güncellemeler ve yedekler

Yayımlanan sürüm Cloudflare D1 ve R2 kullanır. Yerel sunucu WAL kipinde SQLite ve ayrı bir yedek klasörü kullanır. Yerel ayarlar `PORT`, `HOST`, `CAMPAIGN_DB`, `CAMPAIGN_BACKUPS` ve isteğe bağlı `CAMPAIGN_ORIGIN` değişkenlerinden okunur. Varsayılan dosya `runtime/campaign.sqlite`, yedekler `runtime/backups` altındadır. Yerel yönetici kullanıcı adları ve parola doğrulama hashleri bu SQLite veritabanındaki `admins` tablosunda tutulur; parolalar açık metin olarak saklanmaz. Yedek klasörünü farklı bir diske yönlendirmek mümkündür.

Her siyasi işlem revizyon numarasını doğrular. Tam durum, işlem kaydı ve devirler tek bir SQL yazımıyla kaydedilir. Eşzamanlı veya yinelenen talepler sürüm ve işlem kimliğiyle denetlenir. Tarayıcılar sunucu olay akışında (SSE) yeni revizyonu alınca haritayı günceller. Bağlantı yeniden açıldığında en son durum alınır. Akış gecikirse tarayıcı durumu periyodik olarak da kontrol eder.

Her UTC günündeki ilk siyasi değişiklikten hemen önce bağımsız bir siyasi durum yedeği alınır. Yönetici istediği zaman ayrıca adlandırılmış bağımsız bir yedek oluşturabilir. Geri yükleme şehirleri, sahipleri, özel bölgeleri, kuşatmaları ve kampanya bilgilerini geri getirir. Eski bir tarihte haritada gezinmek için sunucunun revizyon arşivi kullanılır. Bir sunucuyu başka bir makineye eksiksiz taşımak için yerel sunucuyu durdurup SQLite veritabanını ve yedek klasörünü birlikte kopyalayın.

## Kaynak ve doğrulama

`public/kaynaklar.md` veri sürümü, kaynaklar, lisans durumu ve coğrafi yaklaşımı açıklar. `db/atlas.json` sürümlenmiş temel atlası, `drizzle/` veritabanı şemasını, `tests/` otomatik kontrolleri içerir. Özgün arşivlerden alınan koordinatlar ile ilk iki taslaktaki şematik bölgeler, başlangıç konumlarını belirlemek için kullanılmadı. TEST-RAPORU.md teslim sırasında çalıştırılan kontrolleri listeler.
