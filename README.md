# Atlas frontend

Static HTML, CSS, and JavaScript client. The client calls the Django API and sends session cookies with API requests.

Set `window.ATLAS_API_BASE` in `public/config.js` to the backend's HTTPS origin. Allow that exact frontend origin in the backend's `CORS_ALLOWED_ORIGINS`. For separate registrable domains, set backend `CROSS_SITE_API=1` and serve both over HTTPS.

```sh
npm ci
npm start
```

The local server listens on port 5173 and falls back to `index.html` for client-side routes such as `/my-courses` and `/learn/<enrollment>/<lesson>`. The included Nginx and Vercel rewrites provide the same fallback in production.


## Updated workflows

- First administrator login requires authenticator setup via generated QR or manual key; subsequent administrator logins use password plus authenticator.
- Super administrator: Administrators → Add administrator, grant scoped permissions.
- Courses → Enroll students: search existing active students by name/email, or create and enroll a new student directly. New students use their temporary password to set a permanent one before learning.
- Notifications are checked every five seconds while the page is visible; new alerts appear at the top right. Existing unread alerts remain in the inbox. The certificate list refreshes without reloading the page.
- Learning Paths is no longer shown. Existing backend path records are retained.
- Training completion with passing evaluation enters certificate review automatically; students can download after approval.

## Browser regression test

Start the paired backend on localhost:8000 with a **new disposable database** and bootstrap only the fixture owner (ADMIN_EMAIL=owner@atlas.test, ADMIN_PASSWORD=OwnerTesting!23). Start the frontend on localhost:5173. Never use a real database for this test. Install Playwright locally with `npm install --no-save playwright`, install Chromium with `npx playwright install chromium`, and run `node tests/browser-smoke.cjs`. The test creates disposable users and course records. It exercises MFA setup, delegated admin creation, course enrollment, mandatory password change, mobile learning and the live certificate review workflow.
