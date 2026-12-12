# Integritetspolicy för Filmhyllan

*English version below.*

> **Till ägaren (ta bort den här rutan innan publicering):** Google Play kräver att policyn finns på en
> **publik webbadress** (inte en PDF, inte bakom inloggning) och att samma adress anges i Play Console
> (Policy → Appinnehåll → Integritetspolicy) och helst även i appen under Mer. Fyll i alla
> [HAKPARENTESER]. Se `checklista.md` för förslag på var den kan publiceras gratis.

**Gäller från:** [DATUM]
**Personuppgiftsansvarig:** [UTVECKLARENS NAMN], Sverige
**Kontakt:** [KONTAKT-E-POST]

Filmhyllan är en app för att hålla ordning på en egen samling av DVD-, Blu-ray- och 4K-filmer. Den här policyn beskriver vilka uppgifter appen hanterar, var de lagras och hur du får dem raderade. Kort sagt: vi sparar bara det som behövs för att din samling ska finnas kvar och synkas, vi visar inga annonser, använder ingen analys- eller spårningstjänst och säljer aldrig några uppgifter.

## 1. Konto

- **Anonymt konto.** När du öppnar appen första gången skapas automatiskt ett anonymt konto hos Firebase Authentication (en tjänst från Google). Kontot består av ett slumpmässigt användar-id och innehåller inget namn eller e-post.
- **E-post och lösenord (frivilligt).** Om du väljer att koppla en e-postadress för att kunna använda samlingen på flera telefoner sparas e-postadressen och lösenordet (krypterat, som en hash) hos Firebase Authentication. Vi kan inte se ditt lösenord.
- Firebase Authentication registrerar också din **IP-adress** och teknisk information om enheten och appen (t.ex. webbläsar-/användaragent) vid inloggning, för att skydda mot missbruk och för att tjänsten ska fungera.

## 2. Din filmsamling

Din samling sparas i Cloud Firestore (en databas från Google Firebase) i regionen **europe-north2 (Stockholm, Sverige)**, kopplad till ditt användar-id. Bara du (ditt konto) kan läsa och ändra den. För varje film kan följande sparas:

- titel, år, format (DVD/Blu-ray/4K), streckkod (EAN), IMDb-id och Wikidata-id
- om filmen är rippad, vilken hylla/plats du angett, om den står på önskelistan, när den lades till
- en egen anteckning (fritext som du själv skriver – skriv inget känsligt där)
- **ett litet omslagsfoto** (ca 20–60 kB, JPEG) om du fotograferar fodralets framsida
- filmfakta hämtade från Wikidata och Wikipedia (handling, skådespelare, regi, språk m.m.)

Samlingen sparas också i telefonen så att appen fungerar utan internet, och synkas när du är uppkopplad igen.

## 3. Gemensamma uppgifter som delas mellan användare

För att appen ska bli bättre ju fler som använder den finns två gemensamma register i samma databas (europe-north2). De innehåller **inga namn, e-postadresser, foton eller anteckningar**:

- **Streckkodskatalogen:** när du sparar en film med streckkod kan kopplingen *streckkod → filmtitel, år, format, IMDb-id och Wikidata-id* läggas till, så att nästa användare som skannar samma streckkod får rätt film direkt. Tillsammans med posten sparas tidpunkten och det **anonyma användar-id** som skapade posten (för att förhindra att andra ändrar den). Användar-id:t innehåller ingen information om vem du är.
- **Handlingstexter:** texter om filmens handling, hämtade från Wikipedia (och ibland maskinöversatta i telefonen), sparas per film och språk så att andra användare slipper hämta dem igen. Här sparas ingen uppgift om vem som lade till texten.

## 4. Wikidata, Wikipedia och Wikimedia Commons

För att hämta filmfakta, handling och affischbilder skickar appen förfrågningar direkt till **wikidata.org**, **wikipedia.org** och **commons.wikimedia.org** (Wikimedia Foundation). Förfrågningarna innehåller det du söker efter (t.ex. en filmtitel eller ett film-id) men inga kontouppgifter. Wikimedia tar emot din IP-adress och teknisk information som vid ett vanligt webbesök. Se Wikimedias integritetspolicy: https://foundation.wikimedia.org/wiki/Policy:Privacy_policy

Trycker du på "Öppna på IMDb" eller en länk till Wikipedia öppnas sidan i din webbläsare, och då gäller den webbplatsens egna villkor.

## 5. Kamera, textigenkänning, streckkoder och översättning – i telefonen

- **Kameran** används bara när du själv väljer att skanna en streckkod eller fotografera ett omslag. Du kan även välja en bild från galleriet.
- Streckkodsläsning, textigenkänning (för att känna igen filmtiteln på omslaget) och översättning av handlingstexter görs av **Google ML Kit direkt i telefonen**. Bilderna och texterna skickas inte till någon server för igenkänningen. Vid första användningen kan telefonen ladda ner språk- eller igenkänningsmodeller från Google.
- ML Kit skickar enligt Google viss teknisk information till Google för felsökning och statistik över hur funktionerna fungerar: enhetsmodell, Android-version, appens namn och version, prestanda (t.ex. svarstid), felkoder och ett installations-id som inte är avsett att identifiera dig. För översättning ingår även vilka språk som används. Ingen bild eller text från dina omslag ingår.
- Endast det lilla omslagsfotot som du väljer att spara (avsnitt 2) lagras i databasen.

## 6. Köp av fullversionen

Fullversionen köps som ett engångsköp via **Google Play Billing**. Betalningen hanteras helt av Google; vi får aldrig se dina kort- eller betalningsuppgifter. Appen frågar Google Play om ditt Google-konto har köpt fullversionen och sparar svaret i telefonen. Googles integritetspolicy gäller för köpet: https://policies.google.com/privacy

## 7. Det här gör vi inte

- Inga annonser och inga annonsnätverk.
- Ingen analys- eller spårningstjänst (t.ex. Google Analytics eller Firebase Analytics) och ingen platsinformation.
- Vi säljer, hyr ut eller byter aldrig dina uppgifter.
- Vi använder inte dina uppgifter för profilering eller marknadsföring.

## 8. Var uppgifterna behandlas och vem som har tillgång

- Databasen (din samling och de gemensamma registren) ligger i Googles datacenter i **Stockholm (europe-north2)**.
- Firebase Authentication drivs av Google och kontouppgifterna kan behandlas i länder utanför EU/EES, bland annat USA. Google använder EU-kommissionens standardavtalsklausuler och är anslutet till EU–US Data Privacy Framework.
- Google (Firebase) är vårt personuppgiftsbiträde. Ingen annan än utvecklaren har tillgång till databasen. All trafik är krypterad (HTTPS).
- Om säkerhetskopiering är påslagen i din telefon kan Android spara appens lokala data i din egen Google-säkerhetskopia.

## 9. Rättslig grund och hur länge uppgifterna sparas

Vi behandlar uppgifterna för att kunna tillhandahålla appen som du har valt att använda (avtal, artikel 6.1 b GDPR) och för att skydda tjänsten mot missbruk (berättigat intresse, artikel 6.1 f). Uppgifterna sparas så länge du har ett konto. Poster i streckkodskatalogen och handlingstexterna är inte personliga och kan finnas kvar efter att ditt konto har raderats, men kopplingen till ditt användar-id tas bort.

## 10. Radera ditt konto och dina uppgifter

- Du kan när som helst ta bort enskilda filmer i appen.
- För att radera **hela kontot och all din data** (konto, e-postadress, samling och omslagsfoton): skicka ett mejl till **[KONTAKT-E-POST]** från den e-postadress som är kopplad till kontot, med ämnesraden "Radera mitt konto". Har du inte kopplat någon e-post (anonymt konto): koppla först en e-post i appen under Mer och mejla sedan från den adressen, så att vi kan hitta rätt konto. Vi raderar uppgifterna inom 30 dagar och bekräftar när det är gjort.
- Avinstallerar du appen försvinner uppgifterna i telefonen, men kontot och samlingen i molnet finns kvar tills du begär radering.

## 11. Dina rättigheter

Du har rätt att begära tillgång till, rättelse av, radering av och flytt (dataportabilitet) av dina personuppgifter, samt att invända mot behandling. Kontakta [KONTAKT-E-POST]. Du kan också lämna klagomål till Integritetsskyddsmyndigheten (IMY), www.imy.se.

## 12. Barn

Appen riktar sig inte särskilt till barn under 13 år och vi samlar inte medvetet in uppgifter om barn.

## 13. Ändringar

Om policyn ändras publicerar vi den nya versionen på den här sidan med nytt datum. Väsentliga ändringar meddelas i appen.

---

# Privacy Policy for Filmhyllan

**Effective from:** [DATE]
**Data controller:** [DEVELOPER NAME], Sweden
**Contact:** [KONTAKT-E-POST]

Filmhyllan is an app for keeping track of your own collection of DVD, Blu-ray and 4K films. This policy describes what data the app handles, where it is stored and how to have it deleted. In short: we only store what is needed for your collection to be saved and synced, we show no ads, use no analytics or tracking service and never sell any data.

## 1. Account

- **Anonymous account.** When you first open the app, an anonymous account is created automatically with Firebase Authentication (a Google service). It consists of a random user ID and contains no name or email address.
- **Email and password (optional).** If you choose to link an email address so you can use your collection on several phones, the email address and password (stored encrypted as a hash) are kept by Firebase Authentication. We cannot see your password.
- Firebase Authentication also records your **IP address** and technical information about the device and app (e.g. user agent) when you sign in, to protect against abuse and to operate the service.

## 2. Your film collection

Your collection is stored in Cloud Firestore (a Google Firebase database) in the **europe-north2 (Stockholm, Sweden)** region, linked to your user ID. Only you (your account) can read and change it. For each film the following may be stored:

- title, year, format (DVD/Blu-ray/4K), barcode (EAN), IMDb ID and Wikidata ID
- whether the film is ripped, the shelf/location you entered, whether it is on your wishlist, when it was added
- your own note (free text you write yourself – do not write anything sensitive there)
- **a small cover photo** (approx. 20–60 kB, JPEG) if you photograph the front of the case
- film facts fetched from Wikidata and Wikipedia (plot, cast, director, languages etc.)

The collection is also stored on your phone so the app works offline, and is synced when you are back online.

## 3. Shared data between users

To make the app better the more people use it, the same database (europe-north2) contains two shared registers. They contain **no names, email addresses, photos or notes**:

- **Barcode catalogue:** when you save a film with a barcode, the link *barcode → film title, year, format, IMDb ID and Wikidata ID* may be added, so the next user who scans the same barcode gets the right film immediately. The entry also stores the time and the **anonymous user ID** that created it (to prevent others from changing it). The user ID contains no information about who you are.
- **Plot texts:** plot summaries fetched from Wikipedia (sometimes machine-translated on the phone) are stored per film and language so other users do not need to fetch them again. No information about who added the text is stored.

## 4. Wikidata, Wikipedia and Wikimedia Commons

To fetch film facts, plots and poster images, the app sends requests directly to **wikidata.org**, **wikipedia.org** and **commons.wikimedia.org** (Wikimedia Foundation). The requests contain what you search for (e.g. a film title or film ID) but no account information. Wikimedia receives your IP address and technical information as with any normal web visit. See Wikimedia's privacy policy: https://foundation.wikimedia.org/wiki/Policy:Privacy_policy

If you tap "Öppna på IMDb" (Open on IMDb) or a Wikipedia link, the page opens in your browser and that website's own terms apply.

## 5. Camera, text recognition, barcodes and translation – on your phone

- The **camera** is only used when you choose to scan a barcode or photograph a cover. You can also pick an image from your gallery.
- Barcode scanning, text recognition (to recognise the film title on the cover) and translation of plot texts are performed by **Google ML Kit directly on your phone**. Images and texts are not sent to any server for recognition. On first use, the phone may download language or recognition models from Google.
- According to Google, ML Kit sends some technical information to Google for diagnostics and usage statistics: device model, Android version, app name and version, performance (e.g. latency), error codes and a per-installation ID not intended to identify you. For translation, the languages used are also included. No image or text from your covers is included.
- Only the small cover photo you choose to save (section 2) is stored in the database.

## 6. Purchasing the full version

The full version is a one-time purchase via **Google Play Billing**. Payment is handled entirely by Google; we never see your card or payment details. The app asks Google Play whether your Google account has bought the full version and stores the answer on your phone. Google's privacy policy applies to the purchase: https://policies.google.com/privacy

## 7. What we do not do

- No ads and no ad networks.
- No analytics or tracking service (e.g. Google Analytics or Firebase Analytics) and no location data.
- We never sell, rent or trade your data.
- We do not use your data for profiling or marketing.

## 8. Where data is processed and who has access

- The database (your collection and the shared registers) is located in Google's data centre in **Stockholm (europe-north2)**.
- Firebase Authentication is operated by Google and account data may be processed outside the EU/EEA, including in the USA. Google uses the European Commission's Standard Contractual Clauses and participates in the EU–US Data Privacy Framework.
- Google (Firebase) is our data processor. No one other than the developer has access to the database. All traffic is encrypted (HTTPS).
- If backup is enabled on your phone, Android may store the app's local data in your own Google backup.

## 9. Legal basis and retention

We process the data to provide the app you have chosen to use (contract, Article 6(1)(b) GDPR) and to protect the service against abuse (legitimate interest, Article 6(1)(f)). Data is kept for as long as you have an account. Barcode catalogue entries and plot texts are not personal and may remain after your account is deleted, but the link to your user ID is removed.

## 10. Deleting your account and data

- You can delete individual films in the app at any time.
- To delete your **entire account and all your data** (account, email address, collection and cover photos): send an email to **[KONTAKT-E-POST]** from the email address linked to the account, with the subject "Delete my account". If you have not linked an email (anonymous account): first link an email in the app under "Mer" (More) and then email us from that address, so we can find the right account. We delete the data within 30 days and confirm when it is done.
- Uninstalling the app removes the data on your phone, but the account and the collection in the cloud remain until you request deletion.

## 11. Your rights

You have the right to request access to, rectification, erasure and portability of your personal data, and to object to processing. Contact [KONTAKT-E-POST]. You can also lodge a complaint with the Swedish Authority for Privacy Protection (IMY), www.imy.se.

## 12. Children

The app is not specifically directed at children under 13 and we do not knowingly collect data about children.

## 13. Changes

If this policy changes, we will publish the new version on this page with a new date. Significant changes will be announced in the app.
