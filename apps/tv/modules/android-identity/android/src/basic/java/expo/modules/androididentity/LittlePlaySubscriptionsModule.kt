package expo.modules.androididentity

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// The default build contains neither the Play Billing SDK nor its permission.
class LittlePlaySubscriptionsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LittlePlaySubscriptions")
    Constant("available") { false }
  }
}
