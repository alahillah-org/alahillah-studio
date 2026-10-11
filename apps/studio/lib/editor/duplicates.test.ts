import { describe, expect, it } from "vitest";
import type { ComponentData } from "../bilingual";
import { duplicateSources } from "./duplicates";

const slots = (type: string) => (type === "Columns" ? ["left"] : []);
const hero = (id: string, title = "Hi"): ComponentData => ({ type: "Hero", props: { id, title } });

describe("duplicateSources (code review P1-09 M1)", () => {
  it("pairs a copy with the section it was made from", () => {
    const before = [hero("a", "One"), hero("b", "Two")];
    const after = [hero("a", "One"), hero("b", "Two"), hero("c", "Two")];
    expect(duplicateSources(before, after, slots)).toEqual(new Map([["c", "b"]]));
  });

  it("pairs slot children of a copied section by position", () => {
    const columns = (id: string, child: string): ComponentData => ({
      type: "Columns",
      props: { id, left: [hero(child, "Inner")] },
    });
    const sources = duplicateSources(
      [columns("x", "x1")],
      [columns("x", "x1"), columns("y", "y1")],
      slots,
    );
    expect(sources).toEqual(
      new Map([
        ["y", "x"],
        ["y1", "x1"],
      ]),
    );
  });

  it("uses Puck's source index when two sections look the same (re-review m-new-1)", () => {
    const before = [hero("a", "Same"), hero("b", "Same")];
    const after = [hero("a", "Same"), hero("b", "Same"), hero("c", "Same")];
    expect(
      duplicateSources(before, after, slots, { sourceZone: "root:default-zone", sourceIndex: 1 }),
    ).toEqual(new Map([["c", "b"]]));
    // In a slot: "<parent id>:<slot>".
    const columns = (children: ComponentData[]): ComponentData[] => [
      { type: "Columns", props: { id: "x", left: children } },
    ];
    expect(
      duplicateSources(
        columns([hero("p", "Same"), hero("q", "Same")]),
        columns([hero("p", "Same"), hero("q", "Same"), hero("r", "Same")]),
        slots,
        { sourceZone: "x:left", sourceIndex: 1 },
      ),
    ).toEqual(new Map([["r", "q"]]));
  });

  it("leaves a fresh insert unpaired (it differs from every existing section)", () => {
    expect(
      duplicateSources([hero("a", "One")], [hero("a", "One"), hero("n", "New")], slots),
    ).toEqual(new Map());
  });
});
