import assert from "node:assert/strict";
import { test } from "node:test";
import {
  containsPoint,
  pathArea,
  splitFief,
  splitBorders,
} from "../server/fief-geometry.mjs";
const path = "M0 0H100V80H0Z M20 30H45V50H20Z M130 10H155V30H130Z";
const old = { x: 12, y: 15 },
  next = { x: 80, y: 45 },
  village = { x: 14, y: 65 };
const shape = { id: "p", path, area: 8000 };
const result = splitFief(shape, old, next, [village]);

test("The original concave multipolygon, inner lake, and detached island are measured correctly.", () => {
  assert.equal(pathArea(path), 8000);
  assert.equal(containsPoint(path, 36, 39), false);
  assert.equal(containsPoint(path, 140, 15), true);
  assert.equal(containsPoint(path, 119, 30), false);
  assert.equal(containsPoint(path, 100, 1, false), false);
});
test("The new city, retained fort and protected village lie in their respective fiefs; no water or detached island transfers.", () => {
  assert.ok(containsPoint(result.retained.path, old.x, old.y));
  assert.ok(containsPoint(result.retained.path, village.x, village.y));
  assert.ok(containsPoint(result.created.path, next.x, next.y));
  assert.ok(containsPoint(result.retained.path, 140, 15));
  assert.ok(!containsPoint(result.created.path, 140, 15));
  assert.ok(!containsPoint(result.created.path, 36, 39));
  assert.ok(!containsPoint(result.retained.path, 36, 39));
  assert.ok(Math.abs(result.retained.area + result.created.area - 8000) < 1e-5);
  for (let x = 0.34; x < 156; x += 3.52)
    for (let y = 0.91; y < 82; y += 3.72) {
      const a = containsPoint(result.created.path, x, y),
        b = containsPoint(result.retained.path, x, y);
      assert.equal(Number(a) + Number(b), Number(containsPoint(path, x, y)));
    }
});
test("An outside, lake or duplicate site is rejected.", () => {
  for (const pos of [{ x: 38, y: 44 }, { x: 111, y: 35 }, old, village]) {
    assert.throws(() => splitFief(shape, old, pos, [village]));
  }
});
test("Shared frontiers update all neighboring IDs, leaving the dry lake gap and detached island border intact.", () => {
  const borders = [
    { a: "p", b: "west", path: "M0 0V80" },
    { a: "p", b: "north", path: "M0 0H100" },
    { a: "p", b: "island-nbr", path: "M130 10H155" },
    { a: "a", b: "b", path: "M250 0H300" },
  ];
  const next = splitBorders(borders, "p", "n", result);
  assert.ok(next.some((e) => e.a === "a" && e.b === "b"));
  assert.ok(
    next.some((e) => e.a === "p" && e.b === "west" && e.path === "M0 0V80"),
  );
  assert.ok(next.some((e) => e.a === "island-nbr" && e.b === "p"));
  assert.ok(next.some((e) => e.a === "n" && e.b === "north"));
  assert.ok(next.some((e) => e.a === "north" && e.b === "p"));
  const internal = next.find((e) => e.a === "n" && e.b === "p");
  assert.ok(internal && internal.path.split("M").length === 3);
});
test("A second subdivision of an edited fief preserves coverage and area.", () => {
  const s = splitFief(result.created, next, { x: 92, y: 73 }, []);
  assert.ok(
    Math.abs(s.created.area + s.retained.area - result.created.area) < 1e-5,
  );
  assert.ok(containsPoint(s.retained.path, next.x, next.y));
});
