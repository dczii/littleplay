package expo.modules.youtubeplayer

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import expo.modules.kotlin.Promise
import org.json.JSONObject
import java.util.Locale
import java.util.concurrent.atomic.AtomicInteger

/**
 * Custom YouTube IFrame host (YT-D20 / RN-D8 / RN-D20).
 * Origin: HTTPS application ID via WebViewAssetLoader for YouTube client identity.
 * Do not use react-native-webview, file://, or loadDataWithBaseURL(youtube.com).
 */
@SuppressLint("ViewConstructor", "SetJavaScriptEnabled")
class YoutubePlayerView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val origin = "https://${context.packageName}"
  private val assetUrl = "$origin/assets/youtube_player.html"
  /** Same test as React Native's Platform.isTV. Touch devices wait for play. */
  private val isTelevision =
    (context.resources.configuration.uiMode and Configuration.UI_MODE_TYPE_MASK) ==
      Configuration.UI_MODE_TYPE_TELEVISION
  private var fullscreenView: View? = null
  private var fullscreenCallback: WebChromeClient.CustomViewCallback? = null

  /** Removed on timer expiry, screen unmount, background, or explicit back. */
  fun closeFullscreen(): Boolean {
    val view = fullscreenView ?: return false
    (view.parent as? ViewGroup)?.removeView(view)
    fullscreenView = null
    webView?.visibility = View.VISIBLE
    val callback = fullscreenCallback
    fullscreenCallback = null
    callback?.onCustomViewHidden()
    return true
  }

  private val generation = AtomicInteger(0)
  private val mainHandler = Handler(Looper.getMainLooper())
  private var webView: WebView? = null
  private var attached = false
  private var pendingVideoId: String? = null
  private var pendingStartSeconds: Double = 0.0
  private var pageReady = false

  private val onPlayerEvent by EventDispatcher()

  override val shouldUseAndroidLayout: Boolean = true

  init {
    orientation = VERTICAL
    clipToOutline = true
    setBackgroundColor(Color.BLACK)
    // Allow D-pad navigation to the standard embedded player controls.
    descendantFocusability = ViewGroup.FOCUS_AFTER_DESCENDANTS
  }

  fun attach() {
    mainHandler.post {
      if (attached && webView != null) return@post
      generation.incrementAndGet()
      pageReady = false
      ensureWebView()
      val wv = webView ?: return@post
      attached = true
      wv.loadUrl(assetUrl)
      // attachSession is sent from onPageFinished with current generation.
    }
  }

  fun loadVideo(videoId: String, startSeconds: Double = 0.0) {
    val start = if (startSeconds.isFinite() && startSeconds > 0.0) startSeconds else 0.0
    mainHandler.post {
      pendingVideoId = videoId
      pendingStartSeconds = start
      if (!attached || webView == null) {
        attach()
        return@post
      }
      if (pageReady) {
        evalJs(loadVideoCall(videoId, start))
      }
    }
  }

  /** Seconds into the video currently loaded. 0 when the player is not up. */
  fun readCurrentTime(promise: Promise) {
    mainHandler.post {
      val wv = webView
      if (wv == null || !pageReady) {
        promise.resolve(0.0)
        return@post
      }
      wv.evaluateJavascript("currentTime()") { raw ->
        promise.resolve(raw?.toDoubleOrNull() ?: 0.0)
      }
    }
  }

  fun pausePlayer() {
    mainHandler.post { evalJs("pause()") }
  }

  fun playPlayer() {
    mainHandler.post { evalJs("play()") }
  }

  fun stopPlayer() {
    mainHandler.post { evalJs("stop()") }
  }

  /** YT-D22: main thread, idempotent. Generation bump kills in-flight events. */
  fun detachAndDestroy() {
    if (Looper.myLooper() != Looper.getMainLooper()) {
      mainHandler.post { detachAndDestroy() }
      return
    }
    closeFullscreen()
    generation.incrementAndGet()
    pageReady = false
    pendingVideoId = null
    pendingStartSeconds = 0.0
    attached = false
    val wv = webView ?: return
    try {
      evalJs("destroyPlayer()")
    } catch (_: Exception) {
    }
    val parent = wv.parent as? ViewGroup
    parent?.removeView(wv)
    try {
      wv.loadUrl("about:blank")
    } catch (_: Exception) {
    }
    try {
      wv.destroy()
    } catch (_: Exception) {
    }
    webView = null
  }

  fun onHostPause() {
    mainHandler.post {
      try {
        closeFullscreen()
        evalJs("hostPause()")
        webView?.onPause()
      } catch (_: Exception) {
      }
    }
  }

  fun onHostResume() {
    mainHandler.post {
      try {
        webView?.onResume()
        evalJs("hostResume()")
      } catch (_: Exception) {
      }
    }
  }

  fun currentGeneration(): Int = generation.get()

  private fun ensureWebView() {
    if (webView != null) return
    val assetLoader = WebViewAssetLoader.Builder()
      .setDomain(context.packageName)
      .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(context))
      .build()

    val wv = WebView(context)
    wv.settings.javaScriptEnabled = true
    wv.settings.domStorageEnabled = true
    // TV autoplay and the phone remote both start playback without a tap here.
    wv.settings.mediaPlaybackRequiresUserGesture = false
    wv.isFocusable = true
    wv.isFocusableInTouchMode = true
    wv.clipToOutline = true
    wv.setBackgroundColor(Color.BLACK)
    if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
      WebViewCompat.addWebMessageListener(wv, "NativeBridge", setOf(origin)) {
        _, message, _, isMainFrame, _ ->
        if (isMainFrame) message.data?.let { JsBridge().onPlayerEvent(it) }
      }
    }
    wv.webChromeClient = object : WebChromeClient() {
      override fun onShowCustomView(view: View, callback: WebChromeClient.CustomViewCallback) {
        val decor = appContext.currentActivity?.window?.decorView as? ViewGroup
        if (decor == null || fullscreenView != null) {
          callback.onCustomViewHidden()
          return
        }
        fullscreenView = view
        fullscreenCallback = callback
        wv.visibility = View.INVISIBLE
        decor.addView(view, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
      }

      override fun onHideCustomView() {
        closeFullscreen()
      }
    }
    wv.webViewClient = object : WebViewClient() {
      override fun shouldInterceptRequest(
        view: WebView,
        request: WebResourceRequest,
      ): WebResourceResponse? {
        val local = assetLoader.shouldInterceptRequest(request.url)
        // Never resolve our virtual application-ID origin on the network.
        if (local == null && request.url.host == context.packageName) {
          return WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", emptyMap(), java.io.ByteArrayInputStream(ByteArray(0)))
        }
        return local
      }

      override fun onPageFinished(view: WebView, url: String) {
        if (!attached || webView !== view) return
        if (url != assetUrl) return
        val g = generation.get()
        pageReady = true
        view.evaluateJavascript("attachSession($g, $isTelevision)", null)
        pendingVideoId?.let { id ->
          view.evaluateJavascript(loadVideoCall(id, pendingStartSeconds), null)
        }
      }

      override fun shouldOverrideUrlLoading(
        view: WebView,
        request: WebResourceRequest,
      ): Boolean {
        val uri = request.url
        if (uri.scheme != "https" && uri.scheme != "http") return true
        if (uri.toString() == assetUrl) return false
        // The IFrame may navigate its own subframes, including ad redirects.
        if (!request.isForMainFrame && !request.hasGesture()) return false
        // User-initiated links go to the installed app or browser, not the bridge host.
        if (request.hasGesture()) {
          try {
            context.startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
          } catch (_: Exception) {}
          return true
        }
        return request.isForMainFrame
      }
    }

    addView(
      wv,
      LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT),
    )
    webView = wv
  }

  private fun loadVideoCall(videoId: String, startSeconds: Double): String {
    val start = String.format(Locale.US, "%.3f", startSeconds)
    return "loadVideo(${JSONObject.quote(videoId)}, $start)"
  }

  private fun evalJs(script: String) {
    webView?.evaluateJavascript(script, null)
  }

  private inner class JsBridge {
    fun onPlayerEvent(json: String) {
      // Binder thread → main before emitting / reading generation.
      mainHandler.post {
        try {
          val obj = JSONObject(json)
          val eventGen = obj.optInt("generation", -1)
          if (eventGen != generation.get()) return@post
          onPlayerEvent(
            mapOf(
              "type" to obj.optString("type"),
              "generation" to eventGen,
              "state" to obj.optString("state", ""),
              "code" to obj.optInt("code", -1),
              "raw" to json,
            ),
          )
        } catch (_: Exception) {
        }
      }
    }
  }
}
