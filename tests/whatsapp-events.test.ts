import assert from "node:assert/strict";
import test from "node:test";
import { AUTOMATIONS } from "../src/features/inbox/whatsapp/catalog";
import { mapGreenStatus, parseGreenWebhook } from "../src/features/inbox/whatsapp/events";
import { forwardedMessageId } from "../src/features/inbox/whatsapp/green-api";
import { jerusalemDateTime } from "../src/features/inbox/whatsapp/time";

test("GREEN status values map to stored delivery states", () => {
  assert.equal(mapGreenStatus("pending"), "sent");
  assert.equal(mapGreenStatus("delivered"), "delivered");
  assert.equal(mapGreenStatus("read"), "read");
  assert.equal(mapGreenStatus("noAccount"), "failed");
  assert.equal(mapGreenStatus(""), "uncertain");
});

test("an API echo is ignored and a phone-sent message is outbound", () => {
  assert.equal(parseGreenWebhook({ typeWebhook: "outgoingAPIMessageReceived", idMessage: "abc" }), null);
  const event = parseGreenWebhook({
    typeWebhook: "outgoingMessageReceived",
    idMessage: "phone-1",
    senderData: { chatId: "972501234567@c.us", senderName: "לקוח" },
    messageData: { typeMessage: "textMessage", textMessageData: { textMessage: "מהטלפון" } },
  });
  assert.equal(event && "direction" in event ? event.direction : "", "outbound");
  assert.equal(event && "body" in event ? event.body : "", "מהטלפון");
});

test("the same status event keeps one id", () => {
  const first = parseGreenWebhook({
    typeWebhook: "outgoingMessageStatus",
    idMessage: "msg-1",
    status: "delivered",
    chatId: "972501234567@c.us",
  });
  const second = parseGreenWebhook({
    typeWebhook: "outgoingMessageStatus",
    idMessage: "msg-1",
    status: "delivered",
    chatId: "972501234567@c.us",
  });
  assert.equal(first && "eventId" in first ? first.eventId : "", second && "eventId" in second ? second.eventId : "different");
});

test("a scheduled wall time is stored as Jerusalem time", () => {
  const date = jerusalemDateTime("2026-07-15T09:30");
  const hour = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", hourCycle: "h23" }).format(date);
  assert.equal(hour, "09");
});

test("a forwarded GREEN response needs a provider id", () => {
  assert.equal(forwardedMessageId({ messages: ["BAE123"] }), "BAE123");
  assert.equal(forwardedMessageId({ messages: [{ idMessage: "BAE456" }] }), "BAE456");
  assert.equal(forwardedMessageId({}), "");
});

test("new automations stay off until a setting enables them", () => {
  assert.equal(AUTOMATIONS.length, 11);
  assert.equal(AUTOMATIONS.some((item) => "enabled" in item), false);
});
