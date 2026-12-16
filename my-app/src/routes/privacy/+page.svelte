<!--
  DRAFT privacy policy. Fill in every [bracketed] value and have it reviewed before going live.
  It describes what the code does today (see src/lib/server and src/routes/api).
-->
<svelte:head>
  <title>Privacy · DnD Session Manager</title>
</svelte:head>

<main class="page page-narrow prose stack">
  <h1>Privacy policy</h1>
  <p class="faint small">Last updated: [date]</p>

  <h2>Who is responsible</h2>
  <p>
    DnD Session Manager is run by [name / company], [address]. Questions about your data:
    <a href="mailto:[privacy@your-domain]">[privacy@your-domain]</a>.
  </p>

  <h2>What we store</h2>
  <ul>
    <li><strong>Account:</strong> your email address, display name, profile picture if you add one, and a hashed version of your password (bcrypt; we can't read it).</li>
    <li><strong>Your content:</strong> the campaigns, sessions, scenes, maps, NPCs, players, items, notes and pictures you add. Players in a campaign can see its name and cover picture.</li>
    <li>
      <strong>Campaign chat:</strong> the messages, images, reactions and poll answers you send. The DM and the other players in that campaign can see
      them and see your display name and profile picture, but not your email address.
    </li>
    <li>
      <strong>Invitations:</strong> when a DM invites someone, the email address they enter, until the invitation is answered or
      for at most 30 days.
    </li>
    <li><strong>Password resets:</strong> a hashed one-time code that expires after one hour.</li>
    <li><strong>Server logs:</strong> technical errors and, briefly, IP addresses used to limit repeated sign-in attempts. [Say how long your host keeps logs.]</li>
  </ul>
  <p>We don't use advertising, tracking or analytics cookies.</p>

  <h2>Cookies</h2>
  <p>
    We use one strictly necessary cookie, <code>session</code>, which keeps you signed in for up to 14 days. It can't be read by
    scripts and isn't shared with anyone. Because it's needed for the service to work, no consent banner is required for it.
  </p>

  <h2>Why we process it</h2>
  <p>
    To provide the service you sign up for (GDPR article 6(1)(b), performance of a contract) and to keep it secure, for example by
    blocking password-guessing (article 6(1)(f), legitimate interest).
  </p>

  <h2>Sharing with an AI</h2>
  <p>
    The “Share with AI” feature only builds text in your browser. Nothing is sent to an AI service by us; if you paste it into
    ChatGPT, Claude or another chat, that service's own terms apply.
  </p>

  <h2>Who processes data for us</h2>
  <ul>
    <li>[Hosting provider, region]: runs the website.</li>
    <li>MongoDB Atlas, [region]: stores the database.</li>
    <li>[Email provider, e.g. Resend]: sends password-reset and invitation emails.</li>
  </ul>

  <h2>How long we keep it</h2>
  <p>
    As long as your account exists. When you delete your account, your data is removed from the live database at once and
    from backups within [30] days.
  </p>

  <h2>Your rights</h2>
  <p>
    You can see, correct and download all your data and delete your account at any time on the
    <a href="/account">account page</a>. You may also contact us, or complain to the supervisory authority
    ([e.g. IMY in Sweden, imy.se]).
  </p>
</main>

<style>
  .prose { padding-block: var(--sp-6); line-height: 1.6; }
  .prose h2 { font-size: var(--fs-md); margin-top: var(--sp-4); }
  .prose ul { padding-left: var(--sp-5); display: flex; flex-direction: column; gap: var(--sp-2); }
</style>
