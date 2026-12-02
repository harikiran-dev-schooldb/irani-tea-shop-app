package com.iraniteashop.mobile.ui

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.iraniteashop.mobile.BuildConfig
import com.iraniteashop.mobile.model.NativeReceipt
import com.iraniteashop.mobile.network.ShopApiClient
import org.json.JSONObject
import java.text.NumberFormat
import java.time.YearMonth
import java.time.ZoneId
import java.util.Locale

private fun rupees(n:Double)=NumberFormat.getCurrencyInstance(Locale("en","IN")).format(n)
private fun JSONObject.rows(key:String):List<JSONObject> = optJSONArray(key)?.let { a -> (0 until a.length()).mapNotNull { a.optJSONObject(it) } } ?: emptyList()
private data class Detail(val title:String,val description:String)

@Composable
fun NativeBusinessScreen(role:String,dashboard:Boolean=false){
 val context=LocalContext.current
 val api=remember { ShopApiClient() }
 val current=YearMonth.now(ZoneId.of("Asia/Kolkata"))
 val options=if(dashboard) listOf("Monthly") else if(role=="owner") listOf("Monthly","Annual","Finance","Staff","Refunds") else listOf("Monthly","Annual")
 var chosen by remember(role,dashboard) { mutableStateOf(options.first()) }
 val section=if(chosen in options) chosen else options.first()
 var month by remember { mutableStateOf(current) }
 var refresh by remember { mutableIntStateOf(0) }
 var result by remember { mutableStateOf<JSONObject?>(null) }
 var error by remember { mutableStateOf<String?>(null) }
 var loading by remember { mutableStateOf(true) }
 LaunchedEffect(section,month,refresh,role){
   loading=true;result=null;error=null
   val path=when(section){"Monthly"->"month?month=$month";"Annual"->"analytics?year=${month.year}";"Finance"->"finance?month=$month";"Staff"->"staff?month=$month";else->"refunds?month=$month"}
   try{result=api.report("api/shop/$path")}catch(e:kotlinx.coroutines.CancellationException){throw e}catch(e:Exception){error=e.message?:"Report unavailable."}finally{loading=false}
 }
 val report=result
 val details=mutableListOf<Detail>()
 if(report!=null) when(section){
 "Monthly"->{
   val entries=report.rows("transactions")
   val sales=entries.filter{it.optString("type")=="sale"}
   val cash=sales.filter{it.optString("paymentMode")!="online"}.sumOf{it.optLong("amount")}
   val upi=sales.filter{it.optString("paymentMode")=="online"}.sumOf{it.optLong("amount")}
   val expenses=entries.filter{it.optString("type")=="expense"}.sumOf{it.optLong("amount")}
   details+=listOf(Detail("Net sales",rupees((cash+upi).toDouble())),Detail("Cash / UPI",rupees(cash.toDouble())+" / "+rupees(upi.toDouble())),Detail("Expenses",rupees(expenses.toDouble())),Detail("Recorded net",rupees((cash+upi-expenses).toDouble())),Detail("Cash balance",rupees((cash-expenses).toDouble())),Detail("Refunds",rupees(-sales.filter{it.optLong("amount")<0}.sumOf{it.optLong("amount")}.toDouble())))
   entries.groupBy { runCatching { java.time.Instant.parse(it.getString("createdAt")).atZone(ZoneId.of("Asia/Kolkata")).toLocalDate().toString() }.getOrDefault("Unknown date") }.toSortedMap(compareByDescending{it}).forEach{(date,rows)->details+=Detail(date,"Net sales "+rupees(rows.filter{it.optString("type")=="sale"}.sumOf{it.optLong("amount")}.toDouble())+" · Expenses "+rupees(rows.filter{it.optString("type")=="expense"}.sumOf{it.optLong("amount")}.toDouble()))}
 }
 "Annual"->{
   val months=report.rows("months")
   details+=Detail("Annual net sales",rupees(months.sumOf{it.optDouble("sales",0.0)}))
   months.forEach{m->details+=Detail(m.optString("month"),"Net sales "+rupees(m.optDouble("sales",0.0))+" · Expenses "+rupees(m.optDouble("expenses",0.0)))}
   report.rows("forecast").forEach{m->details+=Detail(m.optString("name"),"Stock ${m.optDouble("stock",0.0)} ${m.optString("unit")} · Suggested reorder ${m.optDouble("suggested",0.0)}")}
 }
 "Finance"->{
   val capital=report.rows("capital");val invoices=report.rows("invoices");val payments=report.rows("payments")
   details+=Detail("Investments",rupees(capital.filter{it.optString("kind")=="investment"}.sumOf{it.optLong("amountPaise")}/100.0))
   details+=Detail("Withdrawals",rupees(capital.filter{it.optString("kind")=="withdrawal"}.sumOf{it.optLong("amountPaise")}/100.0))
   details+=Detail("Supplier payments",rupees(payments.sumOf{it.optLong("amountPaise")}/100.0))
   details+=Detail("Current outstanding",rupees(invoices.sumOf{it.optLong("amountPaise")-it.optLong("paidPaise")}/100.0))
   invoices.forEach{details+=Detail(it.optString("supplier"),"Due "+rupees((it.optLong("amountPaise")-it.optLong("paidPaise"))/100.0))}
 }
 "Staff"->{
   val profiles=report.rows("profiles");val payroll=report.rows("payroll");val attendance=report.rows("attendance")
   details+=Detail("Active staff",profiles.count{it.optBoolean("active")}.toString())
   details+=Detail("On duty",attendance.count{it.isNull("checkOut")}.toString())
   details+=Detail("Salary payments",rupees(payroll.filter{it.optString("kind")=="salary"}.sumOf{it.optLong("amountPaise")}/100.0))
   details+=Detail("Advances",rupees(payroll.filter{it.optString("kind")=="advance"}.sumOf{it.optLong("amountPaise")}/100.0))
   profiles.forEach{details+=Detail(it.optString("name"),it.optString("role")+" · "+it.optString("shiftStart")+"–"+it.optString("shiftEnd"))}
 }
 "Refunds"->{
   val refunds=report.rows("refunds")
   details+=Detail("Total refunds",rupees(refunds.sumOf{it.optLong("amount")}.toDouble()))
   refunds.forEach{details+=Detail("Receipt #"+it.optInt("orderNo"),rupees(it.optDouble("amount",0.0))+" · "+it.optString("paymentMode")+" · "+it.optString("reason"))}
 }
 }
 LazyColumn(Modifier.fillMaxSize(),contentPadding=PaddingValues(16.dp),verticalArrangement=Arrangement.spacedBy(10.dp)){
 item{Text(if(dashboard)"Monthly dashboard" else "Business reports",style=MaterialTheme.typography.headlineSmall,fontWeight=FontWeight.Bold)}
 if(!dashboard)item{Column(verticalArrangement=Arrangement.spacedBy(6.dp)){options.chunked(2).forEach{pair->Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){pair.forEach{label->FilterChip(selected=section==label,onClick={chosen=label;result=null;loading=true},label={Text(label)})}}}}}
 item{Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){OutlinedButton(onClick={month=if(section=="Annual")month.minusYears(1)else month.minusMonths(1);result=null;loading=true}){Text("Previous")};Text(if(section=="Annual")month.year.toString()else month.toString(),modifier=Modifier.padding(top=12.dp));OutlinedButton(enabled=if(section=="Annual")month.year<current.year else month<current,onClick={month=if(section=="Annual")month.plusYears(1)else month.plusMonths(1);result=null;loading=true}){Text("Next")}}}
 item{OutlinedButton(onClick={refresh++;result=null;loading=true}){Text("Refresh")}}
 if(loading)item{CircularProgressIndicator()}
 error?.let{item{Text(it,color=MaterialTheme.colorScheme.error)}}
 if(!loading&&error==null)items(details){detail->Card(Modifier.fillMaxWidth()){Column(Modifier.padding(16.dp)){Text(detail.title,style=MaterialTheme.typography.labelLarge);Text(detail.description,style=MaterialTheme.typography.titleMedium)}}}
 if(section in listOf("Finance","Staff","Refunds")) item{
 Text("Read-only native overview. Create or change records in the secure web workspace.")
 Button(onClick={val view=section.lowercase(Locale.ROOT);context.startActivity(Intent(Intent.ACTION_VIEW,Uri.parse(BuildConfig.API_BASE_URL+"?view="+view)))}){Text("Open web management")}
 }
 item{Text("Live server data · IST. Net sales include recorded refunds. Capital and payroll are separate from operating cash flow.",style=MaterialTheme.typography.bodySmall)}
 }
}

@Composable
fun NativeReceiptDialog(receipt:NativeReceipt,onClose:()->Unit){
 val context=LocalContext.current
 val text=buildString { append("Irani Tea · Receipt #${receipt.orderNo}\n");receipt.items.forEach{append("${it.name} × ${it.quantity} · ${rupees(it.price.toDouble()*it.quantity)}\n")};append("Total: ${rupees(receipt.total.toDouble())}\nPaid: ${receipt.paymentMode}\n") }
 AlertDialog(onDismissRequest=onClose,title={Text("Confirmed receipt #${receipt.orderNo}")},text={Text(text)},confirmButton={TextButton(onClick={context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,text),"Share receipt"))}){Text("Share")}},dismissButton={TextButton(onClick=onClose){Text("Close")}})
}
