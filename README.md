# Filmhyllan

Android-app för att hålla koll på sin DVD- och Blu-ray-samling. Skanna streckkoden, se direkt om du har filmen,
få titel, år, omslag och IMDb-länk automatiskt, och markera vilka filmer som är inlagda digitalt.

## Delar

| Del | Var | Vad |
|---|---|---|
| Appen | `index.html`, `src/` | Webbkod som Capacitor gör om till en Android-app |
| Android | `android/` | Android-projektet (genereras av Capacitor) |
| Databas | `supabase/migrations/` | Tabeller och åtkomstregler |
| Server | `supabase/functions/lookup/` | Slår upp streckkod och titel |
| APK-bygge | `.github/workflows/android.yml` | GitHub bygger en APK vid varje ändring |

## Så funkar uppslagningen

1. Appen kollar först din egen samling: har du filmen syns det direkt.
2. Servern kollar den gemensamma katalogen `ean_catalog`. Varje gång någon sparar en film med streckkod lär sig katalogen kopplingen, så den blir bättre ju fler som använder appen.
3. Finns koden inte där frågar servern ean-search.org (kräver `EAN_SEARCH_TOKEN`).
4. Titeln slås upp hos TMDB för år, omslag, handling och IMDb-id (kräver `TMDB_TOKEN`).

Saknas en nyckel hoppas steget över, och användaren får skriva titeln själv en gång.

## Gratis och fullversion

Gratis upp till 50 filmer. Gränsen kontrolleras i databasen (`check_free_limit`). Fullversionen sätts med `profiles.is_pro`,
som bara servern kan ändra. Köp via Google Play Billing är **inte byggt än**.

## Kom igång (en gång)

1. **Supabase:** skapa ett projekt på supabase.com. Kör SQL-filen i `supabase/migrations/` i SQL Editor.
   Driftsätt funktionen `lookup` (Edge Functions). Lägg in hemligheterna `TMDB_TOKEN` och vid behov `EAN_SEARCH_TOKEN`.
2. **GitHub:** under Settings → Secrets and variables → Actions → *Variables*, lägg till `SUPABASE_URL` och `SUPABASE_ANON_KEY`
   (Project Settings → API i Supabase). Anon-nyckeln är publik och får ligga i appen.
3. Varje push till `main` bygger en APK. Ladda ner den under Actions → senaste körningen → *filmhyllan-apk*.

## Innan appen säljs

- TMDB: deras gratis-API är för icke-kommersiellt bruk. En app som säljs behöver ett kommersiellt avtal med TMDB.
- ean-search.org eller annan streckkodstjänst: välj en plan som tillåter kommersiell användning.
- IMDb: vi länkar bara till IMDb, vi använder inte deras data.
- Byt `appId` i `capacitor.config.json` till en domän ni äger innan första uppladdningen till Google Play – den går inte att ändra sedan.
- Släppbygge (signerad AAB) och Google Play Billing är nästa steg.
