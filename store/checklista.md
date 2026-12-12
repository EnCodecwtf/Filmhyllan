# Checklista inför Google Play

Bocka av uppifrån och ned. **Fetstilt = måste göras för hand av ägaren.**
Filer i den här mappen: `listing-sv.md`, `listing-en.md`, `integritetspolicy.md`, `datasakerhet.md`,
`play-ikon-512.png`, `feature-graphic-1024x500.png` (+ `feature-graphic.svg`), `ikon-forhandsvisning.png`.
Ikonerna görs om med `node resources/render.mjs --android` (se kommentaren överst i filen).

---

## A. Saker i koden som måste ändras före första uppladdningen

Inget av detta är ändrat ännu (bara ikon- och startbildsresurserna är uppdaterade).

### 1. `android/app/build.gradle`

- [ ] **Släppsignering saknas.** `buildTypes.release` har ingen `signingConfig`. Testnyckeln
  `android/app/test.keystore` (lösenord `android`, ligger öppet i repot) får **aldrig** användas för Google Play.
  Skapa en egen **uppladdningsnyckel** (upload key) en gång:
  ```sh
  keytool -genkeypair -v -keystore ~/nycklar/filmhyllan-upload.jks -alias upload \
          -keyalg RSA -keysize 2048 -validity 10000
  ```
  - Spara `.jks`-filen och lösenorden **utanför repot** och i en lösenordshanterare + en säkerhetskopia.
    (`.gitignore` ignorerar redan `*.jks`/`*.keystore`, utom `test.keystore`.)
  - Lägg till en släppsignering som läser från en ej incheckad fil eller miljövariabler, t.ex.:
    ```groovy
    def ks = new Properties()
    def ksFile = rootProject.file('keystore.properties')   // INTE incheckad – lägg i .gitignore
    if (ksFile.exists()) ks.load(new FileInputStream(ksFile))
    signingConfigs {
        test { /* oförändrad */ }
        release {
            storeFile ks['storeFile'] ? file(ks['storeFile']) : null
            storePassword ks['storePassword']; keyAlias ks['keyAlias']; keyPassword ks['keyPassword']
        }
    }
    buildTypes { release { signingConfig signingConfigs.release; minifyEnabled false /* … */ } }
    ```
  - I GitHub Actions: lägg nyckeln base64-kodad som en *secret* och avkoda den i workflowet – aldrig i repot.
  - Slå på **Play App Signing** (standard för nya appar): Google håller den riktiga signeringsnyckeln,
    du laddar upp med uppladdningsnyckeln. Tappar du uppladdningsnyckeln kan Google byta den.
- [ ] **Versionsnumret (versionCode).** Nu: `GITHUB_RUN_NUMBER` eller **1** när man bygger lokalt, och
  versionName `1.0.<körnummer>` medan `package.json` säger `0.1.0`. Google Play kräver att versionCode
  **ökar för varje uppladdning** och aldrig återanvänds. Förslag: en tydlig regel, t.ex.
  ```groovy
  // 1.2.3 -> 10203. Läses från package.json så att det bara finns ett ställe att ändra.
  def pkg = new groovy.json.JsonSlurper().parse(file('../../package.json'))
  def (ma, mi, pa) = pkg.version.tokenize('.').collect { it.toInteger() }
  versionCode ma * 10000 + mi * 100 + pa
  versionName pkg.version
  ```
  och höj `version` i `package.json` inför varje släpp (första Play-versionen t.ex. `1.0.0` → 10000).
  Alternativt `GITHUB_RUN_NUMBER + 1000` men då **utan** reservvärdet 1 (bygget ska hellre misslyckas).
  Testversionerna (debug) kan fortsätta med körnumret.
- [ ] `ndk { abiFilters 'arm64-v8a' }`: i en AAB delar Google Play ändå upp per arkitektur, så filtret behövs
  inte för storleken. Med filtret kan appen inte installeras på 32-bitars telefoner (t.ex. billiga Android Go)
  eller x86-Chromebooks. Behåll medvetet eller ta bort för släppbygget.
- [ ] `minifyEnabled false` är okej (enklast och säkrast med Capacitor-tillägg). Play varnar för att
  deobfuskeringsfil saknas – det kan ignoreras.

### 2. `android/app/src/main/AndroidManifest.xml`

- [ ] `android:allowBackup="true"`: Androids säkerhetskopia kan ta med Firebase-inloggningen till en ny
  telefon och ge konstiga lägen. Överväg `android:allowBackup="false"` (samlingen finns ändå i molnet)
  – och skriv i så fall om meningen om säkerhetskopiering i integritetspolicyn (avsnitt 8).
- [ ] Behörigheterna är bara `INTERNET` och `com.android.vending.BILLING` – bra. Kameran används via
  systemets kamera-app och fotoväljaren, så ingen `CAMERA`- eller `READ_MEDIA_IMAGES`-behörighet behövs.
  Kontrollera efter bygget i Play Console (App bundle explorer) att inga fler behörigheter har smugit sig in.
- [ ] Ikon och startbild: klara (`@mipmap/ic_launcher`, `@mipmap/ic_launcher_round`, adaptiv ikon med
  enfärgad variant för Android 13+, och `windowSplashScreenBackground` #0D0E12 i `values/styles.xml`).

### 3. Webbkoden (`src/`) – till den som redigerar den

- [ ] **Köp som inte bekräftas återbetalas.** `checkPro()` i `src/billing.js` använder bara `getPurchases()`,
  som **inte** bekräftar (acknowledge) köp. Köp som görs utanför köpknappen – **kampanjkoder** och
  *väntande* köp (t.ex. kontant betalning) som blir klara senare – blir då obekräftade och **Google
  återbetalar dem automatiskt efter 3 dagar**, och fullversionen försvinner. Enkel lösning: anropa
  `NativePurchases.restorePurchases()` (den bekräftar obekräftade köp) i `checkPro()` när ett köp med
  `isAcknowledged === false` hittas, eller vid varje start.
- [ ] **Kontoradering i appen.** Google Play kräver att appar som skapar konton låter användaren begära
  radering **både i appen och via en webbadress**. Lägg en knapp "Radera konto" under Mer (som raderar
  filmerna och Firebase-kontot, eller öppnar ett mejl till [KONTAKT-E-POST] med användar-id:t ifyllt).
  Webbadressen = avsnitt 10 i den publicerade integritetspolicyn.
- [ ] Länk till integritetspolicyn under Mer (rekommenderas).
- [ ] Vid radering: ta även bort eller töm fältet `by` (användar-id) på användarens poster i `catalog/`.
- [ ] Släppbygget får **inte** byggas med `VITE_ALLOW_CODES=1` (upplåsningskoder utanför Google Play strider
  mot Play-reglerna). Workflowet `.github/workflows/android.yml` sätter den för testversionerna – gör ett
  separat jobb/workflow för Play-bygget utan den. Tänk också på att testversionerna publiceras som öppna
  GitHub-releaser med koder påslagna.
- [ ] `capacitor.config.json` / `applicationId` = `se.filmhyllan.app`. **Går aldrig att ändra efter första
  uppladdningen.** Bestäm dig nu (det behöver inte vara en domän man äger, men det ska vara unikt och ert).

## B. Bygga AAB

```sh
npm ci
npm run build            # utan VITE_ALLOW_CODES, med riktiga Firebase-värden i .env.production
npx cap sync android
cd android && ./gradlew bundleRelease
# Resultat: android/app/build/outputs/bundle/release/app-release.aab
```
- [ ] Kontrollera signaturen: `jarsigner -verify -verbose -certs app/build/outputs/bundle/release/app-release.aab`
  ska visa **upload**-nyckeln, inte `filmhyllan-test`.
- [ ] Installera och prova AAB:n via **intern testning** i Play Console (inte bara debug-APK:n).
- [ ] Storlek: text-igenkänningen följer med modeller för kinesiska, japanska, koreanska och devanagari
  (ingår i `@capacitor-mlkit/text-recognition`) vilket gör appen större. Kolla storleken i App bundle explorer.

## C. Google Play Console

### Konto och betalningar
- [ ] **Utvecklarkonto** (25 USD en gång). Identitetsverifiering. Välj *personligt* eller *organisation*.
- [ ] **Personliga konton skapade efter 13 nov 2023** måste köra en **sluten testning med minst 12 testare
  i minst 14 dagar i följd** innan produktion kan sökas. Planera in det.
- [ ] **Betalningsprofil (merchant account)** kopplad till kontot – krävs för att sälja köp i appen.
  Google redovisar moms i Sverige/EU själv; priset anges inklusive moms. Google tar 15 % (första 1 M USD/år).

### Skapa appen
- [ ] Skapa app: namn "Filmhyllan – DVD & Blu-ray", standardspråk **svenska (sv-SE)**, typ *App*, *Gratis*.
- [ ] Ladda upp en första AAB till **Intern testning** (krävs innan köp i appen kan skapas).

### Köp i appen: `fullversion`
- [ ] Tjäna pengar med Play → Produkter → **Engångsprodukter** (One-time products) → Skapa.
  - Produkt-id: **`fullversion`** (exakt så – samma som `PRODUCT_ID` i `src/billing.js`. Id:t kan aldrig
    ändras eller återanvändas).
  - Namn: "Filmhyllan Fullversion". Beskrivning: "Obegränsat antal filmer. Engångsköp, ingen prenumeration."
  - Köpalternativ: *Köp* (inte hyra), **ej konsumerbar** (appen konsumerar den aldrig).
  - Pris: t.ex. **149 kr** eller **199 kr** (inkl. moms). Låt Play räkna om till andra länder eller sätt själv.
  - **Aktivera** produkten. Det kan ta en stund innan den syns i appen.
- [ ] **Licenstestare:** Inställningar (Settings) → **Licenstestning** → lägg till Gmail-adresserna (din egen
  också). De kan "köpa" med testkort utan att debiteras. De måste vara med i testspåret och installera
  appen **från Google Play** (via opt-in-länken), inte från GitHub.
- [ ] Testa: köp, avbryt, *väntande betalning* (testkortet "Slowly declines/approves"), **Återställ köp**,
  avinstallera/installera om, ny telefon med samma Google-konto, återbetalning från Play Console
  (Order management) → fullversionen ska försvinna vid nästa start.
- [ ] **Kampanjkoder** (gratis fullversion till vänner, recensenter): Tjäna pengar med Play → **Kampanjer
  (Promotions)** → skapa kampanj för `fullversion` (max 500 koder per kvartal). Koden löses in i Play Butiken.
  **Kräver fixen i A.3** (bekräftelse av köp som görs utanför appen), annars återbetalas de efter 3 dagar.

### Appinnehåll (Policy → App content)
- [ ] **Integritetspolicy:** publicera `integritetspolicy.md` på en **publik webbadress** och klistra in den.
  Gratisalternativ: GitHub Pages (t.ex. `docs/integritetspolicy.md` i ett publikt repo), Firebase Hosting
  (samma projekt, gratisplanen räcker) eller Google Sites. Fyll i [UTVECKLARENS NAMN], [KONTAKT-E-POST], [DATUM].
- [ ] **Appåtkomst:** "All funktionalitet är tillgänglig utan särskild åtkomst" (anonymt konto skapas automatiskt).
- [ ] **Annonser:** Nej, appen innehåller inga annonser.
- [ ] **Innehållsklassificering (IARC):** kategori *Verktyg/Produktivitet/Referens* (ej spel). Svara Nej på
  våld, sex, svordomar, droger, spel om pengar. *Användare kan interagera/kommunicera:* **Nej** (ingen chatt;
  den gemensamma katalogen visar bara filmtitlar). *Delar användarens plats:* Nej. *Digitala köp:* **Ja**.
  Väntat resultat: PEGI 3 / 3+.
- [ ] **Målgrupp:** 13+ eller 18+ (inte barn – annars gäller Families-policyn och barnregler).
- [ ] **Datasäkerhet:** se `datasakerhet.md`. Ange webbadressen för kontoradering.
- [ ] Nyhetsapp: Nej. Myndighetsapp: Nej. Finansiella funktioner: Nej. Hälsa: Nej.

### Butikssida
- [ ] Texter från `listing-sv.md` (och översättning från `listing-en.md`).
- [ ] Ikon `play-ikon-512.png`, grafik `feature-graphic-1024x500.png`.
- [ ] **Skärmdumpar** (minst 2, helst 4–8, 9:16, minst 1080 px bred) från en riktig telefon:
  Hyllan, skanningsresultat "Du har den redan", en film med handling, Samlingar med "Saknas", Önskelistan.
  Undvik riktiga filmomslag och filmbolagslogotyper i bilderna (upphovsrätt/varumärken kan ge avslag) –
  använd appens egna textfodral eller filmer med fria affischer. Inga påhittade betyg eller "nr 1"-påståenden.
- [ ] Varumärken i texten (Disney, Pixar, Marvel, James Bond) används bara beskrivande och med
  friskrivning. Om granskningen ändå klagar: ta bort namnen ur butikstexten (de finns kvar i appen).
- [ ] Kontaktuppgifter: e-post (krävs), ev. webbplats.

### Mål-API och tekniska krav
- [ ] **targetSdkVersion = 36** (`android/variables.gradle`) – uppfyller Googles krav för nya appar och
  uppdateringar (Google höjer kravet varje år i augusti – 2026 gäller API 36; kontrollera aktuellt krav under
  Policy → Appinnehåll eller på sidan "Target API level requirements"). minSdk 24 = Android 7.0.
- [ ] **16 KB-sidstorlek:** appar med target 35+ måste ha inbyggda bibliotek som stöder 16 KB-sidor. Kolla
  App bundle explorer / förlanseringsrapporten efter varningar (gäller ML Kit-biblioteken).
- [ ] Kör **förlanseringsrapporten** (pre-launch report) i testspåret och åtgärda krascher.

## D. Firebase före lansering
- [ ] Firestore-reglerna (`firestore.rules`) publicerade i produktionsprojektet; databasen i **europe-north2**.
- [ ] Authentication: Anonymous + Email/Password på. Slå på *Email enumeration protection*.
- [ ] Gratisplanen Spark: 50 000 läsningar / 20 000 skrivningar per dag. Håll koll under Usage efter lanseringen.
- [ ] Rutin för raderingsförfrågningar: Authentication → Users (ta bort kontot) + Firestore `users/{uid}`
  (ta bort undersamlingen `films`) + töm `by` i `catalog/` – inom 30 dagar, svara på mejlet.

## E. Efter lansering
- [ ] Varje ny version: höj `version` i `package.json` → bygg AAB → ladda upp → skriv "Nyheter i den här versionen".
- [ ] Svara på recensioner, bevaka krascher (Android vitals) och återbetalningar.
