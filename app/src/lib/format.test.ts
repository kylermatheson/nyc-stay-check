import { expect, it } from "vitest";
import { titleCase } from "./format";

it.each([
  ["Higher reported activity", "Higher Reported Activity"],
  ["data details", "Data Details"],
  ["All 82 call types in the filter", "All 82 Call Types in the Filter"],
  ["violent-call filter", "Violent-Call Filter"],
  ["of mice and men", "Of Mice and Men"],
])("titleCase(%s) is %s", (input, want) => {
  expect(titleCase(input)).toBe(want);
});
