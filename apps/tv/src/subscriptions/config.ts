import { Platform } from "react-native";
import Constants from "expo-constants";

const extra = Constants.expoConfig?.extra;

export const subscriptionsEnabled = extra?.subscriptionsEnabled === true;
export const subscriptionConfig = {
  url: String(extra?.supabaseUrl ?? ""),
  key: String(extra?.supabasePublishableKey ?? ""),
  googleClientId: String(extra?.googleParentWebClientId ?? ""),
};

export const phoneBackupEnabled = Boolean(
  Platform.isTV && !subscriptionsEnabled && subscriptionConfig.url && subscriptionConfig.key,
);
