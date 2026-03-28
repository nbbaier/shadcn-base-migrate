import { describe, test, expect } from "bun:test";
import {
  transformCssSelectors,
  countDataAttributeUsage,
} from "../src/transforms/css";

describe("transformCssSelectors - CSS files", () => {
  test("transforms data-[state=open] to data-[open] in CSS", () => {
    const input = `.dialog-content[data-state="open"] { opacity: 1; }`;
    const result = transformCssSelectors(input, "styles.css");

    expect(result.transformed).toBe(
      `.dialog-content[data-open] { opacity: 1; }`
    );
    expect(result.changes.length).toBeGreaterThan(0);
  });

  test("transforms data-[state=closed] to :not([data-open]) in CSS", () => {
    const input = `.dialog-content[data-state="closed"] { opacity: 0; }`;
    const result = transformCssSelectors(input, "styles.css");

    expect(result.transformed).toBe(
      `.dialog-content:not([data-open]) { opacity: 0; }`
    );
  });

  test("transforms data-[state=checked] to data-[checked] in CSS", () => {
    const input = `.checkbox[data-state="checked"] { background: blue; }`;
    const result = transformCssSelectors(input, "styles.css");

    expect(result.transformed).toBe(
      `.checkbox[data-checked] { background: blue; }`
    );
  });

  test("transforms multiple selectors in the same CSS file", () => {
    const input = [
      `.trigger[data-state="open"] { color: red; }`,
      `.trigger[data-state="closed"] { color: blue; }`,
      `.checkbox[data-state="checked"]::after { content: "✓"; }`,
    ].join("\n");

    const result = transformCssSelectors(input, "components.css");

    expect(result.transformed).toContain("[data-open]");
    expect(result.transformed).toContain(":not([data-open])");
    expect(result.transformed).toContain("[data-checked]");
    expect(result.transformed).not.toContain('data-state="open"');
    expect(result.transformed).not.toContain('data-state="closed"');
    expect(result.transformed).not.toContain('data-state="checked"');
  });

  test("does not modify unrelated CSS selectors", () => {
    const input = `.button:hover { color: red; }\n.active { font-weight: bold; }`;
    const result = transformCssSelectors(input, "base.css");

    expect(result.transformed).toBe(input);
    expect(result.changes).toHaveLength(0);
  });

  test("warns about bare [data-state] selectors", () => {
    const input = `[data-state] { transition: all 0.2s; }`;
    const result = transformCssSelectors(input, "global.css");

    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.warnings[0]).toContain("manual review");
  });
});

describe("transformCssSelectors - Tailwind classes", () => {
  test("transforms data-[state=open] to data-[open] in TSX", () => {
    const input = `<div className="data-[state=open]:animate-in">`;
    const result = transformCssSelectors(input, "component.tsx");

    expect(result.transformed).toBe(
      `<div className="data-[open]:animate-in">`
    );
    expect(result.changes.length).toBeGreaterThan(0);
  });

  test("transforms data-[state=closed] in Tailwind classes", () => {
    const input = `<div className="data-[state=closed]:animate-out data-[state=closed]:fade-out-0">`;
    const result = transformCssSelectors(input, "component.tsx");

    expect(result.transformed).toBe(
      `<div className="data-[closed]:animate-out data-[closed]:fade-out-0">`
    );
  });

  test("transforms data-[state=checked] in Tailwind classes", () => {
    const input = `<div className="data-[state=checked]:bg-primary">`;
    const result = transformCssSelectors(input, "checkbox.tsx");

    expect(result.transformed).toBe(
      `<div className="data-[checked]:bg-primary">`
    );
  });

  test("transforms data-[state=on] to data-[pressed] in Tailwind", () => {
    const input = `<button className="data-[state=on]:bg-accent">`;
    const result = transformCssSelectors(input, "toggle.tsx");

    expect(result.transformed).toBe(
      `<button className="data-[pressed]:bg-accent">`
    );
  });

  test("handles multiple Tailwind variants in one className", () => {
    const input = `<div className="data-[state=open]:animate-in data-[state=checked]:bg-primary other-class">`;
    const result = transformCssSelectors(input, "mixed.tsx");

    expect(result.transformed).toContain("data-[open]:animate-in");
    expect(result.transformed).toContain("data-[checked]:bg-primary");
    expect(result.transformed).toContain("other-class");
    expect(result.transformed).not.toContain("data-[state=open]");
    expect(result.transformed).not.toContain("data-[state=checked]");
  });

  test("does not modify TSX without data-[state=...] classes", () => {
    const input = `<div className="flex items-center gap-2">`;
    const result = transformCssSelectors(input, "plain.tsx");

    expect(result.transformed).toBe(input);
    expect(result.changes).toHaveLength(0);
  });
});

describe("countDataAttributeUsage", () => {
  test("counts CSS data attribute selectors", () => {
    const input = [
      `.trigger[data-state="open"] { color: red; }`,
      `.other { color: blue; }`,
      `.checkbox[data-state="checked"] { bg: green; }`,
    ].join("\n");

    const result = countDataAttributeUsage(input, "styles.css");
    expect(result.cssCount).toBe(2);
    expect(result.lines).toEqual([1, 3]);
  });

  test("counts Tailwind data attribute variants", () => {
    const input = [
      `<div className="data-[state=open]:animate-in">`,
      `<span>no selectors here</span>`,
      `<div className="data-[state=checked]:bg-primary">`,
    ].join("\n");

    const result = countDataAttributeUsage(input, "component.tsx");
    expect(result.tailwindCount).toBe(2);
    expect(result.lines).toEqual([1, 3]);
  });

  test("returns zero counts for clean content", () => {
    const input = `<div className="flex gap-2">hello</div>`;
    const result = countDataAttributeUsage(input, "clean.tsx");

    expect(result.cssCount).toBe(0);
    expect(result.tailwindCount).toBe(0);
    expect(result.lines).toEqual([]);
  });
});
