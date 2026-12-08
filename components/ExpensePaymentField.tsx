"use client";
import {Banknote,Smartphone} from "lucide-react";
import type {PaymentMode} from "@/lib/shop-data";
export default function ExpensePaymentField({initial,disabled=false}:{initial?:PaymentMode;disabled?:boolean}){
 return <fieldset className="expense-payment-field" disabled={disabled}><legend>Paid using *</legend><div className="expense-payment-options">
 <label><input type="radio" name="paymentMode" value="cash" defaultChecked={initial==="cash"} required/><Banknote size={22}/><span><strong>Cash</strong><small>Deduct from cash drawer</small></span></label>
 <label><input type="radio" name="paymentMode" value="online" defaultChecked={initial==="online"} required/><Smartphone size={22}/><span><strong>Online</strong><small>UPI / bank / card</small></span></label>
 </div><p>Record how the expense was already paid; this does not initiate a payment.</p></fieldset>;
}
