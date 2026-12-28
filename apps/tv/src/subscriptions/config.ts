import { Platform } from "react-native";
import Constants from "expo-constants";

const extra = Constants.expoConfig?.extra;

export const subscriptionsEnabled = extra?.subscriptionsEnabled === true;
export const subscriptionConfig = {
  url: String(extra?.supabaseUrl ?? ""),
  key: String(extra?.supabasePublishableKey ?? ""),
  googleClientId: String(extra?.googleParentWebClientId ?? ""),
};

/** Same project, no account needed. Turned off, the pickers offer only the
 * bundled starter videos and saved selections stay as they are. */
export const discoveryConfig = {
  url: subscriptionConfig.url,
  key: subscriptionConfig.key,
  enabled: extra?.discoveryCatalogEnabled !== false,
};

export const phoneBackupEnabled = Boolean(
  Platform.isTV && !subscriptionsEnabled && subscriptionConfig.url && subscriptionConfig.key,
);
