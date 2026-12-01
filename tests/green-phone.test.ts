import assert from "node:assert/strict";
import test from "node:test";
import { toInternationalPhone, toWhatsAppChatId } from "../src/features/inbox/whatsapp/phone";

test("local Israeli numbers become international digits", () => {
  assert.equal(toInternationalPhone("050-123-4567"), "972501234567");
  assert.equal(toInternationalPhone("+972 50 123 4567"), "972501234567");
  assert.equal(toInternationalPhone("00972501234567"), "972501234567");
  assert.equal(toWhatsAppChatId("0501234567"), "972501234567@c.us");
});

test("a short number is rejected", () => {
  assert.throws(() => toInternationalPhone("12345"), /בינלאומי/);
});
