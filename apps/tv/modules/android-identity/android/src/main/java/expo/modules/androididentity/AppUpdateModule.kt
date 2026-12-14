package expo.modules.androididentity

import android.content.Intent
import android.net.Uri
import com.google.android.gms.tasks.Task
import com.google.android.play.core.appupdate.AppUpdateInfo
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.UpdateAvailability
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Google Play in-app updates. Play supports these on phones and tablets, not TVs. */
class AppUpdateModule : Module() {
  private val manager by lazy {
    AppUpdateManagerFactory.create(
      (appContext.reactContext ?: error("React context lost")).applicationContext
    )
  }

  private suspend fun <T> Task<T>.result(): T {
    val done = CompletableDeferred<T>()
    addOnSuccessListener { done.complete(it) }
    addOnFailureListener { done.completeExceptionally(it) }
    addOnCanceledListener { done.cancel() }
    return done.await()
  }

  private fun ready(info: AppUpdateInfo): Boolean = when (info.updateAvailability()) {
    UpdateAvailability.UPDATE_AVAILABLE -> info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)
    // An update the parent already accepted was interrupted.
    UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS -> true
    else -> false
  }

  override fun definition() = ModuleDefinition {
    Name("LittlePlayAppUpdate")

    // Fails when Play cannot answer, such as for a copy installed outside Play.
    AsyncFunction("isUpdateAvailable") Coroutine { ->
      ready(manager.appUpdateInfo.result())
    }

    // Play shows its own full-screen flow, then installs and restarts the app.
    AsyncFunction("startUpdate") Coroutine { ->
      withContext(Dispatchers.Main.immediate) {
        val activity = appContext.currentActivity ?: error("Return to LittlePlay to continue.")
        val info = manager.appUpdateInfo.result()
        check(ready(info)) { "No update is available." }
        manager.startUpdateFlow(
          info, activity, AppUpdateOptions.newBuilder(AppUpdateType.IMMEDIATE).build()
        ).result()
        Unit
      }
    }

    // Names Google Play because other stores also answer market links.
    AsyncFunction("openListing") {
      val activity = appContext.currentActivity ?: error("Return to LittlePlay to continue.")
      activity.startActivity(
        Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=${activity.packageName}"))
          .setPackage("com.android.vending")
      )
    }
  }
}
