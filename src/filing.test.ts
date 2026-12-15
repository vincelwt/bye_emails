import { expect, test } from "bun:test";
import { delegated, productMail } from "./filing";
import { ImapWatcher } from "./imap/watcher";

test("Gmail delegation is opt-in and starts at the configured instant", () => {
  const cutoff = "2026-01-02T00:00:00Z";
  const now = Date.parse(cutoff);
  expect(delegated(true, "", now)).toBe(false);
  expect(delegated(false, cutoff, now)).toBe(false);
  expect(delegated(true, cutoff, now-1)).toBe(false);
  expect(delegated(true, cutoff, now)).toBe(true);
  expect(() => delegated(true, "bad")).toThrow();
});

test("customer mail bypasses triage, automated notifications still run", () => {
  const msg = { to: [], from: { name: "", address: "support@elsewhere.org" }, headers: {} };
  const domains = "test.org,other.org";
  expect(productMail({...msg, cc:["a@Test.org"]}, domains)).toBe(true);
  const direct = {...msg, headers:{"delivered-to":"alias@other.org"}};
  expect(productMail(direct, domains)).toBe(true);
  expect(productMail({...msg, cc:["a@othertest.org"]}, domains)).toBe(false);
  expect(productMail({...direct, from:{name:"",address:"no-reply@example.com"}}, domains)).toBe(false);
});

test("exact support aliases leave other recipients on their domains in notifications", () => {
  const aliases = "existing.org, support@example.org, support@legacy.app";
  const msg = { to: [], from: { name: "", address: "customer@example.net" }, headers: {} };
  const addressed = (address: string) => productMail({ ...msg, to: [{ name: "", address }] }, aliases);
  expect(addressed("SUPPORT@example.org")).toBe(true);
  expect(productMail({ ...msg, cc: ["support@legacy.app"] }, aliases)).toBe(true);
  expect(productMail({ ...msg, headers: { "delivered-to": "support@example.org" } }, aliases)).toBe(true);
  expect(addressed("vendor@example.org")).toBe(false);
  expect(addressed("support@legacy.app.example.org")).toBe(false);
  expect(addressed("service@existing.org")).toBe(true);
  expect(productMail({ ...msg, cc: ["support@legacy.app"], from: { name: "", address: "alerts@store.org" } }, aliases)).toBe(false);
});

test("Gmail recommendations are one label update without a move", async () => {
  const labels: string[][] = [];
  const watcher = new ImapWatcher({ processed_label:"handled", mailbox:"INBOX" } as any, {} as any, {} as any);
  Object.assign(watcher, {isGmail:true,client:{
    getMailboxLock:async () => ({release(){}}),
    messageFlagsAdd:async (_id:string, flags:string[], opts:any) => {
      expect(opts).toEqual({uid:true,useLabels:true});
      labels.push(flags);
      return true;
    }
  }});
  await watcher.markProcessed(12,true);
  await watcher.markProcessed(13);
  expect(labels).toEqual([["handled","bye_emails/file"],["handled"]]);
});
