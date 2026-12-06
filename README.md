# Arı Kolonisi: ABC ile kümeleme

**Canlı:** https://ahmedberatai.github.io/abc-algorithm/

Arılar polen taşıyacakları en iyi kovan yerlerini nasıl bulur? Bu uygulama, Artificial Bee Colony (ABC) algoritmasını bir çayırda çalışan arılarla gösterir. Çiçekler veri noktaları, kovanlar küme merkezleri. Arılar ne kadar az uçarsa o kadar çok bal yapar; yani puan, kümelemenin amaç fonksiyonudur (SSE).

![k-means ile ABC yarışı; sağda Bilim masası](img/oyun.jpg)

## Nasıl kullanılır

1. **Başla** ile bir çayır seç.
2. Kovanları sürükleyip çiçek gruplarının ortasına yerleştir. Sağdaki bal göstergesi her harekette güncellenir.
3. **Arıları çağır.** Koloni (ABC) hedefe ulaşana kadar çalışır; sonra senin yerleşiminle karşılaştırılır. Üç petekten kaçını doldurduğun kaydedilir.
4. **k-means ile yarış.** Robot k-means, arılar ABC kullanır. Kurallar aşağıda.
5. **Kendi verin.** Çayıra dokunarak çiçek ekle, kovan sayısını seç ve aynı akışı kendi verinle dene.

Okuma bilmeyen çocuklar için üst çubuktaki konuşma balonu, tarayıcıda Türkçe ses varsa yönergeleri sesli okur.

## Yarış kuralı: hedefe ilk ulaşan kazanır

İki taraf ortak bir **FE saatiyle** ilerler: ekrandaki her an, ikisi de aynı sayıda fitness evaluation harcamıştır. Hedef, bilinen en iyi SSE'nin %1 yakınıdır (ekranda 100 bal). Hedefe **daha az FE ile** ulaşan kazanır. FE sınırı (varsayılan 6.000) yalnızca süre sınırıdır; iki taraf da ulaşamazsa düşük SSE ile bitiren önde sayılır.

Eski sürümde iki taraf da 6.000 FE sonunda 100 bala ulaştığı için hep berabere kalıyordu; hangisinin daha hızlı ulaştığı hesaba katılmıyordu. Şimdi sonuç doğrudan bu hıza bağlı. 40 tohumla ölçülen, hedefe ulaşmak için gereken FE (medyan):

| Çayır | ABC | k-means, tuzak başlangıcı + yeniden başlatma | k-means, rastgele tek başlangıç |
| --- | --- | --- | --- |
| Üç Tarla | 788 | 9 | 2 (40 denemenin 31'inde ulaşıyor) |
| Dört Köşe | 1.173 | 6 | 3 (40 denemenin 25'inde ulaşıyor) |
| Büyük ve Küçükler | 773 | 4 | 2 (40 denemenin 22'sinde ulaşıyor) |

Bu yüzden:

- **Tuzak başlangıcı, yeniden başlatma kapalı:** k-means bir local minimum'da takılır ve hedefe hiç ulaşamaz; arılar kazanır.
- **Rastgele başlangıç:** k-means çoğu zaman birkaç FE'de bitirip kazanır, bazen takılır ve kaybeder. k-means hızlıdır ama sonucu başlangıca bağlıdır.
- **Yeniden başlatma açık (multi-start, k-means++):** k-means takılınca baştan başlar ve bu kolay verilerde ABC'den çok daha az FE ile hedefe ulaşır.

Yani ilk yarışta arıların kazanması ABC'nin daha iyi bir algoritma olmasından değil, k-means'in kötü başlangıcından gelir. Mernik vd. (2015)'in uyardığı gibi algoritmalar FE sayılarak karşılaştırılmalıdır.

## Oyunda ne neyi temsil ediyor

| Oyunda | Kümelemede ve ABC'de |
| --- | --- |
| Çiçek | Veri noktası |
| Kovan (altıgen) | Küme merkezi |
| Toplam karesel uçuş yolu | SSE, amaç fonksiyonu (Karaboga ve Ozturk 2011, Eq. 1) |
| Bal | 100 × √(bilinen en iyi SSE / SSE) |
| Çayırdaki küçük altıgenler | Food source: K merkezlik bir aday çözüm |
| Employed bee | Kendi kaynağında tek bir koordinatı değiştirir (Eq. 6), greedy selection |
| Onlooker bee (mavi halkalı) | Kaynakları fitness'a göre roulette wheel ile seçer (Eq. 4 ve 5) |
| Scout bee (kırmızı izli) | limit kez iyileşmeyen kaynağı bırakır, rastgele yenisini kurar (Eq. 7); cycle başına en fazla 1 |
| Dans pisti | Onlooker bee'lerin dansları izlediği kovan |
| Robot (çelik kovanlar) | k-means (Lloyd algoritması) |

## Sunumda kullanmak: Bilim masası

Sağ üstteki **Bilim** düğmesi ABC'nin içini açar:

- Faz göstergesi (initialization, employed, onlooker, scout), cycle ve FE sayacı
- Food source petekleri: dolgu fitness'ı, dış halka trial / limit oranını gösterir; peteğe dokununca o plan çayırda öne çıkar
- Onlooker olasılıkları için roulette wheel
- Yakınsama grafiği: en iyi SSE – FE, hedef çizgisi ve iki tarafın hedefe ulaştığı noktalar
- Her fitness evaluation'ın Türkçe açıklaması (hangi arı, hangi kaynak, hangi koordinat, φ, SSE değişimi, kabul ya da ret)
- Hız: Adım, Yavaş, Orta, Hızlı, Oto. **Bir adım** ile FE'ler tek tek ilerler
- Parametreler: SN, limit, en fazla FE ve k-means için yeniden başlatma

Doğrudan bağlantılar:

- Tuzak yarışı, Bilim masası açık: https://ahmedberatai.github.io/abc-algorithm/?yaris=2&bilim
- Aynı yarış, yeniden başlatma açık: https://ahmedberatai.github.io/abc-algorithm/?yaris=2&adil&bilim
- Üç Tarla: https://ahmedberatai.github.io/abc-algorithm/?seviye=2
- Kendi verin: https://ahmedberatai.github.io/abc-algorithm/?serbest

Klavye: Boşluk ya da Enter başlatır, S ya da → bir adım ilerletir, B Bilim masasını açıp kapatır, Esc pencereyi kapatır.

## Sunumdaki sayılarla aynı

- **Üç Tarla** seviyesi sunumdaki veriyi kullanır: numpy `default_rng(42)`, merkezler (0, 0), (10, 0), (10, 6), σ = 0,8, 3 × 100 nokta.
- k-means'in kötü başlangıcı (−3, 0), (3, 0), (6, 3): 6 adımda durur, SSE 2122,5 (son kontrol geçişiyle 7 FE).
- ABC (SN = 10, limit = 60): SSE 362,6, yani bilinen en iyi değer.

## FE sayımı

`ABC.step()` her çağrıda tam olarak bir fitness evaluation yapar. Initialization SN FE harcar; her cycle'da SN employed, SN onlooker ve en fazla 1 scout FE'si vardır, yani toplam FE ≤ SN + (2·SN + 1)·MCN (Mernik vd. 2015, Algoritma 1). k-means'te her atama geçişi ve her k-means++ başlangıcı 1 FE sayılır.

## Dosyalar

| Dosya | İçerik |
| --- | --- |
| `index.html`, `css/style.css` | Arayüz (Newsreader, Libre Franklin, JetBrains Mono) |
| `js/engine.js` | SSE, ABC, k-means, k-means++, multi-start (tarayıcıda ve Node'da çalışır) |
| `js/levels.js`, `js/data.js` | Çayırlar; sunumdaki veri ve Iris (petal length, petal width) |
| `js/render.js` | Canvas çizimi: çiçekler, kovanlar, arılar, polen, bölgeler |
| `js/app.js` | Akış, ortak FE saati, yarış kuralı, Bilim masası |
| `js/audio.js` | WebAudio ile sentezlenen sesler ve isteğe bağlı sesli anlatım |
| `tests/engine.test.js` | Motor testleri |

Derleme adımı ve bağımlılık yok. Yerelde denemek için:

```
python -m http.server 8000
```

ve http://localhost:8000 adresini aç. Testler için:

```
node tests/engine.test.js
```

JS ya da CSS dosyalarını değiştirirsen `index.html` içindeki `?v=2` değerini artır; yoksa tarayıcılar eski dosyayı kullanabilir.

## Kaynaklar

- D. Karaboga, C. Ozturk (2011). A novel clustering approach: Artificial Bee Colony (ABC) algorithm. *Applied Soft Computing* 11, 652–657.
- M. Mernik, S.-H. Liu, D. Karaboga, M. Črepinšek (2015). On clarifying misconceptions when comparing variants of the Artificial Bee Colony Algorithm by offering a new implementation. *Information Sciences* 291, 115–127.
- D. Arthur, S. Vassilvitskii (2007). k-means++: the advantages of careful seeding. *SODA 2007*.
- R. A. Fisher (1936). The use of multiple measurements in taxonomic problems. *Annals of Eugenics* 7, 179–188 (Iris verisi).

---

**English summary.** *Arı Kolonisi* ("Bee Colony") is a browser app that teaches the Artificial Bee Colony algorithm through clustering. Flowers are data points, hives are cluster centres, and honey is a score derived from the SSE objective. Players place hives and compare their result with the colony. In the race, ABC and k-means advance on a shared fitness-evaluation clock and the first to reach the target (within 1% of the best known SSE) wins, so the comparison measures speed in FE rather than the final value after a fixed budget. The science panel shows the ABC phases, an FE counter, food sources, the onlooker roulette wheel and a convergence plot with the target line.
