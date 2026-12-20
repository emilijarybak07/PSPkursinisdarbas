# Architektūros dokumentas

**Projektas:** **Alternative Fashion Finder** – drabužių alternatyvų paieškos sistema, padedanti mados entuziastams atrasti panašios estetikos, pigesnius ir mažiau populiarius drabužių prekės ženklus pagal įkeltą drabužio nuotrauką, prekės ženklo pavadinimą arba rankiniu būdu pasirinktus stiliaus požymius.

*(GitHub repozitorijos nuorodą ir, jei reikia, papildomus ekrano vaizdus įkelkite prieš galutinį pateikimą.)*

---

## 1. Projektavimas galutinėje sistemoje

### Naudotojo veiksmas
**Veiksmas:** Prisijungęs naudotojas per **Search by Photo** (arba **Search by Brand**) atlieka alternatyvų paiešką, pritaikant asmeninį duomenų bazėje saugomą nustatymą `max_popularity_score`.

* **Kas atlieka:** Prisijungęs naudotojas (`user`) arba administratorius (`admin`).
* **Įvestis:** Drabužio nuotrauka (JPEG/PNG/WebP), pasirinktas biudžeto rėžis (`budget`, `accessible`, `mid-range`, `contemporary`, `all`), pasirinktinis pradinio prekės ženklo pašalinimas ir `Authorization: Bearer <token>` antraštė.
* **Rezultatas:** Struktūrizuota Gemini nuotraukos analizė (drabužio tipas, spalvos, medžiaga, siluetas, konstrukcinės detalės), pagal biudžetą ir tik to naudotojo `max_popularity_score` atfiltruoti produktų bei prekės ženklų atitikmenys su panašumo balu (`%`), DB populiarumo indeksu ir faktiniu paaiškinimu.

### Sistemos schema

```text
Naudotojas (Naršyklė / Mobilioji PWA)
   │  (HTTP + Authorization: Bearer JWT + nuotrauka / biudžetas)
   ▼
Frontend (React + TypeScript + Vite) [src/App.tsx, src/components/SearchStudio.tsx]
   │  POST /api/search/photo
   ▼
Backend API (Express) [server.ts]
   ├──► Auth / Middleware [src/middleware/auth.ts] (optionalAuth / requireAuth / requireAdmin)
   ├──► AI analizės modulis [src/services/aiImageAnalysis.ts] (Gemini Vision: požymių ištraukimas)
   └──► Pagrindinis paieškos modulis [src/services/alternativeSearch.ts]
            │  (taiso taisykles: biudžetas, excludedBrand, maxPopularityScore, 6 kriterijų balas)
            ▼
       Duomenų saugykla (PostgreSQL + Drizzle ORM)
       [src/db/schema.ts, src/db/users.ts, src/db/seed.ts]
```

| Komponentas schemoje | Atsakomybė šiame scenarijuje | Vieta galutiniame kode |
| --- | --- | --- |
| Vartotojo sąsaja | Priima nuotrauką / kameros kadrą, biudžetą, siunčia API užklausas, rodo rezultatus ir klaidų / konfliktų pranešimus. | `src/App.tsx`, `src/components/SearchStudio.tsx`, `src/components/ResultsSection.tsx`, `src/components/ProductMatchCard.tsx` |
| API ir maršrutai | Priima HTTP užklausą, validuoja įvestį, pritaiko *middleware* patikras, koordinuoja AI ir paieškos modulius. | `server.ts` (`/api/search/photo`, `/api/search/brand`, `/api/admin/*`, `/api/me/settings`) |
| Autentifikacija ir rolės | Patikrina Firebase JWT (`401`), tikrina PostgreSQL rolę (`403` ne-adminams) ir naudotojo nuosavybę. | `src/middleware/auth.ts` (`requireAuth`, `optionalAuth`, `requireAdmin`) |
| AI analizės modulis | Siunčia nuotrauką į Gemini Vision ir grąžina struktūrizuotą JSON (`clothingType`, `silhouette`, `details`, `material`, `mainColors`, `fashionAesthetic`). Negeneruoja `popularityScore`. | `src/services/aiImageAnalysis.ts` (`analyzeClothingImage`) |
| Alternatyvų paieškos modulis | Taiko verslo taisykles: filtruoja pagal biudžetą, atmeta pradinį brandą, pritaiko naudotojo `maxPopularityScore`, skaičiuoja panašumo balą iš DB metaduomenų. | `src/services/alternativeSearch.ts` (`searchAlternativesByBrand`, `searchAlternativesByCharacteristics`, `matchProductsByVisualAnalysis`) |
| Duomenų bazės sluoksnis | Saugo `brands`, `products`, `aesthetics`, `brand_aesthetics`, `price_segments`, `users`, `saved_brands` ir vykdo parametrizuotas Drizzle ORM užklausas. | `src/db/schema.ts`, `src/db/users.ts`, `src/db/seed.ts` |

### Pasirinkimas ir jo pagrindimas
Pagrindinis projektavimo sprendimas – **atsakomybių atskyrimas (Separation of Concerns)** ir **priklausomybių izoliacija**:
* **`aiImageAnalysis.ts`** atsakingas tik už vizualinių požymių ištraukimą iš nuotraukos.
* **`alternativeSearch.ts`** atsakingas tik už deterministines verslo taisykles, filtravimą ir reitingavimą pagal PostgreSQL duomenis.
* **Kokių problemų išsprendė:** jeigu reikia pakeisti AI modelį arba atnaujinti kainos segmento / panašumo skaičiavimo logiką, nereikia perrašyti kito modulio. Be to, serverio pusės `popularityScore` išlieka patikimas duomenų bazės skaičius, o ne AI sugalvotas įvertinimas.

### Nedidelis pakeitimas ir testas
* **Galimas pakeitimas:** pakeisti minimalų produktų/brandų panašumo slenkstį (`similarityScore >= 25`) į `>= 35` faile `src/services/alternativeSearch.ts`.
* **Testas ir laukiamas rezultatas:** paleidus `npm test` (bei papildomą paieškos patikrą), rezultatai su `< 35%` panašumu nebepatektų į sąrašą, o pradinio prekės ženklo pašalinimas ir biudžeto filtravimas toliau veiktų.

---

## 2. Pagrindinis kokybės atributas

### Atributas ir įgyvendintas sprendimas
* **Pasirinktas kokybės atributas:** **Saugumas ir naudotojų duomenų izoliacija** (išlaikytas tas pats atributas kaip ir I etape).
* **Kodėl svarbu:** kelių naudotojų SaaS sistemoje vienas naudotojas negali matyti, keisti ar ištrinti kito naudotojo išsaugotų brandų (`saved_brands`) ar asmeninių nustatymų, o paprastas naudotojas negali vykdyti administratoriaus katalogo veiksmų.
* **Įgyvendintas sprendimas kode:**
  1. `requireAuth` (`src/middleware/auth.ts`) verifikuoja Firebase ID tokeną (`Authorization: Bearer <token>`) kiekvienoje užklausoje.
  2. `GET /api/saved-brands`, `POST /api/saved-brands/toggle`, `GET/PATCH /api/me/settings` ir `GET/DELETE /api/users/:userId/saved-brands` visada lygina užklausos naudotoją su autentifikuoto `req.user.uid` iš DB – esant neatitikimui grąžinamas **HTTP 403**.
  3. `requireAdmin` tikrina `role === 'admin'` iš PostgreSQL ir blokuoja paprastus `'user'` naudotojus (**HTTP 403**) admin maršrutuose (`PATCH /api/admin/brands/:id`, `POST /api/admin/brands`, `GET /api/admin/overview`, `GET /api/admin/users`, `GET/PATCH /api/admin/products`).
  4. Visos SQL užklausos parametrizuotos per Drizzle ORM.

### Pakartojamas bandymas
* **Aplinka:** vietinė arba konteinerinė sistema su PostgreSQL ir `.env` konfigūracija.
* **Paleidimo komanda:**
  ```bash
  npm test
  ```
* **Testų failas:** `tests/saas.test.ts` (5 automatiniai integraciniai testai).

| Sėkmės kriterijus | Faktinis rezultatas | Išvada ir įrodymas |
| --- | --- | --- |
| User A negali skaityti ar trinti User B išsaugotų brandų ir nustatymų (turi gauti `403`). | `ok 1 - a) prevents User A from reading or modifying User B saved brands or settings (HTTP 403)` | **Pasiekta.** Patikrinta `tests/saas.test.ts` (`npm test` -> `pass`). |
| Paprastas `'user'` gauna `403` ant admin veiksmų (`PATCH /api/admin/brands/:id`, `POST /api/admin/brands`), DB lieka nepakeista; `'admin'` gauna `200`/`201`. | `ok 2 - b) returns 403 for regular user on PATCH /api/admin/brands/:id (DB unchanged) and 200 for admin` + RBAC testas `POST /api/admin/brands` | **Pasiekta.** Patikrinta `tests/saas.test.ts` (5/5 testų sėkmingi). |
| User A `maxPopularityScore` pakeitimas veikia tik User A paieškos rezultatus, o ne User B. | `ok 3 - c) applies User A maxPopularityScore only to User A searches without affecting User B` | **Pasiekta.** Izoliacija veikia DB užklausų lygyje. |
| Paieškos logika visada atmeta pradinį brandą ir laikosi biudžeto filtro. | `ok 4 - d) excludes the original brand and enforces budget tier filtering in alternative search` | **Pasiekta.** Pagrindinis modulis išlaiko verslo taisykles. |

---

## 3. SaaS veikimas ir paleidimas

* **Prisijungimas ir klientų izoliacija:** `server.ts` ir `src/db/users.ts` visus naudotojo įrašus (`saved_brands`, `default_budget_slug`, `max_popularity_score`) susieja tik su tokenu patvirtintu `req.user.uid`. Pabandžius pasiekti kito naudotojo įrašus per `/api/users/:userId/...`, serveris grąžina **HTTP 403 Forbidden**.
* **Rolės:** Sistema turi `role` stulpelį (`'user'` numatytasis ir `'admin'`). Administratoriui skirta atskira **Admin Portal** aplinka (*Overview*, *Users*, *Brands*, *Products*, *Add Brand* + mygtukas *Client View*). Serveris tikrina `requireAdmin` kiekviename `/api/admin/*` maršrute: `admin` gali sukurti (`POST /api/admin/brands`) ir redaguoti (`PATCH /api/admin/brands/:id`, `PATCH /api/admin/products/:id`) katalogo įrašus, o `'user'` gauna **HTTP 403**.
* **Kliento (naudotojo) konfigūracija:** Naudotojas gali keisti savo `max_popularity_score` ir `default_budget_slug` per `PATCH /api/me/settings`. Nustatymas saugomas PostgreSQL ir pritaikomas tik to naudotojo paieškoms (`optionalAuth`), nepaveikiant kitų naudotojų.
* **API užklausa (Stateless):** Serverio procesas nelaiko naudotojo sesijos atmintyje. Kiekviena užklausa nešasi Firebase Bearer JWT tokeną, o naudotojo rolė, nustatymai ir katalogo duomenys nuskaitomi iš PostgreSQL, todėl užklausą gali aptarnauti bet kuris kitas serverio procesas.
* **Vietinis paleidimas konteineriuose:** Paruošimas (`.env` sukūrimas iš `.env.example`) aprašytas `README.md`. Viena paleidimo komanda:
  ```bash
  docker compose up --build
  ```
  Konteineriai konfigūraciją (`SQL_HOST`, `SQL_PORT`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `GEMINI_API_KEY`, `APP_URL`) gauna iš aplinkos kintamųjų.

---

## 4. Architektūros dokumentas ir AI

### Kas pasikeitė nuo I etapo ir kodėl

| I etapo planas | Galutinis sprendimas | Pakeitimo priežastis ir pasekmė |
| --- | --- | --- |
| Java + Spring Boot backend ir MySQL duomenų bazė | Node.js / Express (`server.ts`) + React / TypeScript (`Vite`) + PostgreSQL (`Drizzle ORM`) + Gemini API | Dėl greito MVP kūrimo ir galimybės pačiai pasirinkti technologijas pasirinktas modernesnis ir lengviau konteinerizuojamas *stack'as* su reliacine PostgreSQL duomenų baze. |
| Bendras vienos lentelės / paprastas paieškos planas | Produktų lygmens vizualinis palyginimas (`image_url`, `silhouette`, `details`, `aesthetic_tags`) + atskiras kelių skilčių Admin Portalas su serverio puslapiavimu | Padidintas paieškos tikslumas (6 kriterijų produktų vertinimas) ir paruošta architektūra augimui iki 5 000+ brandų (SQL filtravimas ir puslapiavimas). |
| Tik bazinė naudotojo aplinka | Įdiegta mobili **PWA** (*Progressive Web App*) su kameros palaikymu ir klaidų / konfliktų pranešimais | Leidžia patogiai demonstruoti visą scenarijų tiesiai telefone. |

*Pastaba: pagrindinis kokybės atributas (**Saugumas ir naudotojų duomenų izoliacija**) liko tas pats kaip I etape.*

### AI panaudojimas

| Įrankis ir užduotis | Kas sugeneruota ir panaudota | Ką atmetėte ar perrašėte ir kodėl | Kaip patikrinote |
| --- | --- | --- | --- |
| **ChatGPT** – architektūros planavimas ir reikalavimų analizė | Technologijų pasirinkimo gairės, promptų struktūra, III etapo SaaS reikalavimų analizė. | Atmestos nereikalingos funkcijos (pvz., amžiaus grupių statistika, pertekliniai rolių skaičiavimai UI), kad sprendimas liktų praktiškas. | Patikrinta pagal III etapo PDF reikalavimus ir dėstytojo šabloną. |
| **Google AI Studio Build** – programėlės generavimas ir iteracijos | Sugeneruotas React + Express + Drizzle ORM kodas, *Admin Portalas*, PWA konfigūracija, `Dockerfile`, `docker-compose.yml`, `tests/saas.test.ts`. | Pakeista admin rolės koncepcija iš paprasto vieno tab'o į atskirą kelių skilčių *Admin Workspace* su *Client View* perjungimu. | Patikrinta per `npx tsc --noEmit`, `npm run build` ir `npm test` (5/5 `pass`) bei gyvai naršyklėje. |
| **Gemini API** – sistemos funkcija | Naudojamas nuotraukos analizei (`src/services/aiImageAnalysis.ts`). | Gemini **neleidžiama** generuoti `popularityScore` ar savarankiškai rinkti galutinių alternatyvų – tai daro deterministinė paieškos logika su PostgreSQL. | Testuota su skirtingomis drabužių nuotraukomis ir netinkamo vaizdo (`recognized: false`) atvejais. |

**AI kaip sistemos funkcija:** Gemini analizuoja tik įkeltą drabužio nuotrauką ir grąžina struktūrizuotą JSON. Serveris (`server.ts`) validuoja atsakymą; jeigu nuotrauka neatpažįstama (`recognized: false`) arba AI grąžina klaidą, sistema parodo aiškų pranešimą ir leidžia naudotojui pereiti į rankinę paiešką (**Manual Style**).

---

## 5. Papildomų balų įrodymai

### Mobilioji aplikacija (PWA)
* **Prasmingas naudotojo veiksmas ir pilnas scenarijus telefone:** Aplikacija sukonfigūruota kaip įdiegiama **PWA** (`public/manifest.json`, 192px/512px/maskable/Apple piktogramos, *service worker* registracija, pritaikytas 375px–430px išdėstymas be horizontalaus slinkimo). Telefone per projekto API naudotojas gali užbaigti visą scenarijų: nufotografuoti arba įkelti drabužį (`Use Camera` / `Upload Image`) → gauti Gemini analizę ir alternatyvas (`POST /api/search/photo`) → išsaugoti brandą (`POST /api/saved-brands/toggle`) ir jį peržiūrėti **Saved** skiltyje.
* **Klaidų ir konfliktų pranešimai:** Mobiliojoje versijoje aiškiai rodomos uždaromos (*dismissible*) klaidų ir įspėjimų juostos su atstatymo veiksmais:
  * Neatpažinta nuotrauka → *Switch to Manual Style* / *Try Another Photo*.
  * Per griežtas biudžetas (nerasta rezultatų) → *Widen Budget*.
  * Atsijungimas / ryšio klaida → *Offline* įspėjimas.
  * `HTTP 401 / 403` konfliktas → aiškus teisių pranešimas / *Sign In* veiksmas.