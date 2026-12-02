package com.iraniteashop.mobile.network

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.assertNull
import org.junit.Test

class ShopJsonTest {
    @Test
    fun parsesShopPayload() {
        val payload = """
            {
              "menu": [{
                "id": "tea",
                "name": "Irani Tea",
                "category": "Tea",
                "price": 15,
                "isAvailable": true,
                "stockQty": 12,
                "lowStockThreshold": 10
              }],
              "orders": [{
                "id": "order-1",
                "orderNo": 101,
                "customer": "Walk-in",
                "itemCount": 2,
                "total": 30,
                "status": "preparing",
                "createdAt": "2026-10-16T04:00:00.000Z"
              }],
              "orderItems": [],
              "transactions": [],
              "closings": []
            }
        """.trimIndent()

        val data = ShopJson.parse(payload)

        assertEquals("Irani Tea", data.menu.single().name)
        assertEquals(15, data.menu.single().price)
        assertEquals(101, data.orders.single().orderNo)
        assertFalse(data.menu.single().stockQty <= data.menu.single().lowStockThreshold)
    }
    @Test
    fun parsesVerifiedRoleAndRefundMetadata() {
        val data = ShopJson.parse("""{"accessRole":"owner","actorId":"user_test","orders":[{"id":"order-1","orderNo":101,"total":30,"refunded":true,"protectedReceipt":true}],"transactions":[{"id":"tx-1","type":"sale","amount":-30,"paymentMode":"cash","orderId":"order-1"}]}""")
        assertEquals("owner",data.accessRole)
        assertEquals("user_test",data.actorId)
        assertTrue(data.orders.single().refunded)
        assertTrue(data.orders.single().protectedReceipt)
        assertEquals(-30,data.transactions.single().amount)
        assertEquals("order-1",data.transactions.single().orderId)
        assertNull(ShopJson.parse("""{"accessRole":"unknown"}""").accessRole)
        assertNull(ShopJson.parse("{}").actorId)
    }
}
