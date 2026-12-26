import { expect, test } from "bun:test";
import { inParallel } from "./run.ts";

test("inParallel keeps the order and the limit", async () => {
  let running = 0;
  let peak = 0;
  const result = await inParallel(
    [30, 5, 20, 1],
    async (delay) => {
      peak = Math.max(peak, ++running);
      await Bun.sleep(delay);
      running--;
      return delay;
    },
    2,
  );
  expect(result).toEqual([30, 5, 20, 1]);
  expect(peak).toBe(2);
});
