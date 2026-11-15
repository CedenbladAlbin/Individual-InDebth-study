Det här behöver du se över eller bestämma
Hosting och domän, till exempel Fly.io, Railway, Render eller en VPS. Sätt ORIGIN=https://din-domän och se till att sidan bara körs över HTTPS.
En separat produktionsdatabas med egen användare och ett nytt JWT_SECRET. Återanvänd inte värdena från utveckling.
Ta bort Test-kontot i produktion med npm run cleanup:test-accounts -- --yes.
E-posttjänst för återställningsmejl: skapa ett konto hos t.ex. Resend och sätt RESEND_API_KEY och MAIL_FROM. Avsändardomänen måste verifieras. Utan detta skrivs länken bara ut i serverloggen.
Integritetspolicyn: fyll i alla [hakparenteser] i privacy/+page.svelte (vem som ansvarar, kontaktadress, värdtjänst och region) och låt någon granska texten.
Backuper: slå på Atlas egna backuper (kräver en betald nivå) och bestäm hur länge backuper sparas. Policyn säger nu "[30] dagar".
Felövervakning: vill du ha Sentry eller liknande? Felen loggas med en felkod, men ingen får larm.
Flera serverinstanser: begränsningen av inloggningsförsök sparas i minnet. Kör du mer än en instans måste den flyttas till Redis eller MongoDB.
Uppgradering till SvelteKit 3: det finns kvarvarande varningar i utvecklingsverktygen som bara försvinner med den uppgraderingen, och den kan bryta saker.
Saker som inte är byggda än:
E-postverifiering vid registrering.
Utloggning på andra enheter när man byter lösenord. Gamla inloggningar gäller i upp till 14 dagar.
E-postadresser jämförs med skillnad på stora och små bokstäver, så Test@… och test@… blir två olika konton.
Kartbilderna ligger i databasen; vid många användare bör de flyttas till fillagring som S3 eller R2.
Commit och push: säg till så committar jag (utan Claude-rad). CI börjar köra först när det ligger på GitHub.