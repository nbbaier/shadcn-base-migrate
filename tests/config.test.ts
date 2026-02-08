import { describe, test, expect } from "bun:test";
import path from "path";
import { isRadixStyle, getComponentsDir, getBaseStyle } from "../src/config";
import type { ShadcnConfig } from "../src/config";
import { detectRadixImports } from "../src/utils/shadcn";

function makeConfig(overrides: Partial<ShadcnConfig> = {}): ShadcnConfig {
  return {
    $schema: "https://ui.shadcn.com/schema.json",
    style: "new-york",
    rsc: true,
    tsx: true,
    tailwind: {
      config: "tailwind.config.ts",
      css: "app/globals.css",
      baseColor: "neutral",
      cssVariables: true,
    },
    aliases: {
      components: "@/components",
      utils: "@/lib/utils",
      ui: "@/components/ui",
    },
    ...overrides,
  };
}

describe("isRadixStyle", () => {
  test("returns true for 'new-york' style", () => {
    expect(isRadixStyle(makeConfig({ style: "new-york" }))).toBe(true);
  });

  test("returns true for 'default' style", () => {
    expect(isRadixStyle(makeConfig({ style: "default" }))).toBe(true);
  });

  test("returns false for style containing 'base'", () => {
    expect(isRadixStyle(makeConfig({ style: "base-ui" }))).toBe(false);
  });

  test("returns false for style 'base' (case insensitive)", () => {
    expect(isRadixStyle(makeConfig({ style: "Base" }))).toBe(false);
  });
});

describe("getComponentsDir", () => {
  test("resolves ui alias from config", () => {
    const config = makeConfig();
    const result = getComponentsDir(config, "/project");

    expect(result).toBe(path.join("/project", "components/ui"));
  });

  test("falls back to components alias + /ui when ui alias is missing", () => {
    const config = makeConfig({
      aliases: {
        components: "@/components",
        utils: "@/lib/utils",
      },
    });
    const result = getComponentsDir(config, "/project");

    expect(result).toBe(path.join("/project", "components/ui"));
  });

  test("strips @/ prefix from aliases", () => {
    const config = makeConfig({
      aliases: {
        components: "@/src/components",
        utils: "@/lib/utils",
        ui: "@/src/components/ui",
      },
    });
    const result = getComponentsDir(config, "/project");

    expect(result).toBe(path.join("/project", "src/components/ui"));
  });
});

describe("getBaseStyle", () => {
  test("maps new-york to new-york", () => {
    expect(getBaseStyle("new-york")).toBe("new-york");
  });

  test("maps default to default", () => {
    expect(getBaseStyle("default")).toBe("default");
  });

  test("returns unknown styles as-is", () => {
    expect(getBaseStyle("custom")).toBe("custom");
  });
});

describe("detectRadixImports", () => {
  test("detects scoped @radix-ui imports", () => {
    const content = `import * as DialogPrimitive from "@radix-ui/react-dialog"`;
    const result = detectRadixImports(content);

    expect(result).toEqual(["@radix-ui/react-dialog"]);
  });

  test("detects multiple scoped @radix-ui imports", () => {
    const content = [
      `import * as DialogPrimitive from "@radix-ui/react-dialog"`,
      `import * as TooltipPrimitive from "@radix-ui/react-tooltip"`,
    ].join("\n");
    const result = detectRadixImports(content);

    expect(result).toEqual([
      "@radix-ui/react-dialog",
      "@radix-ui/react-tooltip",
    ]);
  });

  test("detects radix-ui bundle import", () => {
    const content = `import { Dialog } from "radix-ui"`;
    const result = detectRadixImports(content);

    expect(result).toEqual(["radix-ui"]);
  });

  test("deduplicates imports", () => {
    const content = [
      `import { Root } from "@radix-ui/react-dialog"`,
      `import { Trigger } from "@radix-ui/react-dialog"`,
    ].join("\n");
    const result = detectRadixImports(content);

    expect(result).toEqual(["@radix-ui/react-dialog"]);
  });

  test("returns empty array for non-Radix content", () => {
    const content = `import { useState } from "react"`;
    const result = detectRadixImports(content);

    expect(result).toEqual([]);
  });
});
