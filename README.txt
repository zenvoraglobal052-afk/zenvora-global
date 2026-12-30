ZENVORA V5 — ACCOUNTS + SAVED AI HISTORY

WHAT'S NEW
- Email/password account registration and sign-in.
- Passwords are hashed with Node.js scrypt; raw passwords are never stored.
- HttpOnly, SameSite=Lax session cookie; session tokens are stored as hashes.
- SQLite database for users, sessions and saved AI sessions.
- Signed-in users' successful AI sessions are saved automatically.
- Workspace modal shows saved sessions; select one to reopen its question and answer.
- Sign-out and basic authentication rate limiting.
- Original V4 design, logo and local task preview are retained.

RUN LOCALLY
1. Install Node.js 20 or newer.
2. Extract this ZIP and open a terminal in the ZENVORA_V4 folder.
3. Run: npm install
4. Copy .env.example to .env.
5. For live AI, have a parent/guardian review the API account and billing. Add the private API key to .env locally or to your host's private environment settings. Never put it in public HTML/JS or commit .env to GitHub.
6. Run: npm start
7. Open http://localhost:3000
8. Click Sign in to create an account.

DEPLOYMENT NOTES
- This is a Node.js + SQLite application. GitHub Pages cannot run its backend.
- Deploy to a Node-capable host. Configure OPENAI_API_KEY, OPENAI_MODEL, NODE_ENV=production and DATABASE_PATH.
- IMPORTANT: SQLite requires persistent disk storage. Set DATABASE_PATH to a file on your host's persistent volume/disk. If the host has ephemeral storage, user accounts and history may be lost on restart/redeploy. Do not use a temporary filesystem for production data.
- Use HTTPS in production. The session cookie is marked Secure when NODE_ENV=production.
- Keep backups of the SQLite database. Do not publish or commit the database file.
- Review API usage and costs before enabling billing.

CURRENT LIMITATIONS
- This is an early account/history foundation, not a fully audited production identity system. Before a public launch, add email verification, password reset, stronger abuse controls, monitoring, backups and a security review.
- Saved history is available only for AI sessions completed while signed in. Earlier browser-local answers are not automatically migrated.
- Workspace tasks still remain in the current browser's local storage; cross-device cloud task sync is not implemented yet.
- Screenshot/PDF upload analysis, document generation, subscriptions and payments are not implemented in this version.
- Avoid saving sensitive personal information.


V6 MONETIZATION ROADMAP UPDATE
- Preserved the existing ZENVORA V5 logo, layout, AI Studio, workspace, account modal and theme.
- Added a Membership / monetization roadmap section inside the existing homepage.
- Clearly labels premium membership and partner resources as planned, not live products.
- Added footer contact links for privacy, terms and partnership enquiries.
- No payment provider, affiliate links, or AdSense publisher code has been fabricated or activated.

TO ACTIVATE MONETIZATION LATER
1. Advertising: apply to an ad network, then insert the publisher-provided script and ad-unit IDs. Do not display ads until approved and the required privacy/consent disclosures are in place.
2. Affiliate: apply directly to relevant affiliate programs, use approved tracking links, and show a clear disclosure near every affiliate recommendation.
3. Premium: choose a payment provider available to the business, configure server-side checkout/webhooks and test transactions before selling anything. Do not collect card details directly.
4. Legal: replace the footer email shortcuts with reviewed Privacy Policy, Terms, and cookie/consent pages before public monetization.

This update is a front-end roadmap, not a live earning system. It does not guarantee income.
