package com.iraniteashop.mobile.ui

import android.app.Application
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.iraniteashop.mobile.data.ShopRepository
import com.iraniteashop.mobile.model.CartLine
import com.iraniteashop.mobile.model.MenuItem
import com.iraniteashop.mobile.model.Order
import com.iraniteashop.mobile.model.ShopData
import com.iraniteashop.mobile.model.NativeReceipt
import com.iraniteashop.mobile.model.PendingOrder
import kotlinx.coroutines.launch

data class ShopUiState(
    val data: ShopData = ShopData(),
    val loading: Boolean = true,
    val saving: Boolean = false,
    val fromCache: Boolean = false,
    val message: String? = null,
    val cart: List<CartLine> = emptyList(),
    val pending: PendingOrder? = null,
    val receipt: NativeReceipt? = null,
)

class ShopViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = ShopRepository(application)
    private val _state = mutableStateOf(ShopUiState())
    val state: State<ShopUiState> = _state

    init {
        refresh()
    }

    fun refresh() {
        if (_state.value.saving) return
        viewModelScope.launch {
            _state.value = _state.value.copy(loading = true, message = null)
            runCatching { val result = repository.load(); result to repository.pending(checkNotNull(result.data.actorId)) }
                .onSuccess { (result,pending) ->
                    _state.value = _state.value.copy(
                        data = result.data,
                        loading = false,
                        fromCache = false,
                        pending = pending,
                        cart = if (_state.value.data.actorId == result.data.actorId) _state.value.cart else emptyList(),
                        receipt = if (_state.value.data.actorId == result.data.actorId) _state.value.receipt else null,
                        message = if (result.fromCache) "Offline: showing the latest saved data" else null,
                    )
                }
                .onFailure { error ->
                    _state.value = _state.value.copy(
                        loading = false,
                        data = ShopData(), cart = emptyList(), pending = null, receipt = null,
                        message = error.userMessage("Could not connect to the shop server"),
                    )
                }
        }
    }

    fun addToCart(item: MenuItem) {
        if (_state.value.saving || _state.value.pending != null || _state.value.data.accessRole == null || !item.isAvailable || item.stockQty <= 0) return
        val current = _state.value.cart
        val existing = current.firstOrNull { it.item.id == item.id }
        val updated = if (existing == null) {
            current + CartLine(item, 1)
        } else {
            current.map {
                if (it.item.id == item.id && it.quantity < item.stockQty) it.copy(quantity = it.quantity + 1)
                else it
            }
        }
        _state.value = _state.value.copy(cart = updated)
    }

    fun changeQuantity(itemId: String, delta: Int) {
        if (_state.value.saving || _state.value.pending != null) return
        val updated = _state.value.cart.mapNotNull { line ->
            if (line.item.id != itemId) line
            else (line.quantity + delta)
                .coerceAtMost(line.item.stockQty)
                .takeIf { it > 0 }
                ?.let { line.copy(quantity = it) }
        }
        _state.value = _state.value.copy(cart = updated)
    }

    fun placeOrder(paymentMode: String, onComplete: () -> Unit) {
        val current = _state.value
        val actor = current.data.actorId ?: return
        if (current.saving || current.loading || current.data.accessRole == null || (current.cart.isEmpty() && current.pending == null)) return
        _state.value = current.copy(saving = true,message = null)
        viewModelScope.launch {
            runCatching { repository.checkout(actor,paymentMode,current.cart) }
                .onSuccess { receipt ->
                    _state.value = _state.value.copy(saving=false,cart=emptyList(),pending=null,receipt=receipt,message="Confirmed receipt #${receipt.orderNo}")
                    onComplete()
                    refresh()
                }
                .onFailure { error ->
                    val recovery=runCatching { repository.pending(actor) }
                    _state.value = _state.value.copy(saving=false,pending=recovery.getOrNull(),data=if(recovery.isFailure || (error is com.iraniteashop.mobile.network.ShopApiException && error.statusCode in listOf(401,403))) ShopData() else _state.value.data,message=error.userMessage("Checkout unconfirmed. Retry the same order, never collect payment again."))
                }
        }
    }
    fun dismissReceipt() { _state.value = _state.value.copy(receipt=null) }

    fun addExpense(
        category: String,
        amount: Int,
        note: String,
        date: String,
        time: String,
        onComplete: () -> Unit,
    ) {
        if (amount <= 0 || note.isBlank()) return
        mutate("Expense saved", onComplete) {
            repository.addExpense(category, amount, note, date, time)
        }
    }

    fun addSale(
        category: String,
        amount: Int,
        paymentMode: String,
        note: String,
        date: String,
        time: String,
        onComplete: () -> Unit,
    ) {
        if (amount <= 0) return
        mutate("Sale saved", onComplete) {
            repository.addSale(category, amount, paymentMode, note, date, time)
        }
    }

    fun updateTransaction(
        transaction: com.iraniteashop.mobile.model.Transaction,
        category: String,
        amount: Int,
        paymentMode: String,
        note: String,
        date: String,
        time: String,
        onComplete: () -> Unit,
    ) {
        if (amount <= 0 || (transaction.type == "expense" && note.isBlank())) return
        mutate("Transaction updated", onComplete) {
            repository.updateTransaction(transaction, category, amount, paymentMode, note, date, time)
        }
    }

    fun deleteTransaction(
        transaction: com.iraniteashop.mobile.model.Transaction,
        onComplete: () -> Unit,
    ) {
        mutate("Transaction deleted", onComplete) {
            repository.deleteTransaction(transaction.id)
        }
    }

    fun closeDay(
        businessDate: String,
        openingCash: Int,
        expectedCash: Int,
        actualCash: Int,
        onComplete: () -> Unit,
    ) {
        mutate("Daily closing saved", onComplete) {
            repository.closeDay(businessDate, openingCash, expectedCash, actualCash)
        }
    }

    fun updateOrderStatus(id: String, status: String) {
        mutate("Order updated") { repository.updateOrderStatus(id, status) }
    }

    fun updateOrder(
        order: Order,
        customer: String,
        itemCount: Int,
        total: Int,
        onComplete: () -> Unit,
    ) {
        if (itemCount <= 0 || total <= 0) return
        mutate("Order #${order.orderNo} updated", onComplete) {
            repository.updateOrder(order, customer, itemCount, total)
        }
    }

    fun deleteOrder(order: Order, onComplete: () -> Unit) {
        mutate("Order #${order.orderNo} deleted", onComplete) {
            repository.deleteOrder(order.id)
        }
    }

    fun toggleMenuItem(item: MenuItem) {
        mutate(if (item.isAvailable) "Item paused" else "Item available") {
            repository.toggleMenuItem(item.id, !item.isAvailable)
        }
    }

    fun clearMessage() {
        _state.value = _state.value.copy(message = null)
    }

    private fun mutate(
        successMessage: String,
        onComplete: () -> Unit = {},
        operation: suspend () -> ShopData,
    ) {
        if (_state.value.saving || _state.value.loading || _state.value.data.accessRole !in setOf("owner","manager")) return
        viewModelScope.launch {
            _state.value = _state.value.copy(saving = true, message = null)
            runCatching { operation() }
                .onSuccess { data ->
                    _state.value = _state.value.copy(
                        data = if(data.accessRole != null && data.actorId == _state.value.data.actorId) data else ShopData(),
                        saving = false,
                        fromCache = false,
                        message = successMessage,
                    )
                    onComplete()
                }
                .onFailure { error ->
                    _state.value = _state.value.copy(
                        saving = false,
                        data = if(error is com.iraniteashop.mobile.network.ShopApiException && error.statusCode in listOf(401,403)) ShopData() else _state.value.data,
                        message = error.userMessage("Could not save changes"),
                    )
                }
        }
    }

    private fun Throwable.userMessage(fallback: String): String =
        message?.takeIf { it.isNotBlank() } ?: fallback
}
