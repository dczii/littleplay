package expo.modules.androididentity

import android.app.Activity
import android.os.Handler
import android.os.Looper
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class LittlePlaySubscriptionsModule : Module() {
  private var store: PlayStore? = null

  private fun activity(): Activity =
    appContext.currentActivity ?: error("Return to Little Play to continue.")

  // All access is confined to the main thread. Opening the app or using Google
  // sign-in alone never starts a BillingClient connection.
  private fun playStore(): PlayStore =
    store ?: PlayStore(activity().applicationContext).also { store = it }

  override fun definition() = ModuleDefinition {
    Name("LittlePlaySubscriptions")
    Constant("available") { true }

    AsyncFunction("signInGoogle") Coroutine { webClientId: String, nonce: String ->
      googleToken(activity(), webClientId, nonce)
    }

    AsyncFunction("listPlans") Coroutine { ->
      withContext(Dispatchers.Main.immediate) { playStore().plans() }
    }

    AsyncFunction("purchasePlan") Coroutine { basePlanId: String, accountId: String ->
      withContext(Dispatchers.Main.immediate) {
        playStore().purchase(::activity, basePlanId, accountId)
      }
    }

    AsyncFunction("restorePurchases") Coroutine { ->
      withContext(Dispatchers.Main.immediate) { playStore().restore() }
    }

    OnDestroy {
      Handler(Looper.getMainLooper()).post {
        store?.close()
        store = null
      }
    }
  }
}
