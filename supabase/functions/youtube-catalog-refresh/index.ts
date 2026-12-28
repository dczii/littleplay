import {env, rpc} from "../_shared/http.ts";
import {catalogRefreshHandler} from "../_shared/catalogRefresh.ts";

Deno.serve(catalogRefreshHandler({
  secret: () => env("LITTLEPLAY_CATALOG_REFRESH_SECRET"),
  channels: () => env("LITTLEPLAY_CATALOG_CHANNEL_IDS"),
  apiKey: () => env("LITTLEPLAY_CATALOG_YOUTUBE_API_KEY"),
  claim: () => rpc<string | null>("claim_youtube_catalog_refresh"),
  publish: (claim, lists) => rpc<boolean>("publish_youtube_catalog", {
    p_claim: claim, p_popular: lists.popular, p_new: lists.new,
  }),
  log: (message, details) => console.info(message, details),
}));
