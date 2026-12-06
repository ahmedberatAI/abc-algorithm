# Arı Kolonisi: ABC ile kümeleme oyunu

**Canlı:** https://ahmedberatai.github.io/abc-algorithm/

Arılar en iyi kovan yerlerini nasıl bulur? Bu oyun, Artificial Bee Colony (ABC) algoritmasını bir çayırda polen arayan arılarla gösterir. Çiçekler veri noktaları, kovanlar küme merkezleri. Arılar ne kadar az uçarsa o kadar çok bal yapar; yani oyunun puanı kümelemenin amaç fonksiyonudur (SSE).

![Arılar çayırda çalışırken; sağda Bilim masası](img/oyun.jpg)

## Nasıl oynanır

1. **Oyna** düğmesine bas, bir çayır seç.
2. Kovanları sürükleyip çiçeklerin yanına koy. Bal kavanozu doldukça doğru yoldasın.
3. **Arıları çağır.** Arı kolonisi (ABC) en iyi yeri arar. Sonunda senin balınla arıların balı karşılaştırılır ve yıldız kazanırsın.
4. **Robotla yarış.** Robot k-means kullanır: hızlıdır ama kötü başlarsa takılır (local minimum).
5. **Kendi çayırın.** Çayıra dokunarak çiçek ek, kovan sayısını seç, sonra aynı oyunu kendi verinle oyna.

Okuma bilmeyen çocuklar için: üst çubuktaki konuşma balonu düğmesi, tarayıcıda Türkçe ses varsa yönergeleri sesli okur.

## Oyunda ne neyi temsil ediyor

| Oyunda | Kümelemede ve ABC'de |
| --- | --- |
| Çiçek | Veri noktası |
| Kovan | Küme merkezi |
| Toplam karesel uçuş yolu | SSE, amaç fonksiyonu (Karaboga ve Ozturk 2011, Eq. 1) |
| Bal | 100 × √(bilinen en iyi SSE / SSE) |
| Çayırdaki küçük altıgenler | Food source: K merkezlik bir aday çözüm |
| Employed bee | Kendi kaynağında tek bir koordinatı değiştirir (Eq. 6), greedy selection |
| Onlooker bee (mavi halkalı) | Kaynakları fitness'a göre roulette wheel ile seçer (Eq. 4 ve 5) |
| Scout bee (kırmızı izli) | limit kez iyileşmeyen kaynağı bırakır, rastgele yenisini kurar (Eq. 7); cycle başına en fazla 1 |
| Dans pisti | Onlooker bee'lerin dansları izlediği kovan |
| Robot | k-means (Lloyd algoritması) |

## Sunumda kullanmak: Bilim masası

Sağ üstteki **Bilim** düğmesi ABC'nin içini açar:

- Faz göstergesi (initialization, employed, onlooker, scout), cycle ve FE sayacı
- Food source petekleri: bal seviyesi fitness'ı, dış halka trial / limit oranını gösterir; peteğe dokununca o plan çayırda parlar
- Onlooker olasılıkları için roulette wheel
- Yakınsama grafiği: en iyi SSE – FE (yarışta k-means de çizilir)
- Her fitness evaluation'ın Türkçe açıklaması (hangi arı, hangi kaynak, hangi koordinat, φ, SSE değişimi, kabul ya da ret)
- Hız: Adım, Yavaş, Orta, Hızlı, Oto. **Bir adım** ile FE'ler tek tek ilerler
- Parametreler: SN, limit, FE bütçesi ve yarış için "k-means'e de aynı FE bütçesi (multi-start)"

Doğrudan bağlantılar:

- Tuzak yarışı, Bilim masası açık: https://ahmedberatai.github.io/abc-algorithm/?yaris=2&bilim
- Üç Tarla seviyesi: https://ahmedberatai.github.io/abc-algorithm/?seviye=2
- Kendi çayırın: https://ahmedberatai.github.io/abc-algorithm/?serbest

Klavye: Boşluk ya da Enter başlatır, S ya da → bir adım ilerletir, B Bilim masasını açıp kapatır, Esc pencereyi kapatır.

## Sunumdaki sayılarla aynı

- **Üç Tarla** seviyesi sunumdaki veriyi kullanır: numpy `default_rng(42)`, merkezler (0, 0), (10, 0), (10, 6), σ = 0,8, 3 × 100 nokta.
- k-means'in kötü başlangıcı (−3, 0), (3, 0), (6, 3): 6 adımda durur, SSE 2122,5 (son kontrol geçişiyle 7 FE).
- ABC (SN = 10, limit = 60, 6.000 FE): SSE 362,6, yani bilinen en iyi değer.
- Yarışta **Adil yarış (aynı FE)** seçilirse k-means de aynı FE bütçesiyle multi-start (k-means++) yapar. Mernik vd. (2015)'in vurguladığı gibi algoritmalar eşit FE ile karşılaştırılmalıdır. Bu çayırlarda sonuç şöyle (30 tohum):

| FE bütçesi | Üç Tarla: ABC bal | Üç Tarla: k-means multi-start bal | Sonuç |
| --- | --- | --- | --- |
| 200 | 72,4 | 100 | 30 / 30 k-means |
| 400 | 90,1 | 100 | 30 / 30 k-means |
| 1.000 | 99,7 | 100 | 26 k-means, 4 berabere |
| 3.000 ve 6.000 | 100 | 100 | 30 / 30 berabere |

Yani ilk yarışta arıların kazanması ABC'nin daha iyi olmasından değil, k-means'in kötü başlangıcından geliyor. Eşit bütçede k-means++ multi-start bu kolay çayırlarda en az ABC kadar iyi; küçük bütçede daha iyi. FE bütçesi Bilim masasından 200'e kadar indirilebilir.

## FE sayımı

`ABC.step()` her çağrıda tam olarak bir fitness evaluation yapar. Initialization SN FE harcar; her cycle'da SN employed, SN onlooker ve en fazla 1 scout FE'si vardır, yani toplam FE ≤ SN + (2·SN + 1)·MCN. Bütçe doğrudan FE ile verilir ve bütçe dolduğu anda durulur (Mernik vd. 2015, Algoritma 1). k-means'te her atama geçişi 1 FE sayılır.

## Dosyalar

| Dosya | İçerik |
| --- | --- |
| `index.html`, `css/style.css` | Arayüz |
| `js/engine.js` | SSE, ABC, k-means, k-means++, multi-start (tarayıcıda ve Node'da çalışır) |
| `js/levels.js`, `js/data.js` | Çayırlar; sunumdaki veri ve Iris (petal length, petal width) |
| `js/render.js` | Canvas çizimi: çiçekler, kovanlar, arılar, polen, bölgeler |
| `js/app.js` | Oyun akışı, yarış, Bilim masası |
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

## Kaynaklar

- D. Karaboga, C. Ozturk (2011). A novel clustering approach: Artificial Bee Colony (ABC) algorithm. *Applied Soft Computing* 11, 652–657.
- M. Mernik, S.-H. Liu, D. Karaboga, M. Črepinšek (2015). On clarifying misconceptions when comparing variants of the Artificial Bee Colony Algorithm by offering a new implementation. *Information Sciences* 291, 115–127.
- D. Arthur, S. Vassilvitskii (2007). k-means++: the advantages of careful seeding. *SODA 2007*.
- R. A. Fisher (1936). The use of multiple measurements in taxonomic problems. *Annals of Eugenics* 7, 179–188 (Iris verisi).

---

**English summary.** *Arı Kolonisi* ("Bee Colony") is a browser game that teaches the Artificial Bee Colony algorithm through clustering. Flowers are data points, hives are cluster centres, and honey is a score derived from the SSE objective. Children drag hives and compare their result with the colony; a robot running k-means races the bees and gets stuck in a local minimum from a bad start. The science panel shows the ABC phases, a fitness-evaluation counter, food sources, the onlooker roulette wheel and a convergence plot. Every fitness evaluation is counted as in Mernik et al. (2015).
