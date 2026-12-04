import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";

// Node 22.13+; remove only Next's server-only marker for this local unit test.
// No live credentials, database, emails, or HTTP calls.
const source=(await readFile(new URL("../src/lib/trial/commercial-preview-receipt.ts",import.meta.url),"utf8")).replace(/^import "server-only";\s*/,"");
const js=stripTypeScriptTypes(source);
const {issuePreviewReceipt,verifyPreviewReceipt,receiptMatchesEmail,receiptCookieOptions}=await import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
process.env.VERCEL_ENV="preview";
process.env.TEAM_SESSION_SECRET="synthetic-key-no-real-credentials";
process.env.VERCEL_URL="qa.example.invalid";
const now=1800000000000;
const c={email:"qa@example.invalid",plan:"scale",intent:"scale",lang:"en"};
const token=issuePreviewReceipt(c,now);
const receipt=verifyPreviewReceipt(token,now);
test("valid signature and plan",()=>{assert.ok(receipt);assert.equal(receipt.plan,"scale")});
test("email normalized",()=>assert.ok(receiptMatchesEmail(receipt," QA@EXAMPLE.INVALID ")));
test("other email denied",()=>assert.equal(receiptMatchesEmail(receipt,"other@example.invalid"),false));
test("no plaintext email",()=>assert.ok(!Buffer.from(token.split(".")[0],"base64url").toString().includes(c.email)));
test("different nonce on repeated issuance",()=>assert.notEqual(token,issuePreviewReceipt(c,now)));
test("expired receipt denied",()=>assert.equal(verifyPreviewReceipt(token,now+1800000),null));
test("future receipt denied",()=>assert.equal(verifyPreviewReceipt(token,now-1000),null));
test("tampered signature denied",()=>assert.equal(verifyPreviewReceipt(token.slice(0,-1)+(token.endsWith("A")?"B":"A"),now),null));
test("tampered plan denied",()=>{const [body,sig]=token.split(".");const p=JSON.parse(Buffer.from(body,"base64url"));p.plan="growth";assert.equal(verifyPreviewReceipt(Buffer.from(JSON.stringify(p)).toString("base64url")+"."+sig,now),null)});
test("missing and oversized denied",()=>{assert.equal(verifyPreviewReceipt(undefined,now),null);assert.equal(verifyPreviewReceipt("x".repeat(1025),now),null)});
test("cross deployment denied",()=>{process.env.VERCEL_URL="other.example.invalid";assert.equal(verifyPreviewReceipt(token,now),null);process.env.VERCEL_URL="qa.example.invalid"});
test("production cannot issue or verify",()=>{process.env.VERCEL_ENV="production";assert.equal(issuePreviewReceipt(c,now),null);assert.equal(verifyPreviewReceipt(token,now),null);process.env.VERCEL_ENV="preview"});
test("no secret fails closed",()=>{delete process.env.TEAM_SESSION_SECRET;delete process.env.SUPABASE_SERVICE_ROLE_KEY;assert.equal(issuePreviewReceipt(c,now),null);assert.equal(verifyPreviewReceipt(token,now),null)});
test("cookie security",()=>{assert.equal(receiptCookieOptions.httpOnly,true);assert.equal(receiptCookieOptions.secure,true);assert.equal(receiptCookieOptions.sameSite,"strict");assert.equal(receiptCookieOptions.path,"/api/wizard/commercial-draft")});
