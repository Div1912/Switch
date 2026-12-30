// What counts as a name@switch ID, a wrong one and a look-alike (node:test, no network).
import assert from "node:assert/strict";
import { test } from "node:test";
import { Keypair } from "@stellar/stellar-sdk";
import { lookalikes, readRecipient, type Named } from "../sdk/names";

const id = (name: string): Named => ({ name, owner: Keypair.random().publicKey(), label: name });

test("a typed recipient is an address, an ID to look up, or refused with a reason", () => {
  const g = Keypair.random().publicKey();
  assert.deepEqual(readRecipient(` ${g} `), { kind: "address", address: g });
  assert.deepEqual(readRecipient("Priya@switch"), { kind: "name", name: "priya" });
  assert.deepEqual(readRecipient(""), { kind: "empty" });
  const wrong = `${g.slice(0, -1)}${g.endsWith("A") ? "B" : "A"}`;
  for (const bad of [wrong, g.slice(0, 50), "pr\u0456ya@switch", "priya@bank", "p"]) assert.equal(readRecipient(bad).kind, "bad", bad); // the third has a Cyrillic letter
});

test("IDs that look almost the same are pointed out, others are not", () => {
  const all = ["rahul", "rahu1", "rahull", "rnahesh", "mahesh", "priya", "ra.hul"].map(id);
  assert.deepEqual(lookalikes("rahul", all).map((n) => n.name).sort(), ["ra.hul", "rahu1", "rahull"]);
  assert.deepEqual(lookalikes("mahesh", all).map((n) => n.name), ["rnahesh"]);
  assert.deepEqual(lookalikes("priya", all), []);
});
