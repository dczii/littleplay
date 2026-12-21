import { Platform } from "react-native";
import { shouldUseTouchTour } from "./setupTour";

export const touchTourEnabled = shouldUseTouchTour(
  Platform.isTV,
  process.env.EXPO_PUBLIC_TOUCH_TOUR_ENABLED,
  __DEV__,
);
