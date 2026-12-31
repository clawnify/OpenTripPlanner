import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SEED_POIS } from "./seed.ts";

// An installed app keeps text files only, so a sample photo in a binary file is missing there.
test("every sample photo is a text file that ships with the app", () => {
  const demo = readFileSync("demo/seed.sql", "utf8").match(/\/samples\/[^']+/g) ?? [];
  assert.ok(demo.length > 0);
  for (const image of [...SEED_POIS.map((p) => p.image), ...demo]) {
    assert.match(image, /\.svg$/);
    assert.match(readFileSync(`public${image}`, "utf8"), /^<svg [^>]+><image [^>]*href="data:image\/jpeg;base64,[A-Za-z0-9+/=]+"\/><\/svg>\n$/);
  }
});
