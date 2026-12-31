import { test } from "node:test";
import assert from "node:assert/strict";
import { fitPrints, PRINT } from "./prints.ts";

const at = (id: number, x: number, y: number) => ({ id, x, y });
const fit = (...args: Parameters<typeof fitPrints>) => [...fitPrints(...args)];

test("photos far apart all stand straight above their spots", () => {
  assert.deepEqual(fit([at(1, 0, 0), at(2, 200, 0), at(3, 0, 200)]), [[1, 0], [2, 0], [3, 0]]);
});

test("of two in the same spot the first one shows", () => {
  assert.deepEqual(fit([at(2, 100, 100), at(1, 104, 100)]), [[2, 0]]);
});

test("a photo slides aside when its neighbour is close", () => {
  assert.deepEqual(fit([at(1, 100, 100), at(2, 140, 100)]), [[1, 0], [2, 24]]);
});

test("a photo that would hide another place's pin slides off it", () => {
  const pin = at(9, 100, 100 - PRINT.lift - PRINT.height / 2);
  assert.deepEqual(fit([at(1, 100, 100)], [at(1, 100, 100), pin]), []);
  assert.deepEqual(fit([at(1, 100, 100)], [at(1, 100, 100), at(9, 80, pin.y)]), [[1, 24]]);
});

test("a photo stands clear of the whole of a round pin", () => {
  const beside = { ...at(9, 60, 96), round: true };
  assert.deepEqual(fit([at(1, 100, 100)], [at(1, 100, 100), at(9, 60, 96)]), [[1, 0]]);
  assert.deepEqual(fit([at(1, 100, 100)], [at(1, 100, 100), beside]), [[1, 24]]);
});

test("nothing to show", () => {
  assert.deepEqual(fit([]), []);
});
