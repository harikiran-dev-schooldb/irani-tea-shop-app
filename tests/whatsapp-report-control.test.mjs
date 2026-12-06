import {test} from "node:test";
import assert from "node:assert/strict";
import {confirmReportRequest,maskRecipient,deliveryLabel} from "../lib/whatsapp-report-control.ts";
test("only explicitly confirmed latest archive may be sent",()=>{assert.equal(confirmReportRequest({date:"2026-12-05",confirmed:true},"2026-12-05"),true);for(const value of [null,[],{}, {date:"2026-12-04",confirmed:true},{date:"2026-12-05",confirmed:"true"},{date:"2026-12-05",confirmed:false}])assert.equal(confirmReportRequest(value,"2026-12-05"),false);assert.equal(confirmReportRequest({date:"2026-12-05",confirmed:true},null),false);});
test("mask recipient and avoid claiming provider acceptance is delivery",()=>{assert.equal(maskRecipient("911234567890"),"••••••7890");assert.match(deliveryLabel("accepted"),/delivery not confirmed/);assert.match(deliveryLabel("unknown"),/do not resend/);});
