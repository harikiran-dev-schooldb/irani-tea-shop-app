package com.iraniteashop.mobile.data

import android.content.Context
import com.iraniteashop.mobile.model.CartLine
import com.iraniteashop.mobile.model.Order
import com.iraniteashop.mobile.model.ShopData
import com.iraniteashop.mobile.model.Transaction
import com.iraniteashop.mobile.network.ShopApiClient
import com.iraniteashop.mobile.model.NativeReceipt
import com.iraniteashop.mobile.model.PendingOrder
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import org.json.JSONArray
import java.util.UUID

data class ShopResult(val data: ShopData, val fromCache: Boolean)

class ShopRepository(context: Context) {
    private val api = ShopApiClient()
    private val preferences = context.getSharedPreferences("irani-tea-cache", Context.MODE_PRIVATE)

    suspend fun load(): ShopResult {
        clearCache()
        val (data, _) = api.load()
        check(data.accessRole != null && !data.actorId.isNullOrBlank()) { "Server upgrade required before secure access. Use the web app until deployed." }
        return ShopResult(data, false)
    }

    fun pending(actor: String): PendingOrder? {
        val raw = preferences.getString("pending:$actor", null) ?: return null
        val p = JSONObject(raw)
        check(p.getString("expectedActorId") == actor) { "Pending checkout account mismatch." }
        return PendingOrder(p.getString("requestId"),p.getInt("total"),p.getString("paymentMode"),p.getInt("itemCount"),raw)
    }

    suspend fun checkout(actor: String, paymentMode: String, lines: List<CartLine>): NativeReceipt = withContext(Dispatchers.IO) {
        val existing = pending(actor)
        val queued = existing ?: run {
            check(lines.isNotEmpty()) { "Add items first." }
            require(paymentMode in setOf("cash","online"))
            val p = JSONObject().put("kind","order").put("requestId",UUID.randomUUID().toString())
                .put("expectedActorId",actor).put("paymentMode",paymentMode).put("customer","Walk-in")
                .put("itemCount",lines.sumOf { it.quantity }).put("total",lines.sumOf { it.total })
                .put("items",JSONArray().apply { lines.forEach { put(JSONObject().put("id",it.item.id).put("quantity",it.quantity)) } })
            val raw = p.toString()
            check(preferences.edit().putString("pending:$actor",raw).commit()) { "Could not save retry ID. No checkout submitted." }
            PendingOrder(p.getString("requestId"),p.getInt("total"),paymentMode,p.getInt("itemCount"),raw)
        }
        val receipt = api.checkout(queued.payload)
        check(receipt.total == queued.total && receipt.paymentMode == queued.paymentMode) { "Receipt mismatch. Retry the same pending order." }
        check(preferences.edit().remove("pending:$actor").commit()) { "Receipt confirmed but pending storage could not be cleared. Retry the same ID, never pay again." }
        receipt
    }

    suspend fun addExpense(category: String, amount: Int, note: String, date: String, time: String) =
        api.addExpense(category, amount, note, date, time).first

    suspend fun addSale(
        category: String,
        amount: Int,
        paymentMode: String,
        note: String,
        date: String,
        time: String,
    ) = api.addSale(category, amount, paymentMode, note, date, time).first

    suspend fun updateTransaction(
        transaction: Transaction,
        category: String,
        amount: Int,
        paymentMode: String,
        note: String,
        date: String,
        time: String,
    ) = api.updateTransaction(transaction, category, amount, paymentMode, note, date, time)
        .first

    suspend fun deleteTransaction(id: String) =
        api.deleteTransaction(id).first

    suspend fun closeDay(
        businessDate: String,
        openingCash: Int,
        expectedCash: Int,
        actualCash: Int,
    ) = api.closeDay(businessDate, openingCash, expectedCash, actualCash)
        .first

    suspend fun updateOrderStatus(id: String, status: String) =
        api.updateOrderStatus(id, status).first

    suspend fun updateOrder(order: Order, customer: String, itemCount: Int, total: Int) =
        api.updateOrder(order.id, customer, itemCount, total, order.createdAt)
            .first

    suspend fun deleteOrder(id: String) =
        api.deleteOrder(id).first

    suspend fun toggleMenuItem(id: String, isAvailable: Boolean) =
        api.toggleMenuItem(id, isAvailable).first

    fun clearCache() {
        preferences.edit().remove(CACHE_DATA).apply()
    }

    private companion object {
        const val CACHE_DATA = "shop-data"
    }
}
