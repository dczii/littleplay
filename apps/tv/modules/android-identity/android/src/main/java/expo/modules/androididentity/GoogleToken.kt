package expo.modules.androididentity

import android.app.Activity
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

internal suspend fun googleToken(host: Activity, webClientId: String, nonce: String): String =
  withContext(Dispatchers.Main.immediate) {
    val option = GetSignInWithGoogleOption.Builder(webClientId).setNonce(nonce).build()
    val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
    val credential = try {
      CredentialManager.create(host).getCredential(host, request).credential
    } catch (_: GetCredentialCancellationException) {
      error("Google sign-in was canceled.")
    }
    check(credential is CustomCredential &&
      credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
      "Google sign-in returned an unexpected credential."
    }
    GoogleIdTokenCredential.createFrom(credential.data).idToken
  }
