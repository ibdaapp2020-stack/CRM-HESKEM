import assert from "node:assert/strict";
import test from "node:test";
import { fillTemplate } from "../src/features/documents/variables";

test("known client fields replace tokens", () => {
  const text = fillTemplate("שלום {{clientName}} מ{{businessName}}", {
    clientName: "דנה",
    businessName: "איבדא",
  });
  assert.equal(text, "שלום דנה מאיבדא");
});

test("missing payment link stays visible", () => {
  const text = fillTemplate("תשלום: {{payLink}}", {});
  assert.equal(text, "תשלום: {{payLink}}");
});
