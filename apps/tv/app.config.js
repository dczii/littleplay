const fs = require("node:fs");
const path = require("node:path");

/** @type {import('expo/config').ExpoConfig} */
module.exports = ({ config }) => {
  // Prefer apps/tv/.env; fall back to repo-root .env for local DX.
  // Never commit real values (YT-D19 / RN-03).
  const dotenv = require("dotenv");
  const candidates = [
    path.join(__dirname, ".env"),
    path.join(__dirname, "..", "..", ".env"),
  ];
  for (const envPath of candidates) {
    if (fs.existsSync(envPath)) {
      dotenv.config({ path: envPath });
      break;
    }
  }

  return {
    ...config,
    extra: {
      ...(config.extra ?? {}),
      // This makes the option available. Uploads require a separate parent opt-in.
      analyticsEnabled: process.env.ANALYTICS_ENABLED !== "false",
      // Paid routines remain unavailable until YouTube monetization review.
      subscriptionsEnabled: false,
      // Popular and New. Set to "false" to go back to the bundled shows only.
      discoveryCatalogEnabled: process.env.DISCOVERY_CATALOG_ENABLED !== "false",
      supabaseUrl: process.env.SUPABASE_URL ?? "",
      supabasePublishableKey: process.env.SUPABASE_PUBLISHABLE_KEY ?? "",
      googleParentWebClientId: process.env.GOOGLE_PARENT_WEB_CLIENT_ID ?? "",
      youtubeApiKey: process.env.YOUTUBE_API_KEY ?? "",
      youtubeClientId: process.env.YOUTUBE_CLIENT_ID ?? "",
      youtubeClientSecret: process.env.YOUTUBE_CLIENT_SECRET ?? "",
    },
  };
};
