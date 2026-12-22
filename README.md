# MediaFlow — Android (React Native + Expo)

MediaFlow-yň telefon wersiýasy: wideo we saz ýükleýji, interfeýsi doly **türkmençe**.
Salgyny goýýarsyňyz → **Seljer** → MP4 ýa-da MP3 we hilini saýlaýarsyňyz → **Häzir ýükle**.

> MediaFlow diňe hemmä açyk mediany saýtlaryň adaty açyk elýeterliligi arkaly ýükleýär.
> DRM-i, tölegli diwarlary, hasaba girmegi, ýapyk mazmuny ýa-da CAPTCHA-ny aýlanyp geçmeýär.
> Diňe özüňize degişli ýa-da rugsat berlen mazmuny ýükläň.

---

## Mümkinçilikler

- **Salgy seljeriji** — YouTube, Instagram, TikTok, göni faýl salgylary we yt-dlp goldaýan beýleki saýtlar.
  Ady, suraty, dowamlylygy we elýeterli formatlar hakyky maglumatlardan alynýar.
- **Ýüklemezden öň hil saýlamak** — MP4: 360p / 480p / 720p HD / 1080p Full HD / 1440p 2K / 2160p 4K
  (diňe çeşmede bar bolanlary görkezilýär, dik wideolar hem dogry kesgitlenýär);
  MP3: 128 / 192 / 256 / 320 kbps (çeşmeden ýokary bolsa duýduryş berilýär). Takmynan ölçeg görkezilýär.
- **Ýükleme dolandyryjy** — nobat, bir wagtda ýükleme çägi, hakyky göterim / tizlik / galan wagt,
  togtatmak, dowam etmek, ýatyrmak, gaýtadan synanyşmak. Programma ýapylsa, ýüklemeler indiki gezek
  «Togtadyldy» ýagdaýynda gaýdyp gelýär.
- **Fonda ýüklemek** — bildiriş setirinde ýagdaý görkezilýär, ekran öçse-de ýükleme dowam edýär.
- **«Paýlaş → MediaFlow»** — YouTube, TikTok, Instagram ýa-da brauzerden salgyny göni programma iberiň,
  ol özi seljerýär.
- **Kitaphana** — ýüklenen MP3/MP4 faýllar: gözleg, süzgüç, tor/sanaw görnüşi, açmak, paýlaşmak, pozmak.
- **Taryh** — gözleg we süzgüç bilen, programma täzeden açylanda-da saklanýar.
- **Sazlamalar** — tema (Ulgam / Ýagty / Garaňky), saklanýan ýeri (Music & Movies ýa-da Download),
  esasy format / çözgüt / bitreýt, bir wagtda ýükleme sany, bildirişler, yt-dlp-ni awtomatik täzelemek,
  taryhy we wagtlaýyn faýllary arassalamak.
- **Lawanda dizaýn** — `#4B2E83 #6C44D9 #9671F6 #BCA6FF #DDD0FF #F5F2FF`, ýagty we garaňky tema.

Faýllar şu ýerde saklanýar: MP3 → `Music/MediaFlow`, MP4 → `Movies/MediaFlow`
(ýa-da sazlamalarda saýlansa `Download/MediaFlow`). Şonuň üçin olar galereýada we saz
programmalarynda (meselem, SazPlayer) görünýär.

---

## APK-ny nädip almaly

### 1-nji usul: GitHub Actions (kompýuterde Android Studio gerek däl) — maslahat berilýär

1. <https://github.com> -da hasap açyň we täze **repository** dörediň (meselem, `mediaflow-mobile`).
2. Şu bukjanyň ähli faýllaryny şol repository-ä ýükläň
   (GitHub sahypasynda **Add file → Upload files**, ýa-da `git push`).
3. **Actions** bölümine geçiň. **Android APK** iş akymy özi başlaýar (≈ 10–15 minut).
4. Tamamlanandan soň iş akymyny açyň, aşakda **Artifacts → torba-apk** ýükläň.
5. ZIP-iň içinde birnäçe APK bar:
   - `torba-1.0.0-universal.apk` — **islendik telefonda işleýär** (iň ulusy);
   - `torba-1.0.0-arm64-v8a.apk` — häzirki telefonlaryň köpüsi üçin (has kiçi);
   - `torba-1.0.0-armeabi-v7a.apk` — köne telefonlar üçin.

`v1.0.0` ýaly **tag** goýsaňyz, APK-lar **Releases** bölümine hem awtomatik goşulýar.

### 2-nji usul: öz kompýuteriňizde

Gerekli: Node.js 22+, JDK 17, Android Studio (Android SDK 37, NDK 28.2).

```bash
npm install
cd android
./gradlew assembleRelease        # Windows-da: gradlew.bat assembleRelease
```

APK-lar: `android/app/build/outputs/apk/release/`.

Ösüş (development) tertibi, telefon USB arkaly birikdirilen bolsa:

```bash
npm start            # Expo Metro
npm run android      # Expo arkaly programmany telefona gurnaýar
```

> **Expo Go bilen açylmaýar.** Programmanyň öz native ýükleýjisi (yt-dlp + FFmpeg) bar, ol Expo Go-da ýok.
> Hökman `npm run android` ýa-da APK arkaly gurnaň, soňra `npm start` bilen Metro-ny işlediň.

### Telefona gurnamak

APK faýly telefona geçiriň we açyň. Android «Näbelli çeşmelerden gurnamaga» rugsat soraýar —
şol faýl dolandyryjy ýa-da brauzer üçin rugsat beriň. Ilkinji açylanda programma ýükleýjini
taýýarlaýar (birnäçe sekunt) we yt-dlp-ni täzeleýär.

> MediaFlow ýaly ýükleýjileri Google Play kabul etmeýär, şonuň üçin APK göni gurnalýar.

### Öz gol çekiş açaryňyz (islege bagly)

Açar bolmasa, APK debug açary bilen gol çekilýär — şahsy ulanmak üçin ýeterlik. Öz açaryňyz üçin:

```bash
keytool -genkeypair -v -keystore mediaflow.keystore -alias mediaflow -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 mediaflow.keystore   # netijäni göçüriň
```

GitHub repository → **Settings → Secrets and variables → Actions** bölüminde goşuň:
`MEDIAFLOW_KEYSTORE_BASE64`, `MEDIAFLOW_KEYSTORE_PASSWORD`, `MEDIAFLOW_KEY_ALIAS`, `MEDIAFLOW_KEY_PASSWORD`.

---

## Gurluşy

```
specs/NativeMediaFlowEngine.ts     TurboModule spesifikasiýasy (Codegen)
android/app/src/main/java/com/mediaflow/mobile/
  engine/MediaFlowEngineModule.kt  yt-dlp + FFmpeg (youtubedl-android), MediaStore, açmak/paýlaşmak/pozmak
  engine/DownloadService.kt        fonda ýükleme üçin foreground service + bildiriş
  engine/SharedIntentHolder.kt     «Paýlaş → MediaFlow» salgylary
  MainActivity.kt                  paýlaşylan salgylary kabul edýär
src/
  core/        URL barlagy, çeşme adapterleri, format/hil saýlaýjy, progres derňewi, nobat, ýalňyşlyklar
  engine/      native modul örtügi, seljeriji, ýükleýji, JSON saklaýjy
  store/       Zustand ýagdaýlary
  screens/     Baş sahypa, Ýüklemeler, Taryh, Kitaphana, Sazlamalar, Programma barada
  components/  düwmeler, kartlar, hil saýlaýjy penjire, ýükleme kartyny, tab paneli
  i18n/tk.ts   ähli türkmençe ýazgylar
__tests__/     Jest synaglary
```

**Howpsuzlyk:** yt-dlp hiç haçan shell arkaly däl-de, argument sanawy bilen işledilýär; salgy `--`-dan soň
goýulýar; cookie ýa-da hasap maglumatlary geçirilmeýär; diňe http(s) salgylary kabul edilýär;
ýerli tor salgylary ret edilýär; faýl atlary arassalanýar.

## Barlamak

```bash
npm run typecheck     # TypeScript
npm run lint          # ESLint
npm test              # Jest (31 synag)
```

## Çäklendirmeler

- **Diňe Android 10+** (API 29). iOS goldanmaýar: Apple yt-dlp ýaly programmalary işletmäge rugsat bermeýär.
- **YouTube** soňky wagtlar yt-dlp-den JavaScript iş gurşawyny (Deno) talap edýär; Android kitaphanasynda
  ol ýok, şonuň üçin käbir wideolarda formatlar az bolup ýa-da ýükleme şowsuz bolup biler.
  yt-dlp her gün awtomatik täzelenýär — mesele çykanda **Sazlamalar → Häzir täzele** basyň.
- Togtatmak / dowam etmek yt-dlp-niň `--continue` mümkinçiligine esaslanýar; käbir (bölekleýin) akymlar
  başdan başlap biler. MP3-e öwürmek ädimini togtadyp bolmaýar.
- Android 15+ fondaky «dataSync» hyzmatyny takmynan 6 sagat bilen çäklendirýär.
- Programma täzeden gurnalsa, öňki gurnamada döredilen faýllary programmanyň özünden pozup bolmaýar
  (Android düzgüni) — olary faýl dolandyryjydan pozuň.

## Ygtyýarnama

**GPL-3.0** (`LICENSE`). Sebäbi: programma GPL-3.0 ygtyýarnamaly
[youtubedl-android](https://github.com/JunkFood02/youtubedl-android) kitaphanasyny ulanýar.
APK paýlasaňyz, çeşme kodyny hem elýeterli ediň.

Düzüm bölekleri: yt-dlp (Unlicense), Python 3.11 (PSF), FFmpeg (LGPL/GPL), React Native (MIT),
lucide ikonlary (ISC).
