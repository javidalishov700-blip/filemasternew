# FileWing için App Store adlandırması

Apple Search API üzerinden software kategorisinde ülkeye göre alınan ilk sekiz sonuca kadar örnekler incelendi. Bu sorguların sırası zamanla değişebilir. Arama hacmi, indirme sayısı ve anahtar kelime rekabeti ölçülmedi.

| Pazar ve sorgu | Sonuç örnekleri | Karar |
| --- | --- | --- |
| [ABD — file converter](https://itunes.apple.com/search?term=file+converter&country=us&entity=software&limit=8) | File Converter, The Document Converter, PDF to Word - File Converter + | Ana başlıkta File Converter ifadesini koru. |
| [ABD — pdf editor](https://itunes.apple.com/search?term=pdf+editor&country=us&entity=software&limit=8) | Acrobat Reader: PDF Editor, PDF Expert: Editor & Reader | Alt başlığı PDF Editor ile başlat. |
| [Türkiye — dosya dönüştürücü](https://itunes.apple.com/search?term=dosya+d%C3%B6n%C3%BC%C5%9Ft%C3%BCr%C3%BCc%C3%BC&country=tr&entity=software&limit=8) | PDF Converter - Word to PDF, File Converter: PDF Video MP3 | Türkçe başlık kullan, alt başlıkta PDF ve Word belirt. |
| [Rusya — конвертер файлов](https://itunes.apple.com/search?term=конвертер+файлов&country=ru&entity=software&limit=8) | Конвертер документов, Медиа Конвертер - видео в mp3 | Yerel dilde işlevi belirt, biçim adlarını koru. |

FileWing sorgusunda ABD, Birleşik Krallık, Almanya, Türkiye ve Rusya sonuçlarında boşluklar kaldırılınca FileWing içeren bir başlık görülmedi. Bu kontrol marka araştırması veya ad rezervasyonu yerine geçmez.

İlk mağaza görsellerinde sırasıyla imza ekleme, PDF metnini Word'e aktarma ve görselleri tek PDF yapma akışlarını gerçek bir iPhone üzerinde gösterin. Aşağıdaki görseller tarayıcı önizlemeleridir.

[English](screens/en) · [Русский](screens/ru) · [Türkçe](screens/tr)

`python tests/store_views.py` ve `python tests/store_views.py --ipad` ile iPhone ve iPad boyutunda yerelleştirilmiş önizlemeler üretilebilir.

Yayın sonrasında App Store Connect Analytics'te App Store Search kaynağını ülke bazında izleyin. Gösterimler, ürün sayfası görüntülemeleri, ilk indirmeler ve dönüşüm oranını karşılaştırın. Ekran görüntüsü denemelerinde tek değişkeni değiştirin.

## İlk yayın ve tanıtım

[No Ads penceresi](no-ads-tr.png) simüle edilmiş fiyat içeren bir arayüz kontrolüdür. Mağaza için gerçek ürünü ve cihaz görüntülerini kullanın. Hedef fiyat aylık 4,99 USD ve yıllık 29,99 USD. Deneme süresi yok. Ülkeye göre fiyatı StoreKit sağlar. Fiyat ve reklam sıklığı için henüz gerçek kullanıcı verisi yok.

### Ekran görüntüsü sırası

| Sıra | English | Türkçe | Русский | Gösterilecek ekran |
| --- | --- | --- | --- | --- |
| 1 | Fix text right on the PDF | PDF’teki yazıyı düzelt | Исправьте текст в PDF | Desteklenen bir PDF’de seçili metin ve önizleme |
| 2 | Turn photos into one PDF | Fotoğrafları tek PDF yap | Соберите фото в один PDF | Sıralanmış üç görsel ve çıktı |
| 3 | Scan and print | Tara ve yazdır | Сканируйте и печатайте | Tarama ve AirPrint seçenekleri |
| 4 | Choose your file size | Boyutu karşılaştır | Сравните размеры | MP4 çözünürlükleri ve tahmini MB |
| 5 | Edit DOCX on your phone | Telefonda DOCX düzenle | Редактируйте DOCX на телефоне | Paragraf düzenleyici |

### Reels, Shorts ve TikTok için üç kısa demo

Kendi örnek belgelerinle dikey ekran kaydı al. İlk iki saniyede sonucu, sonraki sekiz saniyede işlemi ve son iki saniyede uygulama adını göster. Her videoda tek iş anlat.

| Konu | Ekran kaydı | Paylaşım metni |
| --- | --- | --- |
| Ders notları | Üç fotoğraf seç, sıralarını değiştir ve tek PDF dışa aktar | Üç sayfa, tek dosya. Ders notlarını FileWing ile sırala ve PDF olarak paylaş. |
| Son dakika düzeltmesi | Örnek PDF’de yanlış tarihi seç, düzelt, kopya kaydet | Tarih yanlış mı? Seçilebilir PDF metnini iPhone’unda düzelt. FileWing’i App Store’da ara. |
| Büyük video | Kendi videonda 1080p ve 720p için tahmini MB değerlerini göster | Göndermeden önce boyutu karşılaştır. FileWing’de videon için uygun çözünürlüğü seç. |

### Yayın sonrası değerlendirme

İlk hafta App Store Connect’te arama kaynaklı ürün sayfası dönüşümünü, birinci ve yedinci gün geri dönüşünü, abonelik başlangıçlarını ve iptalleri ülke bazında kaydet. AdMob’da banner, geçiş ve ödüllü video gelirlerini ayrı izle. İkinci denemede yalnız ilk mağaza görselini değiştirip PDF düzenleme ve fotoğraftan PDF mesajlarını karşılaştır. Düşük örneklemde kazanan ilan etme. Reklam geliri artarken geri dönüş düşerse gösterim sıklığını azaltıp tekrar ölç. Uygulamaya kişisel dosyaları izleyen bir analiz servisi eklenmedi.
