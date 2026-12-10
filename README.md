# Filmhyllan

Android-app för att hålla koll på sin DVD- och Blu-ray-samling. Skanna streckkoden, se direkt om du har filmen,
få titel, år, omslag och IMDb-länk automatiskt, markera vilka filmer som är rippade till datorn och var på hyllan de står.

## Flikar

- **Hyllan** – alla filmer som fodral eller lista, sök, filter (att rippa, rippade, format, plats) och sortering. Mätaren "Rippat X av Y" visar vad som är kvar.
- **Samlingar** – sorteras automatiskt: Disney Klassiker, Pixar, Marvel med flera, filmserier (t.ex. James Bond),
  regissörer, genrer, årtionden smarta samlingar (t.ex. 4K) och platser. Serier visar "Du har 2 av 25"
  och vilka filmer som saknas.
- **Skanna** – den röda knappen. Har du filmen, står den på önskelistan, eller är den ny?
- **Önskelista** – filmer du vill ha. "Köpt" flyttar dem till hyllan.
- **Mer** – statistik, konto, säkerhetskopia och import.

## Delar

| Del | Var | Vad |
|---|---|---|
| Appen | `index.html`, `src/` | Webbkod som Capacitor gör om till en Android-app |
| Android | `android/` | Android-projektet (genereras av Capacitor) |
| Säkerhetsregler | `firestore.rules` | Vem som får läsa och skriva vad i databasen |
| APK-bygge | `.github/workflows/android.yml` | GitHub bygger en APK vid varje ändring |

## Server: Firebase gratisplan (Spark)

- Inget kontokort behövs, så det kan aldrig bli en räkning. Pausas inte vid inaktivitet.
- Samlingen sparas i telefonen och synkas i bakgrunden. Appen fungerar utan internet.
- Alla får ett anonymt konto direkt. Den som vill kunna byta telefon kopplar en e-post.
- Data: `users/{uid}/films/{id}` (bara ägaren), `catalog/{ean}` (gemensam, man kan skapa men inte ändra), `pro/{uid}` (fullversion, sätts bara från konsolen/servern).

## Filminfo (automatiskt, helt gratis)

När en film läggs till – med titel, vald titel i listan eller bara en inklistrad IMDb-länk – hämtas automatiskt:
svensk titel, originaltitel, år, längd, regi, skådespelare, manus, musik, språk, land, genre, serie och studio
från **Wikidata** (CC0), och **handlingen** från svenska Wikipedia (engelska om svensk saknas, CC BY-SA 4.0 med källhänvisning).
Hittas inget visas en uppmaning att klistra in IMDb-länken. Vid nätfel finns en "Försök igen"-knapp.

## Så funkar uppslagningen (helt gratis)

1. Appen kollar först din egen samling: har du filmen syns det direkt.
2. Annars kollar den den gemensamma katalogen. Varje gång någon sparar en film med streckkod lär sig
   katalogen kopplingen, så den blir bättre ju fler som använder appen.
3. Finns streckkoden inte där skriver användaren titeln. Medan man skriver visas förslag från **Wikidata**
   (fri data, CC0, får användas kommersiellt) med svensk titel, år och IMDb-id.

## Gratis och fullversion

Gratis upp till 50 filmer (kontrolleras i appen). Fullversionen läses från `pro/{uid}`. Köp via Google Play Billing är **inte byggt än**.

## Kom igång (en gång)

1. **Firebase:** skapa ett projekt på console.firebase.google.com (gratisplanen Spark, inget kort).
   - Build → Authentication → Get started. Slå på **Anonymous** och **Email/Password**.
   - Build → Firestore Database → Create database. Klistra in innehållet i `firestore.rules` under fliken Rules och tryck Publish.
   - Project settings → General → Your apps → lägg till en **Web app** och kopiera värdena.
2. Lägg in värdena i `.env.production` (de är publika, det är `firestore.rules` som skyddar datan).
3. Varje push till `main` bygger en APK. Ladda ner den under Actions → senaste körningen → *filmhyllan-apk*.

## Testa på datorn

Kopiera `.env.example` till `.env`. Med `VITE_EMULATOR=1` i `.env` kopplar appen mot Firebases lokala
testserver (`npx firebase-tools emulators:start --only auth,firestore --project demo-filmhyllan`).

## Innan appen säljs

- Google Play kräver ett utvecklarkonto (25 USD, en gång). Google tar 15 % av försäljningen.
- Firebase Spark: 1 GB lagring, 50 000 läsningar och 20 000 skrivningar per dag. Nås gränsen stannar molndelen till nästa dag, det kostar inget.
- Katalogen kan få felaktiga poster (första kopplingen vinner). En rapportknapp eller granskning behövs när appen växer.
- Byt `appId` i `capacitor.config.json` till en domän ni äger innan första uppladdningen till Google Play – den går inte att ändra sedan.
- Släppbygge (signerad AAB) och Google Play Billing är nästa steg.

## Se hur många användare du har

- **Firebase-konsolen → Authentication → Users**: alla konton (anonyma och med e-post) med datum för senaste inloggning.
- **Firebase-konsolen → Firestore → Usage**: hur mycket databasen används per dag.
- **Google Play Console → Statistik**: installationer, aktiva enheter och köp, när appen ligger där.
