# Filmhyllan

Android-app för att hålla koll på sin DVD- och Blu-ray-samling. Skanna streckkoden, se direkt om du har filmen,
få titel, år, omslag och IMDb-länk automatiskt, och markera vilka filmer som är inlagda digitalt.

## Delar

| Del | Var | Vad |
|---|---|---|
| Appen | `index.html`, `src/` | Webbkod som Capacitor gör om till en Android-app |
| Android | `android/` | Android-projektet (genereras av Capacitor) |
| Databas | `supabase/migrations/` | Tabeller och åtkomstregler |
| APK-bygge | `.github/workflows/android.yml` | GitHub bygger en APK vid varje ändring |

## Så funkar uppslagningen (helt gratis)

1. Appen kollar först din egen samling: har du filmen syns det direkt.
2. Annars kollar den den gemensamma katalogen `ean_catalog` i databasen. Varje gång någon sparar en film med
   streckkod lär sig katalogen kopplingen, så den blir bättre ju fler som använder appen.
3. Finns streckkoden inte där skriver användaren titeln. Medan man skriver visas förslag från **Wikidata**
   (fri data, CC0, får användas kommersiellt) med svensk titel, år och IMDb-id. Anropet görs direkt från telefonen.

Inga betaltjänster och inga API-nycklar behövs.

## Gratis och fullversion

Gratis upp till 50 filmer. Gränsen kontrolleras i databasen (`check_free_limit`). Fullversionen sätts med `profiles.is_pro`,
som bara servern kan ändra. Köp via Google Play Billing är **inte byggt än**.

## Kom igång (en gång)

1. **Supabase (gratisnivån):** skapa ett projekt på supabase.com. Kör SQL-filerna i `supabase/migrations/` i SQL Editor, i ordning.
2. **GitHub:** under Settings → Secrets and variables → Actions → *Variables*, lägg till `SUPABASE_URL` och `SUPABASE_ANON_KEY`
   (Project Settings → API i Supabase). Anon-nyckeln är publik och får ligga i appen.
3. Varje push till `main` bygger en APK. Ladda ner den under Actions → senaste körningen → *filmhyllan-apk*.

## Innan appen säljs

- Google Play kräver ett utvecklarkonto (25 USD, en gång). Google tar 15 % av försäljningen.
- Supabase gratisnivå: 500 MB databas och 50 000 aktiva användare i månaden. Ett gratisprojekt pausas efter en veckas inaktivitet.
- Byt `appId` i `capacitor.config.json` till en domän ni äger innan första uppladdningen till Google Play – den går inte att ändra sedan.
- Släppbygge (signerad AAB) och Google Play Billing är nästa steg.
