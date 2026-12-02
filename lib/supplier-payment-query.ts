import { sql } from "drizzle-orm";
export function supplierPaymentQuery(input:{id:string;invoiceId:string;amountPaise:number;paymentMode:"cash"|"online";businessDate:string;note:string;recordedBy:string}){
  const {id,invoiceId,amountPaise,paymentMode,businessDate,note,recordedBy}=input;
  return sql`
    WITH updated AS (
      UPDATE supplier_invoices SET paid_paise=paid_paise+${amountPaise}
      WHERE id=${invoiceId}::uuid AND invoice_date<=${businessDate}::date
      AND amount_paise-paid_paise>=${amountPaise}
      RETURNING id
    )
    INSERT INTO supplier_payments (id,invoice_id,amount_paise,payment_mode,business_date,note,recorded_by)
    SELECT ${id}::uuid,id,${amountPaise},${paymentMode},${businessDate}::date,${note},${recordedBy} FROM updated
  `;
}
