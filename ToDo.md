# Att göra

Senast uppdaterad: 2026-12-15

## Före lansering

### Beslut och konton

- [ ] **Välj hosting och domän**
  - Till exempel Fly.io, Railway, Render eller en VPS.
  - Sätt `ORIGIN=https://din-domän` och kör sidan bara över HTTPS.
  - Stegen finns i [my-app/README.md](my-app/README.md) under "Deploy".
- [ ] **Skapa en separat produktionsdatabas**
  - Egen databasanvändare och ett nytt `JWT_SECRET`. Återanvänd inte värdena från utveckling.
- [ ] **Skaffa en e-posttjänst**
  - Behövs för återställningsmejl. Koden är byggd för Resend.
  - Sätt `RESEND_API_KEY` och `MAIL_FROM`, och verifiera avsändardomänen.
  - Utan detta skrivs återställningslänken bara ut i serverloggen.
- [ ] **Ordna backuper**
  - Slå på Atlas egna backuper (kräver en betald nivå) och bestäm hur länge de sparas.
  - `npm run backup` finns som enkel reserv.
- [ ] **Fyll i integritetspolicyn**
  - Ersätt alla `[hakparenteser]` i [privacy/+page.svelte](my-app/src/routes/privacy/+page.svelte).
  - Policyn säger att backuper raderas inom "[30] dagar". Det måste stämma med punkten ovan.
  - Låt någon granska texten.
- [ ] **Ta bort Test-kontot i produktion**
  - Behövs bara om produktionen startar från en kopia av utvecklingsdatabasen.
  - `npm run cleanup:test-accounts` visar vad som tas bort. Lägg till `-- --yes` för att radera.

### Kod

- [ ] **Gör e-postadresser okänsliga för stora och små bokstäver**
  - Nu blir `Test@…` och `test@…` två olika konton.
  - Enklast att göra innan det finns riktiga användare.
- [ ] **Logga ut andra enheter vid lösenordsbyte**
  - Nu fortsätter gamla inloggningar att gälla i upp till 14 dagar.
- [ ] **Verifiera e-postadressen vid registrering**
  - Kräver att e-posttjänsten är på plats.

### Kontroll

- [ ] **Kontrollera att CI är grönt**
  - Se fliken Actions på GitHub.
- [ ] **Testa Docker-imagen**
  - Bara om du väljer Docker. Den har aldrig byggts.

## Kan vänta

- [ ] **Felövervakning**, till exempel Sentry
  - Fel loggas med en felkod, men ingen får larm.
- [ ] **Uppgradera till SvelteKit 3**
  - Tar bort kvarvarande varningar i utvecklingsverktygen, men kan bryta saker.
- [ ] **Flytta begränsningen av inloggningsförsök till Redis eller MongoDB**
  - Den sparas i minnet. Behövs först när du kör mer än en serverinstans.
- [ ] **Flytta kartbilder och chattbilder till fillagring**, till exempel S3 eller R2
  - De ligger i databasen nu. Chattens GIF:ar kan vara upp till 5 MB styck, så håll koll på databasens storlek. Blir aktuellt vid många användare.

## Klart

- [x] **Commit och push till GitHub** (2026-11-15)
