import Constants from "expo-constants";
import { randomUUID } from "expo-crypto";
import { Platform } from "react-native";
import { subscriptionConfig } from "../subscriptions/config";
import { Collector } from "./collector";

const { url, key } = subscriptionConfig;
export const analyticsAvailable =
  Constants.expoConfig?.extra?.analyticsEnabled === true && !!url && !!key;
export const analytics = new Collector(
  randomUUID,
  async (body, signal) => {
    if (!analyticsAvailable) return 410;
    const response = await fetch(url + "/functions/v1/analytics-ingest", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: key },
      body,
      signal,
      credentials: "omit",
    });
    return response.status;
  },
  Platform.isTV ? "remote" : "touch",
);
