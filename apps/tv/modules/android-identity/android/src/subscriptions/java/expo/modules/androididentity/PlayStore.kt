package expo.modules.androididentity

import android.app.Activity
import android.content.Context
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.withTimeoutOrNull

private const val PRODUCT_ID = "littleplay_plus"
private val basePlans = listOf("weekly-prepaid", "quarterly", "annual")
private const val REQUEST_TIMEOUT_MS = 30_000L

/** Native checkout delivers a purchase token. Only the backend grants access. */
internal class PlayStore(context: Context) : PurchasesUpdatedListener {
  private val connectionMutex = Mutex()
  private val client = BillingClient.newBuilder(context)
    .setListener(this)
    .enableAutoServiceReconnection()
    .enablePendingPurchases(
      PendingPurchasesParams.newBuilder().enableOneTimeProducts().enablePrepaidPlans().build()
    )
    .build()

  private data class Checkout(
    val account: String,
    val result: CompletableDeferred<Map<String, String>> = CompletableDeferred(),
  )
  private var checkout: Checkout? = null

  private suspend fun connect() = connectionMutex.withLock {
    if (client.isReady) return@withLock
    val connected = CompletableDeferred<BillingResult>()
    client.startConnection(object : BillingClientStateListener {
      override fun onBillingSetupFinished(result: BillingResult) { connected.complete(result) }
      override fun onBillingServiceDisconnected() { /* The next API call reconnects. */ }
    })
    checkResult(withTimeout(REQUEST_TIMEOUT_MS) { connected.await() })
  }

  private suspend fun product(): ProductDetails? {
    connect()
    val subscription = QueryProductDetailsParams.Product.newBuilder()
      .setProductId(PRODUCT_ID).setProductType(BillingClient.ProductType.SUBS).build()
    val query = QueryProductDetailsParams.newBuilder().setProductList(listOf(subscription)).build()
    val details = CompletableDeferred<ProductDetails?>()
    client.queryProductDetailsAsync(query) { result, response ->
      if (result.responseCode == BillingClient.BillingResponseCode.OK) {
        details.complete(response.productDetailsList.firstOrNull { it.productId == PRODUCT_ID })
      } else {
        details.completeExceptionally(storeError(result))
      }
    }
    return withTimeout(REQUEST_TIMEOUT_MS) { details.await() }
  }

  private fun offer(product: ProductDetails, planId: String) =
    product.subscriptionOfferDetails?.firstOrNull { it.basePlanId == planId && it.offerId == null }

  suspend fun plans(): List<Map<String, String>> {
    val details = product() ?: return emptyList()
    return basePlans.mapNotNull { id ->
      val phase = offer(details, id)?.pricingPhases?.pricingPhaseList?.lastOrNull()
      phase?.let { mapOf("id" to id, "price" to it.formattedPrice) }
    }
  }

  suspend fun purchase(activity: () -> Activity, planId: String, accountId: String): Map<String, String> {
    require(planId in basePlans) { "Unknown Little Play plan." }
    require(accountId.length in 1..64) { "Sign in before choosing a plan." }
    check(checkout == null) { "A Google Play checkout is already open." }
    val pending = Checkout(accountId)
    checkout = pending
    try {
      // Refresh offer tokens immediately before launch. Eligibility and regional
      // availability may have changed since the plan chooser was opened.
      val details = product() ?: error("Little Play plans are unavailable from this Play Store.")
      val selected = offer(details, planId) ?: error("This plan is unavailable. Reopen the plan list.")
      val productParams = BillingFlowParams.ProductDetailsParams.newBuilder()
        .setProductDetails(details).setOfferToken(selected.offerToken).build()
      val params = BillingFlowParams.newBuilder()
        .setProductDetailsParamsList(listOf(productParams)).setObfuscatedAccountId(accountId).build()
      val launch = client.launchBillingFlow(activity(), params)
      if (launch.responseCode == BillingClient.BillingResponseCode.USER_CANCELED) {
        return mapOf("status" to "canceled")
      }
      checkResult(launch)
      // A payment can finish in another app or after process death. The client
      // queries owned purchases again on resume and on explicit restore.
      return withTimeoutOrNull(5 * 60_000L) { pending.result.await() }
        ?: error("Google Play has not confirmed checkout yet. Use Restore purchases to check again.")
    } finally {
      checkout = null
    }
  }

  override fun onPurchasesUpdated(result: BillingResult, purchases: MutableList<Purchase>?) {
    val pending = checkout ?: return
    when (result.responseCode) {
      BillingClient.BillingResponseCode.USER_CANCELED ->
        pending.result.complete(mapOf("status" to "canceled"))
      BillingClient.BillingResponseCode.OK -> {
        val purchase = purchases?.firstOrNull {
          PRODUCT_ID in it.products && it.accountIdentifiers?.obfuscatedAccountId == pending.account
        } ?: return
        // A pending prepaid top-up reports the purchased *old* subscription
        // together with a PendingPurchaseUpdate for the new transaction.
        when {
          purchase.pendingPurchaseUpdate != null || purchase.purchaseState == Purchase.PurchaseState.PENDING ->
            pending.result.complete(mapOf("status" to "pending"))
          purchase.purchaseState == Purchase.PurchaseState.PURCHASED -> pending.result.complete(
            mapOf("status" to "purchased", "purchaseToken" to purchase.purchaseToken)
          )
          else -> pending.result.completeExceptionally(
            IllegalStateException("The purchase is not yet confirmed by Google Play.")
          )
        }
      }
      else -> pending.result.completeExceptionally(storeError(result))
    }
  }

  suspend fun restore(): List<String> {
    connect()
    val query = QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build()
    val purchases = CompletableDeferred<List<String>>()
    client.queryPurchasesAsync(query) { result, records ->
      if (result.responseCode == BillingClient.BillingResponseCode.OK) {
        purchases.complete(records.filter {
          PRODUCT_ID in it.products && it.purchaseState == Purchase.PurchaseState.PURCHASED
        }.map { it.purchaseToken }.distinct())
      } else {
        purchases.completeExceptionally(storeError(result))
      }
    }
    return withTimeout(REQUEST_TIMEOUT_MS) { purchases.await() }
  }

  fun close() {
    checkout?.result?.cancel()
    client.endConnection()
  }

  private fun checkResult(result: BillingResult) {
    if (result.responseCode != BillingClient.BillingResponseCode.OK) throw storeError(result)
  }

  private fun storeError(result: BillingResult): IllegalStateException {
    val message = when (result.responseCode) {
      BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED ->
        "This Play account already owns this subscription. Use Restore purchases."
      BillingClient.BillingResponseCode.BILLING_UNAVAILABLE ->
        "Billing is unavailable. Check the Google Play account on this device."
      else -> "Google Play could not complete this request (${result.responseCode})."
    }
    return IllegalStateException(message)
  }
}
