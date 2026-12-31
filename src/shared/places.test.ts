import { test } from "node:test";
import assert from "node:assert/strict";
import { photonUrl, readPlaces } from "./places.ts";

const at = { coordinates: [-9.1459, 38.7071] as [number, number] };
const market = {
  osm_key: "amenity", osm_value: "food_court", name: "Time Out Market", street: "Praça Dom Luís I", housenumber: "49",
  postcode: "1200-479", city: "Lisbon", country: "Portugal",
};
const place = {
  name: "Time Out Market", address: "Praça Dom Luís I 49, 1200-479 Lisbon, Portugal",
  display_name: "Time Out Market, Praça Dom Luís I 49, 1200-479 Lisbon, Portugal", lat: 38.7071, lng: -9.1459, icon: "utensils",
};

test("both services read the same", () => {
  assert.deepEqual(readPlaces({ features: [{ geometry: at, properties: market }] }), [place]);
  assert.deepEqual(readPlaces({ features: [{ geometry: at, properties: { geocoding: market } }] }), [place]);
});

test("a house without a name goes by its street, and entries without a spot or a name are left out", () => {
  const { name: _, ...house } = market;
  assert.equal(readPlaces({ features: [{ geometry: at, properties: house }] })[0]?.name, "Praça Dom Luís I 49");
  assert.equal(readPlaces({ features: [{ geometry: at, properties: { ...market, name: "" } }] })[0]?.name, "Praça Dom Luís I 49");
  assert.deepEqual(readPlaces({ features: [{ properties: market }, { geometry: at, properties: {} }, { geometry: at }] }), []);
  assert.deepEqual(readPlaces({}), []);
});

test("the same place twice shows once", () => {
  assert.equal(readPlaces({ features: [{ geometry: at, properties: market }, { geometry: at, properties: market }] }).length, 1);
});

test("what was typed is escaped, and the spot is rounded to about a kilometre", () => {
  const url = new URL(photonUrl("fish & chips", { lat: 38.72234, lng: -9.13931 }));
  assert.equal(url.searchParams.get("q"), "fish & chips");
  assert.equal(url.searchParams.get("lat"), "38.72");
  assert.equal(url.searchParams.get("lon"), "-9.14");
});
