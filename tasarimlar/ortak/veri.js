// On tasarımın ortak bilgi dosyası. Buradaki bir satır değişince hepsi güncellenir.
// Kaynak: CV (Aralık 2026) ve depoların kendi README / git geçmişi.
const EBS = {
  ad: 'Emir Bera Soğuk',
  posta: 'emirberasoguk@proton.me',
  github: 'https://github.com/emirberasoguk',
  linkedin: 'https://www.linkedin.com/in/emir-bera-soguk/',
  cv: '../Emir_Bera_Soguk_CV.pdf',

  projeler: [
    { id: 'retroproc', ad: 'RetroProc', dil: ['Rust'],
      kisa: '8086 için assembler, emülatör ve geliştirme ortamı.',
      uzun: 'emu8086’nın açık kaynak karşılığı; Linux, Windows ve macOS’ta çalışıyor. Resmî 84 örnek programın 83’ünü derliyor, 11 örnekte çıktısı aslıyla bayt bayt aynı. Yapay zekâ araçlarıyla geliştirdim.',
      url: 'https://github.com/emirberasoguk/RetroProc', demo: 'https://emirberasoguk.github.io/RetroProc/', ilk: '2026-11-28' },
    { id: 'willitboot', ad: 'willitboot', dil: ['C++'],
      kisa: 'Güncellemeden sonra bu bilgisayar açılır mı? Kurmadan önce söyler.',
      uzun: 'openSUSE Tumbleweed ve Arch Linux’ta güncellemeyi önce benzetimle çalıştırıyor; yeni çekirdeğe uymayan sürücüyü, dolu önyükleme bölümünü, eksik paketi önceden buluyor. Hiçbir şeyi değiştirmiyor, root istemiyor.',
      url: 'https://github.com/emirberasoguk/willitboot', ilk: '2026-12-22' },
    { id: 'hotspotd', ad: 'hotspotd', dil: ['Python'],
      kisa: 'WiFi erişim noktası kurulamıyorsa nedenini söyler.',
      uzun: 'Ağ kartının yeteneklerine, ülkenin kanal kurallarına ve AppArmor politikasına bakıyor; engelin nerede olduğunu ve nasıl düzeleceğini yazıyor. Hiçbir ek pakete ihtiyaç duymuyor.',
      url: 'https://github.com/emirberasoguk/hotspotd', ilk: '2026-09-01' },
    { id: 'lwh', ad: 'linux-wifi-hotspot', dil: ['Bash', 'AppArmor'],
      kisa: '4 binden fazla yıldızlı projede bulduğum hata; düzeltmem ana projeye girdi.',
      uzun: 'Dosya yerinde, izinler doğru, ama hostapd kendi ayarını açamıyordu. Neden AppArmor’daydı: tek bir * işareti / karakterini geçmez. Düzeltmem PR #532 ile kabul edildi.',
      url: 'https://github.com/lakinduakash/linux-wifi-hotspot/pull/532' },
    { id: 'picracker', ad: 'Pi-Cracker', dil: ['C', 'Bash'],
      kisa: 'Yetkili WPA/WPA2 testleri için hedefe özel parola adayı üretir.',
      uzun: 'Adayları diske yazmadan Hashcat’e aktarıyor, Türkçe parola alışkanlıklarını biliyor. Merak için π’nin basamaklarını da deniyor; bunun kaba kuvvetten hızlı olmadığını README’de açıkça yazdım.',
      url: 'https://github.com/emirberasoguk/Pi-Cracker', ilk: '2025-12-11' },
    { id: 'lidar', ad: 'LidarRansac-C', dil: ['C'],
      kisa: 'LIDAR nokta bulutunda duvarları bulur.',
      uzun: 'RANSAC’ı C ile sıfırdan yazdım. Gürültülü taramadan doğruları ayıklıyor, aralarındaki açıyı ve robota en yakın uzaklığı hesaplıyor.',
      url: 'https://github.com/emirberasoguk/LidarRansac-C', ilk: '2025-12-11' },
    { id: 'omarchy', ad: 'omarchy-suse', dil: ['Bash', 'Lua'],
      kisa: 'openSUSE için Hyprland ve caelestia masaüstü.',
      uzun: 'Yedi aşamalı bir kurulum betiği, çalışan bir yapılandırma, 19 yardımcı betik ve yolda karşılaşılan tuzakların yazılı kaydı.',
      url: 'https://github.com/emirberasoguk/omarchy-suse', ilk: '2026-09-13' },
    { id: 'metor', ad: 'Me-Tor', dil: ['C#'], ekip: true,
      kisa: 'Terminalde çalışan metin düzenleyici.',
      uzun: '.NET 10 ile, iki kişilik ders projesi. Dosya gezgini, metin seçimi, arama ve değiştirme, yığıt üzerine kurulu çok adımlı geri alma var.',
      url: 'https://github.com/Leylakhalilova/Me-Tor', ilk: '2026-03-25' },
    { id: 'garage', ad: 'The Last Garage', dil: ['Java'], ekip: true,
      kisa: 'Kule savunma oyunu; bilgisayarda ve Android’de.',
      uzun: 'LibGDX ile yazılmış ekip projesi. Çivi, anahtar ve yağ kuleleriyle garajı; gözcü uçaklarına, çapulculara ve zırhlı kamyonlara karşı savunuyorsun.',
      url: 'https://github.com/HopeLAB-dev/TheLastGarage', ilk: '2025-11-27' },
    { id: 'cryptfile', ad: 'C-ryptFile', dil: ['C'],
      kisa: 'Dosyayı aynı anda hem sıkıştırır hem şifreler.',
      uzun: 'Huffman ağacı kurup dosyayı bit düzeyinde yeniden yazıyor.',
      url: 'https://github.com/emirberasoguk/C-ryptFile' }
  ],

  // bas/bit: YYYY-AA (dahil). bit yoksa sürüyor.
  yol: [
    { id: 'kou', yer: 'Kocaeli Üniversitesi', is: 'Bilgisayar Mühendisliği, lisans', bas: '2024-08', bit: '2028-06', beklenen: true, not: 'Mezuniyet Haziran 2028’de bekleniyor.' },
    { id: 'outlier', yer: 'Outlier ve DataForce', is: 'Yapay zekâ eğitim ve içerik uzmanı', bas: '2024-12', bit: '2025-12', not: 'Dil modellerinin yazdığı Python, C ve C++ kodunu doğruluk ve performans açısından değerlendirdim; Türkçe eğitim verisi hazırladım.' },
    { id: 'aparial', yer: 'Aparial Yazılım ve Social Office', is: 'Web geliştirme ve bilişim stajyeri', bas: '2025-07', bit: '2025-10', not: 'HTML ve CSS ile web geliştirdim, veri işleri için Python betikleri yazdım.' },
    { id: 'koubk', yer: 'KOÜ Bilgisayar Kulübü', is: 'Başkan yardımcısı', bas: '2025-07', not: 'Teknoloji zirvesi, yazılım atölyeleri ve sponsorluk görüşmeleri; ilk yıl kurumsal iletişim.' },
    { id: 'nesil', yer: 'Nesil Teknoloji', is: 'Siber güvenlik stajyeri', bas: '2026-07', bit: '2026-08', not: 'Pasif keşif ve servis tespiti yaptım, bulguları Burp Suite ile elle doğrulayıp yanlış pozitifleri ayıkladım; bir uzaktan izleme uygulamasında IDOR ve yetki yükseltme testleri yürüttüm.' },
    { id: 'sibertim', yer: 'SiberTim', is: 'Siber güvenlik stajyeri', bas: '2026-07', bit: '2026-08', not: 'Uygulamalı sızma testi ve ağ keşfi çalışmalarına katıldım, teknik makaleler yazdım.' }
  ],

  yetenek: {
    'Programlama': ['C', 'Python', 'Java', 'C#', 'Bash', 'SQL', 'HTML', 'CSS'],
    'Güvenlik': ['Sızma testi', 'Nmap', 'Burp Suite', 'OWASP ZAP', 'WPScan', 'Hashcat', 'Aircrack-ng', 'Kali Linux'],
    'Sistem': ['openSUSE', 'Debian', 'Fedora', 'Git', '.NET', 'JavaFX'],
    'Dil': ['İngilizce B1', 'Almanca temel']
  }
};
EBS.p = Object.fromEntries(EBS.projeler.map(p => [p.id, p]));
