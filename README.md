# Atlas frontend

Static HTML, CSS, and JavaScript client. The client calls the Django API and sends session cookies with API requests.

Set `window.ATLAS_API_BASE` in `public/config.js` to the backend's HTTPS origin. Allow that exact frontend origin in the backend's `CORS_ALLOWED_ORIGINS`. For separate registrable domains, set backend `CROSS_SITE_API=1` and serve both over HTTPS.

```sh
npm ci
npm start
```

The static server listens on port 5173. Production can serve `public/` through any static hosting service.
