// Hollysport mobil uygulamasının gizlilik politikası (App Store / Google Play gizlilik adresi: /privacy#uygulama).
// KAYNAK: hollysport-app reposu docs/hukuk/gizlilik-politikasi.md (uygulamadaki metnin birebir kopyası).
// Elle düzenleme: uygulamadaki metin değişince bu dosya oradan yeniden üretilir. Sitede yer tutucu yayınlanmaz;
// sorumlunun adresi ve sunucu bölgesi sitenin kendi ifadeleriyle yazılır.

export type AppPrivacySection = {
    title: string;
    paragraphs: string[];
    items: string[];
};

export const APP_PRIVACY_VERSION = "2026-12-01";

export const APP_PRIVACY_INTRO: string[] = [
    "Bu politika Hollysport mobil uygulaması (iOS ve Android) için geçerlidir. Uygulamayı geliştiren ve işleten: Umut Küçük (e-posta: iletisim@hollysport.net). Politikanın web adresi: https://hollysport.net/privacy. Ayrıntılı hukuki bilgi için KVKK Aydınlatma Metni ve Açık Rıza Metni'ne de bak."
];

export const APP_PRIVACY_SECTIONS: AppPrivacySection[] = [
    {
        "title": "Kısaca",
        "paragraphs": [],
        "items": [
            "Uygulama ücretsizdir; reklam yoktur, verilerin satılmaz.",
            "Uygulamada üçüncü taraf reklam veya analitik/izleme aracı yoktur; uygulama seni diğer uygulama ve sitelerde izlemez.",
            "Konumun yalnız rıza verirsen, yalnız katıldığın etkinliğin penceresinde paylaşılır ve yalnız yetkili adminler görür.",
            "Hesabını ve verilerini uygulamadan silebilirsin."
        ]
    },
    {
        "title": "Topladığımız veriler",
        "paragraphs": [],
        "items": [
            "Hesap bilgileri: ad soyad, kullanıcı adı, doğum tarihi, e-posta, telefon, isteğe bağlı cinsiyet, şifre (şifrelenmiş); 18 yaşından küçüksen veli telefonu.",
            "Profil: biyografi, fotoğraf, arka plan, ilgi alanları, gizlilik tercihleri.",
            "Etkinlik ve puan verileri: başvuru, teyit, yoklama, puan hareketleri, mağaza siparişleri, değerlendirmeler.",
            "Kullanıcı içeriği: sohbet mesajları, fotoğraflar, anket oyları, geri bildirimler, arkadaşlık ve engel/sessize alma kayıtları.",
            "Konum: rıza verirsen etkinlik penceresinde son canlı konum; sohbette bilerek gönderdiğin konum; yoklama kodu için bir kerelik konum doğrulaması (saklanmaz).",
            "Fotoğraflar: seçtiğin ya da çektiğin fotoğraflar.",
            "Cihaz: bildirim adresi (push token). Uygulama çökme raporu, reklam kimliği veya cihaz kimliği toplamayız."
        ]
    },
    {
        "title": "Neden kullanırız",
        "paragraphs": [
            "Üyeliği sürdürmek, etkinlik başvurularını ve yoklamayı yönetmek, sohbet ve sosyal özellikleri sunmak, bildirim göndermek, puan/liderlik/mağaza sistemini işletmek, güvenliği sağlamak ve kötüye kullanımı önlemek. Verilerini reklam veya satış için kullanmayız."
        ],
        "items": []
    },
    {
        "title": "Kimlerle paylaşırız",
        "paragraphs": [],
        "items": [
            "Diğer üyeler ve adminler: Aydınlatma Metni md.6'da ayrıntılı. Telefon, e-posta ve doğum tarihin diğer üyelere gösterilmez.",
            "Hizmet sağlayıcılar (bizim adımıza işleyenler): Supabase (veri tabanı, kimlik doğrulama, dosya depolama; sunucuları Türkiye dışında bulunabilir), Expo ve Apple/Google bildirim hizmetleri, Resend (e-posta gönderim hizmeti).",
            "Google Haritalar: \"Haritada aç\" dediğinde yer bilgisi Google'a gider.",
            "Kamu kurumları: yalnız kanuni talep halinde."
        ]
    },
    {
        "title": "Güvenlik",
        "paragraphs": [
            "Tüm veri alışverişi şifreli bağlantı (HTTPS/TLS) üzerinden yapılır. Veri tabanında satır bazlı erişim kuralları vardır: her üye yalnız görmesi gereken veriyi okuyabilir. Sohbet ve not tahtası fotoğrafları herkese kapalı depoda tutulur ve süreli bağlantıyla gösterilir. Başarısız şifre denemelerinde hesap geçici olarak kilitlenir."
        ],
        "items": []
    },
    {
        "title": "Saklama ve silme",
        "paragraphs": [
            "Sürelerin ayrıntısı Aydınlatma Metni md.7'dedir. Özet: canlı konum yalnız son konum olarak tutulur ve etkinlik penceresi bitince silinir; etkinlik sohbetinin metinleri bitişten 48 saat sonra silinir; arkadaş sohbeti fotoğrafları 30 gün sonra silinir.",
            "Hesabı silme: uygulamada Ayarlar > Hesabı sil. Silince profilin, puanların, siparişlerin, mesajların ve fotoğrafların kalıcı olarak silinir; başvuru kayıtlarındaki kişisel alanlar anonimleştirilir.",
            "Uygulamaya giremiyorsan silme talebini web üzerinden de iletebilirsin: https://hollysport.net/profile (giriş yapıp profilini düzenle ekranındaki hesap silme seçeneği), ya da iletisim@hollysport.net.",
            "Yasal zorunluluk veya güvenlik nedeniyle bazı kayıtlar sınırlı süre kalabilir: veri tabanı yedeklerinde en çok 30 gün; destek ve KVKK yazışmaları talebin sonuçlanmasından itibaren 1 yıl, sonra silinir."
        ],
        "items": []
    },
    {
        "title": "Çocuklar",
        "paragraphs": [
            "13 yaşından küçükler üye olamaz. 13-17 yaş arası üyeler uygulamayı veli veya vasisinin bilgisi ve izniyle kullanır; kayıtta bunu beyan eder ve velisinin telefon numarasını verir. Ekip gerektiğinde veliyle bu numaradan iletişime geçer; numara yalnız yetkili adminlere görünür."
        ],
        "items": []
    },
    {
        "title": "Haklarınız ve iletişim",
        "paragraphs": [
            "KVKK md.11 haklarını (bilgi alma, düzeltme, silme, itiraz) iletisim@hollysport.net adresinden kullanabilirsin. Şikâyet ve içerik bildirimleri için: iletisim@hollysport.net. Politika değiştiğinde uygulamada duyururuz."
        ],
        "items": []
    },
    {
        "title": "Yürürlük",
        "paragraphs": [
            "Yürürlük tarihi: 1 Aralık 2026. Sürüm: 2026-12-01."
        ],
        "items": []
    }
];
