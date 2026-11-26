# TCDD Koltuk Takip — Chrome / Brave Eklentisi

Güncel sürüm **1.2.0**.

Python, terminal veya harici bot sunucusu gerektirmez. Normal açtığınız Chrome/Brave içindeki TCDD sefer listesinde (`/sefer-listesi`) çalışır; seçtiğiniz saat aralıklarına ve koltuk tiplerine göre müsaitlik yakaladığında **koltuğu otomatik olarak seçip 10 dakikalık süreyle kilitler** ve masaüstü/ses/Telegram üzerinden haber verir.

**Hızlı kurulum rehberi:** [tcdd-koltuk-takip/KURULUM.md](tcdd-koltuk-takip/KURULUM.md)

---

## v1.2.0 Yeni Özellikler

- **Otomatik Koltuk Seçimi ve Kilitleme (`Devam Et` dahil):** Müsait koltuk yakalandığında sekmeyi öne alır, hedef sefer kartını açar, seçili koltuk tipine uygun vagon tipini seçip **Seçin → Devam Et** ile `/koltuk-haritasi` ekranına geçer; uygun vagonda boş koltuğa tıklayıp cinsiyeti (varsayılan **Erkek**, popup üzerinden **Erkek / Kadın** seçilebilir) işaretleyerek koltuğu 10 dakikalık ödeme süresiyle kilitler.
- **Çoklu Kalkış Saat Aralığı:** `+ Aralık ekle` düğmesiyle birden fazla kalkış saat aralığı tanımlayabilirsiniz (ör. `10:00–11:00` ve `15:00–20:00`). Yalnızca tanımlı aralıkların herhangi birinde kalkan seferler izlenir.
- **Koltuk Tipi Filtreleri (Checkbox):** **Ekonomi**, **Business**, **Loca** ve **Tekerlekli sandalye** seçeneklerini ayrı ayrı işaretleyebilirsiniz. Hem arama hem de otomatik koltuk seçimi yalnızca işaretli tiplere göre çalışır (varsayılan olarak Tekerlekli sandalye kapalıdır).
- **Gelişmiş Telegram Bildirimleri:**
  - Koltuk bulunduğunda müsait sefer özeti gönderilir.
  - **Otomatik koltuk seçimi tamamlandığında** (veya seçilemezse nedeni ile birlikte) vagon, koltuk numarası ve cinsiyet bilgisiyle ayrı bildirim gönderilir.
  - **Bot bir sorun nedeniyle durduğunda** (güvenlik doğrulaması, zaman aşımı, sekmenin kapanması, sefer listesinden ayrılma vb.) Telegram'dan uyarı mesajı atılır.

---

## Kurulum

1. Chrome'da `chrome://extensions` veya Brave'de `brave://extensions` adresini açın.
2. Sağ üstten **Geliştirici modu**nu açın.
3. **Paketlenmemiş öğe yükle** düğmesine tıklayın.
4. Bu projenin içindeki **`tcdd-koltuk-takip`** klasörünü seçin (içinde doğrudan `manifest.json` bulunan klasör; ZIP dosyasının kendisini seçmeyin).
5. Eklentiyi tarayıcı araç çubuğuna sabitleyin.

**Güncelleme yapıyorsanız:** `chrome://extensions` sayfasında **TCDD Koltuk Takip** kartındaki **Yeniden yükle (↻)** simgesine basmanız yeterlidir (sürüm **1.2.0** görünmelidir).

---

## Nasıl Çalışır?

1. **Sefer Listesini Açma:** `https://ebilet.tcddtasimacilik.gov.tr/` üzerinden istediğiniz herhangi bir **tek yön** güzergâh ve tarih için arama yapıp `/sefer-listesi` ekranında kalın.
2. **Filtre ve Ayarlar:** Eklenti penceresini açıp:
   - **Kalkış saat aralıkları**nı girin (gerekirse `+ Aralık ekle` ile ek aralıklar ekleyin).
   - **Koltuk tipleri**nden izlemek istediklerinizi işaretleyin (*Ekonomi, Business, Loca, Tekerlekli sandalye*).
   - **Aralık (sn)** alanından kontrol sıklığını belirleyin (varsayılan `10`, en az `1` saniye).
   - **Koltuk bulunduğunda otomatik seç** seçeneğini ve cinsiyeti (**Erkek** / **Kadın**) ayarlayın.
   - Tüm ayarlar anında kaydedilir ve takip açıkken otomatik uygulanır.
3. **Hızlı Sayfa İçi Yenileme:** **Başlat**'a bastığınızda eklenti, her seferinde tüm sekmeyi yeniden yüklemek yerine TCDD arayüzünde bir sonraki tarihe geçip tekrar hedef tarihe dönerek sefer listesini sayfa içinde hızlıca tazeler (arayüze erişilemezse yedek olarak tam sekme yenilemesi kullanılır).
4. **Koltuk Yakalama ve Otomatik Seçim Akışı:**
   - Seçili saat aralıklarında ve işaretli koltuk tiplerinde müsaitlik görüldüğünde takip durdurulur, sekme öne alınır, masaüstü bildirimi, ses ve Telegram uyarısı tetiklenir.
   - Otomatik seçim açıksa eklenti sırayla:
     1. `/sefer-listesi` üzerinde hedef seferin detayını açar,
     2. İşaretli koltuk tiplerinden müsait olanı seçip **Seçin** ve **Devam Et** düğmelerine basar,
     3. `/koltuk-haritasi` açıldığında uygun koltuğu bulunan vagona geçer,
     4. Cinsiyet kısıtı çakışmayan ilk müsait koltuğa tıklayıp seçili cinsiyeti (**Erkek** / **Kadın**) işaretler,
     5. Koltuk TCDD tarafından 10 dakikalık geri sayımla kilitlendiğinde durur ve Telegram/masaüstü bildirimi gönderir.
   - Ödeme ve kişisel bilgi adımı kullanıcıya bırakılır; bilet otomatik satın alınmaz.

---

## Düzeltilen Hatalar (v1.2.0 Bug Fixes)

- **Sefer Kartı Açılmama Hatası (Bootstrap Collapse):** TCDD sefer listesinde `#gidisNbtn` düğmesinin kendisi değil içindeki `[data-toggle="collapse"]` elemanı akordeonu tetiklediği için tıklama hedefi düzeltildi.
- **Kısıtsız Koltukların Atlanması (`genderRestriction: "NONE"`):** TCDD koltuk haritasında cinsiyet kısıtı olmayan koltuklar `genderRestriction: "NONE"` döndürdüğünden, yalnızca gerçek `"MALE"` / `"FEMALE"` kısıtları filtrelenecek şekilde düzeltildi; `wagonTooltip` satır/sütun ayrıştırması sağlamlaştırıldı.
- **BotFather / Yeni Bot Anahtarında Sohbet Bulunamama Sorunu:**
  - Önceden başka bir bot bağlıyken yeni bir BotFather anahtarı girildiğinde eski botun `Sohbet ID` değeri input alanında kaldığı için `getUpdates` çağrılmıyordu; artık yeni anahtar girildiğinde eski `Sohbet ID` otomatik temizlenip yeni botun sohbetleri taranıyor.
  - Telegram `getUpdates` sorgusu yalnızca `message` yerine `message`, `edited_message` ve `my_chat_member` olaylarını da kapsayacak şekilde genişletildi; böylece yeni açılan botlarda `/start` / başlatma etkileşimleri kaçırılmıyor.
  - Sohbet bulunamadığında kullanıcıyı BotFather yerine kendi `@bot_adi` bağlantısına `/start` göndermeye yönlendiren net durum mesajı eklendi.

---

## Kişisel Telegram Bildirimi

Ortak bot veya gömülü anahtar yoktur; her kullanıcı kendi botunu bağlar:

1. Telegram'da [@BotFather](https://t.me/BotFather) ile `/newbot` diyerek kendi botunuzu oluşturun ve HTTP API anahtarını kopyalayın.
2. Eklentide **Telegram bildirimi** bölümünü açın, **BotFather API anahtarı** alanına anahtarınızı yapıştırın (veya TXT/JSON dosyasından yükleyin) ve **Bağla / Sohbet bul**'a basın.
3. Eklentide çıkan **`@botunuz` botunu Telegram'da aç** bağlantısına tıklayıp **kendi botunuza** `/start` gönderin *(BotFather'a değil)*.
4. Eklentide tekrar **Bağla / Sohbet bul**'a basın ve açılan listeden kendi özel sohbetinizi seçin.
5. **Deneme mesajı** ile bağlantıyı doğrulayın.

> Not: Aynı botu birden fazla kişi kullanırsa Telegram `getUpdates` o bota son 24 saatte yazan tüm sohbetleri listeler. Herkesin kendi BotFather botunu oluşturması önerilir.

---

## Güvenlik, Gizlilik ve Sınırlar

- Sefer okuma ve otomatik seçim yalnızca `https://ebilet.tcddtasimacilik.gov.tr/*` üzerinde çalışır. TCDD giriş parolası, kimlik/ödeme bilgisi veya çerez okunmaz.
- **Güvenlik doğrulaması (CAPTCHA)** çıkarsa eklenti durur ve Telegram/masaüstü bildirimi gönderir; doğrulamayı elle tamamlamanız gerekir.
- Telegram anahtarı yalnızca tarayıcının yerel `storage.local` alanında tutulur ve yalnızca resmi `https://api.telegram.org` adresiyle haberleşir.
- Bu sürüm **tek yön** ve **direkt** seferler içindir.

---

## Geliştirici Testleri

`tcdd-koltuk-takip` klasörü içinde:

```bash
npm test
```

Mevcut test paketi (**53 test**) koltuk tipi filtreleri, çoklu saat aralıkları, DSB ayrımı, tarih geçişli yenileme, otomatik koltuk seçimi tetiklemesi ve Telegram bot/sohbet/hata senaryolarını doğrular.
