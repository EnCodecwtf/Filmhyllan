# Google Play – Datasäkerhet (Data safety)

Play Console → Policy → Appinnehåll → Datasäkerhet. Svaren nedan matchar vad appen gör i dag
(Firebase Authentication, Cloud Firestore i europe-north2, Wikidata/Wikipedia, ML Kit i telefonen,
Google Play Billing). **Ändras appen (t.ex. analys, kraschrapporter, annonser) måste formuläret uppdateras.**

Begrepp i Play: *Insamlad* = data lämnar telefonen och skickas till dig (utvecklaren) eller en tjänst du använder.
*Delad* = data överförs till en tredje part. Överföring till ett **personuppgiftsbiträde** (här Google Firebase)
räknas **inte** som delning. Data som bara behandlas i telefonen (ML Kit-igenkänning) räknas inte som insamlad.

## Steg 1 – Översikt

| Fråga | Svar |
|---|---|
| Samlar appen in eller delar någon av de obligatoriska datatyperna? | **Ja** |
| Krypteras all insamlad data under överföring? | **Ja** (HTTPS/TLS till Firebase, Wikimedia och Google) |
| Erbjuder du ett sätt för användare att begära att deras data raderas? | **Ja** – via e-post (se integritetspolicyn). Ange även webbadressen för radering (se nedan). |

**Webbadress för kontoradering** (krävs eftersom appen skapar konton): länka till avsnitt 10 i den publicerade
integritetspolicyn, t.ex. `https://[DIN-ADRESS]/integritetspolicy#10-radera-ditt-konto-och-dina-uppgifter`.

## Steg 2 – Datatyper

Markera **bara** följande. Allt annat (plats, kontakter, hälsa, ekonomi, meddelanden, ljud, kalender,
webbhistorik, sökhistorik på webben m.m.) = **inte insamlat**.

### Personlig information → E-postadress
- Insamlad: **Ja** · Delad: **Nej**
- Behandlas tillfälligt (ephemeral): **Nej**
- Obligatorisk eller valfri: **Valfri** (bara om användaren kopplar e-post)
- Syfte: **Appfunktioner**, **Kontohantering**

### Personlig information → Användar-id (User IDs)
- Insamlad: **Ja** · Delad: **Nej**
- Ephemeral: **Nej** · **Obligatorisk** (anonymt Firebase-konto skapas automatiskt)
- Syfte: **Appfunktioner**, **Kontohantering**, **Bedrägeriförebyggande, säkerhet och efterlevnad**
  (användar-id:t sparas även på poster i den gemensamma streckkodskatalogen för att förhindra ändringar)

### Foton och videor → Foton
- Insamlad: **Ja** · Delad: **Nej**
- Ephemeral: **Nej** · **Valfri** (bara om användaren fotograferar ett omslag och sparar det)
- Syfte: **Appfunktioner** (litet omslagsfoto, ca 20–60 kB, sparas i användarens samling)
- Kommentar: själva igenkänningen (text/streckkod) sker i telefonen och skickas inte.

### Appaktivitet → Annat användargenererat innehåll (Other user-generated content)
- Insamlad: **Ja** · Delad: **Nej**
- Ephemeral: **Nej** · **Obligatorisk** (samlingen är appens kärna)
- Syfte: **Appfunktioner**
- Avser: filmlistan (titel, år, format, streckkod, hylla, rippad, önskelista, egna anteckningar).

### Appaktivitet → Köp i appen (Purchase history)
- **Inte insamlad.** Appen frågar Google Play om köpet och sparar bara "köpt ja/nej" i telefonen.
  Ingenting om köpet skickas till Firebase. (Om ni senare sparar köp i `pro/{uid}` från en server: ändra till Ja.)

### Appinformation och prestanda → Diagnostik / Enhets-id eller andra id
- Google ML Kit skickar enligt Googles dokumentation (developers.google.com/ml-kit/android-data-disclosure)
  enhetsinformation, prestandamått, felkoder och ett installations-id till Google **för diagnostik och
  användningsstatistik** av SDK:t. Firebase Authentication tar emot IP-adress och user agent för säkerhet.
- Rekommendation (försiktigt val): markera **Appinformation och prestanda → Diagnostik**: Insamlad **Ja**,
  Delad **Nej**, Obligatorisk, Syfte **Analys** (Googles egen förbättring av ML Kit) – eller lämna omarkerat
  om du bedömer att det är Googles egen insamling som SDK-leverantör. Googles text lägger ansvaret på utvecklaren.
  Det är inte fel att deklarera mer än nödvändigt; det är fel att deklarera för lite.
- **Enhets-id eller andra id:** samma bedömning (ML Kits installations-id). Vid försiktigt val: Insamlad Ja,
  Delad Nej, Syfte Analys.

### Sökhistorik i appen (App activity → In-app search history)
- Titlar som användaren söker på skickas till Wikidata/Wikipedia **utan konto-id** och sparas inte av appen
  på servern. Räknas normalt **inte** som insamlad av utvecklaren (det är en direkt förfrågan till en offentlig
  tjänst). Om du vill vara extra försiktig: Insamlad Ja, Ephemeral **Ja**, Syfte Appfunktioner.

## Steg 3 – Säkerhetspraxis att bocka i

- [x] Data krypteras under överföring
- [x] Användare kan begära att data raderas
- [ ] Oberoende säkerhetsgranskning (MASA) – **nej**, bocka inte i
- [ ] Följer Families-policyn – **nej**, appen riktar sig inte till barn

## Förhandsvisning (så ser det ut i butiken)

> **Ingen data delas med tredje part.**
> **Data som samlas in:** Personlig information (e-post, användar-id), Foton, Appaktivitet
> (användargenererat innehåll)[, Appinformation och prestanda]
> Data krypteras under överföring · Du kan begära att data raderas
