import { test } from "node:test";
import assert from "node:assert/strict";
import { sameName } from "./names.ts";

test("a title about the same place matches, accents and small words aside", () => {
  assert.equal(sameName("Belém Tower", "Belem Tower"), true);
  assert.equal(sameName("Time Out Market", "Time Out Market Lisboa"), true);
  assert.equal(sameName("Miradouro da Graça", "File:Miradouro da Graca - panoramio (2).jpg"), true);
  assert.equal(sameName("Lello & Irmao Bookstore", "Lello & Irmão"), true);
  assert.equal(sameName("Mosteiro dos Jerónimos, Lisbon", "Mosteiro dos Jerónimos"), true);
});

test("the neighbour next door does not", () => {
  assert.equal(sameName("Belém Tower", "Fort of Bom Sucesso"), false);
  assert.equal(sameName("Miradouro da Graça", "Graça"), false);
  assert.equal(sameName("Time Out Market", "Cais do Sodré railway station"), false);
  assert.equal(sameName("", "Belém Tower"), false);
});
