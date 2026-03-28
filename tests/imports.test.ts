import { describe, test, expect } from "bun:test";
import { transformImports, hasRadixImports } from "../src/transforms/imports";

describe("transformImports", () => {
  test("transforms scoped @radix-ui/react-dialog import", () => {
    const input = `import * as DialogPrimitive from "@radix-ui/react-dialog"`;
    const result = transformImports(input, "dialog.tsx");

    expect(result.transformed).toBe(
      `import * as DialogPrimitive from "@base-ui-components/react/dialog"`
    );
    expect(result.changes).toHaveLength(1);
    expect(result.changes[0]).toContain("@radix-ui/react-dialog");
    expect(result.changes[0]).toContain("@base-ui-components/react/dialog");
  });

  test("transforms scoped @radix-ui/react-popover import", () => {
    const input = `import * as PopoverPrimitive from "@radix-ui/react-popover"`;
    const result = transformImports(input, "popover.tsx");

    expect(result.transformed).toBe(
      `import * as PopoverPrimitive from "@base-ui-components/react/popover"`
    );
    expect(result.changes).toHaveLength(1);
  });

  test("transforms named import from @radix-ui/react-*", () => {
    const input = `import { Root, Trigger, Content } from "@radix-ui/react-tooltip"`;
    const result = transformImports(input, "tooltip.tsx");

    expect(result.transformed).toBe(
      `import { Root, Trigger, Content } from "@base-ui-components/react/tooltip"`
    );
    expect(result.changes).toHaveLength(1);
  });

  test("transforms multiple scoped Radix imports in the same file", () => {
    const input = [
      `import * as DialogPrimitive from "@radix-ui/react-dialog"`,
      `import * as TooltipPrimitive from "@radix-ui/react-tooltip"`,
      `import { useState } from "react"`,
    ].join("\n");

    const result = transformImports(input, "mixed.tsx");

    expect(result.transformed).toContain(
      `from "@base-ui-components/react/dialog"`
    );
    expect(result.transformed).toContain(
      `from "@base-ui-components/react/tooltip"`
    );
    expect(result.transformed).toContain(`from "react"`);
    expect(result.changes).toHaveLength(2);
  });

  test("transforms bundle radix-ui import with alias", () => {
    const input = `import { Dialog as DialogPrimitive } from "radix-ui"`;
    const result = transformImports(input, "dialog.tsx");

    expect(result.transformed).toContain(
      `import * as DialogPrimitive from "@base-ui-components/react/dialog"`
    );
    expect(result.changes).toHaveLength(1);
  });

  test("transforms bundle radix-ui import without alias", () => {
    const input = `import { Checkbox } from "radix-ui"`;
    const result = transformImports(input, "checkbox.tsx");

    expect(result.transformed).toContain(
      `import * as Checkbox from "@base-ui-components/react/checkbox"`
    );
    expect(result.changes).toHaveLength(1);
  });

  test("handles bundle radix-ui import with multiple components", () => {
    const input = `import { Dialog as DialogPrimitive, Tooltip as TooltipPrimitive } from "radix-ui"`;
    const result = transformImports(input, "components.tsx");

    expect(result.transformed).toContain(
      `import * as DialogPrimitive from "@base-ui-components/react/dialog"`
    );
    expect(result.transformed).toContain(
      `import * as TooltipPrimitive from "@base-ui-components/react/tooltip"`
    );
    expect(result.changes).toHaveLength(2);
  });

  test("adds TODO comment for unmapped bundle imports", () => {
    const input = `import { UnknownComponent } from "radix-ui"`;
    const result = transformImports(input, "unknown.tsx");

    expect(result.transformed).toContain("// TODO: Manual migration needed");
    expect(result.changes).toHaveLength(1);
    expect(result.changes[0]).toContain("manual migration needed");
  });

  test("does not modify non-Radix imports", () => {
    const input = `import { useState } from "react"\nimport clsx from "clsx"`;
    const result = transformImports(input, "app.tsx");

    expect(result.transformed).toBe(input);
    expect(result.changes).toHaveLength(0);
  });

  test("handles single-quoted imports", () => {
    const input = `import * as DialogPrimitive from '@radix-ui/react-dialog'`;
    const result = transformImports(input, "dialog.tsx");

    expect(result.transformed).toBe(
      `import * as DialogPrimitive from '@base-ui-components/react/dialog'`
    );
    expect(result.changes).toHaveLength(1);
  });

  test("transforms dropdown-menu (CamelCase to kebab-case lookup)", () => {
    const input = `import { DropdownMenu as DropdownMenuPrimitive } from "radix-ui"`;
    const result = transformImports(input, "dropdown.tsx");

    expect(result.transformed).toContain(
      `import * as DropdownMenuPrimitive from "@base-ui-components/react/menu"`
    );
    expect(result.changes).toHaveLength(1);
  });
});

describe("hasRadixImports", () => {
  test("returns true for @radix-ui scoped imports", () => {
    expect(
      hasRadixImports(`import * as X from "@radix-ui/react-dialog"`)
    ).toBe(true);
  });

  test("returns true for radix-ui bundle imports", () => {
    expect(hasRadixImports(`import { Dialog } from "radix-ui"`)).toBe(true);
  });

  test("returns false for non-Radix imports", () => {
    expect(hasRadixImports(`import { useState } from "react"`)).toBe(false);
  });

  test("returns false for empty content", () => {
    expect(hasRadixImports("")).toBe(false);
  });

  test("returns true when Radix import is mixed with other imports", () => {
    const content = [
      `import { useState } from "react"`,
      `import * as Dialog from "@radix-ui/react-dialog"`,
      `import clsx from "clsx"`,
    ].join("\n");
    expect(hasRadixImports(content)).toBe(true);
  });
});
