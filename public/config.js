// Overridden dynamically by server.js via ATLAS_API_BASE / ATLAS_API_PORT env vars.
// In static deployments (Vercel/Nginx), inject the API origin during build/deploy.
window.ATLAS_API_BASE = "";
