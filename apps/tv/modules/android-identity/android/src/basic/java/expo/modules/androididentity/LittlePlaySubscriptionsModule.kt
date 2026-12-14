package expo.modules.androididentity

import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// The default build contains neither the Play Billing SDK nor its permission.
class LittlePlaySubscriptionsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LittlePlaySubscriptions")
    Constant("available") { false }
    AsyncFunction("signInGoogle") Coroutine { webClientId: String, nonce: String ->
      val host = appContext.currentActivity ?: error("Return to Little Play to continue.")
      googleToken(host, webClientId, nonce)
    }
  }
}
