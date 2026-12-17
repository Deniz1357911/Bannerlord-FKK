# Yerleşim verileri

Varsayılan MUN senaryosu Bannerlord'un ana oyunundaki **53 şehir, 67 kale ve 273 köyü** kapsar. Bu sürüme ait kampanya konumları ve 273 idarî köy bağlantısı kullanıldı. Harita kapsamı War Sails'in ayrı dünyasını, haydut sığınaklarını ve oyunun özel yerleşim bileşenini dışarıda bırakır.

| Krallık | Şehir | Kale | Köy |
| --- | ---: | ---: | ---: |
| Kalradya İmparatorluğu | 19 | 25 | 97 |
| Vlandiya | 8 | 8 | 36 |
| Battanya | 5 | 8 | 33 |
| Sturgiya | 7 | 8 | 32 |
| Kuzait | 6 | 9 | 35 |
| Aseray | 8 | 9 | 40 |

### Kaynak ve seçim

- AWAKE Calradia coğrafya arşivinin temel oyun tablosu, `SandBox` kampanyasının yerleşim kimliklerini, bileşenlerini, koordinatlarını ve başlangıçtaki klan–krallık ilişkilerini içerir. Kullanılan anlık sürüm `3a1c7f04ae58ef9949f29160d7f2ef79aa1d4508`. [Ham tablo](https://raw.githubusercontent.com/Nobody-zz/awake-calradia-research-atlas/3a1c7f04ae58ef9949f29160d7f2ef79aa1d4508/research/geo/90/DATA/calradia-map-atlas-v1.0/native_settlements.csv) · [Manifesto](https://github.com/Nobody-zz/awake-calradia-research-atlas/blob/3a1c7f04ae58ef9949f29160d7f2ef79aa1d4508/research/geo/90/DATA/calradia-map-atlas-v1.0/map_manifest.json)
- BannerlordDB'nin `vanilla` harita profili ikinci bağımsız veri aktarımı olarak kullanıldı. 393 kaydın her birinde ad, tür, idarî üst merkez ve başlangıç krallığı eşleşti. İki koordinat kaynağının farkı, ikinci kaynağın iki ondalık basamağa yuvarlama sınırı olan 0,005 oyun birimini aşmadı. [Dünya haritası](https://bannerlorddb.com/map) · [Harita verisi](https://bannerlorddb.com/api/map?profile=vanilla&lang=en)
- Bir köy, oyun verisindeki `bound` alanının gösterdiği şehir veya kaleye bağlıdır. Köyün mal sattığı pazar farklı olabilir. Sahiplik, başlangıçta o köyün bağlı olduğu fiefin sahibine göre belirlendi. [Bannerlord Modding dokümantasyonu](https://github.com/Bannerlord-Modding/Documentation/blob/master/docs/_tutorials/new_settlements.md)
- Oyun koordinatlarında kuzeye doğru Y artar. 1510 × 1270 atlasında `x = 2 × (oyunX − 52)` ve `y = 2 × (670 − oyunY)` kullanılır. 393 işaretin tamamı atlas sınırları içindedir. Bölge yüzölçümü ve sahil doğruluğu ayrı coğrafi kontroller gerektirir.
- Oyundaki üç imparatorluk anahtarının (`empire`, `empire_s`, `empire_w`) başlangıç toprakları MUN senaryosunda `empire` kimliğinde birleşir.

## Arazi rölyefi ve tahmini kontrol bölgeleri

Nötr arazi katmanı, 4097 × 4097 ana oyun yükseklik örneklerinden ve ana haritanın 17.153 gezinme yüzeyinin sınıflarından bu atlas için çizildi. Su ve arazi sınıflandırmasının temeli gezinme ağıdır. Kıyı boyunca ince paralel çizgiler süsleme amaçlıdır. Dağ rengi, ışık, tarama ve güney tonları görselleştirme tercihleridir. Arka plan 2265 × 1905 pikseldir. Noktalar ve sınırlar aynı harita koordinatlarında ayrı katmanlar halinde çizilir. [Coğrafi araştırma arşivi](https://github.com/Nobody-zz/awake-calradia-research-atlas)

Oynanabilir kara hücreleri, 53 şehir, 67 kale ve 273 bağlı köyün kaynak konumlarından başlayarak sekiz yönde kara üzerinden en kısa mesafeyle merkezlere atandı. Ortak kaynak çizgilerinden komşu sınırları oluşturuldu. Göller, nehirler, deniz ve gezinme ağı dışındaki hücreler hesap dışındadır. 120 bölgede 1.023.789 harita birimi² atandı. 25 birim² bağlantısız kara sahipsiz kaldı. Toplam 1.023.814 birim², yüzdelerin paydasıdır. Her gerçek merkezin ve köyün ilgili poligonda kaldığı doğrulandı. Bu hudutlar, MUN için tahmin edilen yönetim alanlarıdır.

## Haklar ve görsel malzeme

Oyuna ait ad, coğrafya ve içerik hakları ilgili hak sahiplerindedir. Araştırma arşivinde açık bir genel yeniden dağıtım lisansı bulunamadı. Tablolardan olgusal alanlar alındı. Paket, arşivin ham harita dosyalarını, ticari oyun kaynaklarını, kaynak sitelerin kodunu veya resimli fan haritasını içermez. [BannerlordDB koşulları](https://bannerlorddb.com/terms) · [TaleWorlds](https://www.taleworlds.com/en/Games/Bannerlord)

Vesper_ tarafından hazırlanan tarihî siyasi harita, karşılaştırma için incelendi. Wikimedia Commons kaydında CC BY 2.5 lisansı belirtilir. Yayımlanan rölyef ve siyasi katmanlar ayrı olarak üretildi. [Commons kaydı](https://commons.wikimedia.org/wiki/File:Map_of_Calradia_1084.png)

Altı arma ve pusula özgün vektör çizimleridir. Üç temsili yerleşim gravürü bu arayüz için yapay zekâ desteğiyle üretildi. Yazı tipleri Cinzel, Spectral ve Source Sans 3 için lisans metinleri dağıtımın licenses klasöründedir. Hesaplamada kullanılan polygon-clipping ve bağımlılıklarının bildirimleri server/vendor klasöründedir.
