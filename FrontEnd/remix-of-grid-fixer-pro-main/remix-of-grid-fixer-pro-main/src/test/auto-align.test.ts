import { expect, test } from "vitest";
import { autoAlignGrid, GridData } from "../utils/auto-align";

test("autoAlignGrid doesn't crash", () => {
  const data: GridData = autoAlignGrid(new ImageData(10, 10));
  expect(data.corners).toHaveLength(4);
});
