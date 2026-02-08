import { SourceFile, Node } from "ts-morph";
import { parseSource } from "../utils/ast.js";
import componentMappings from "../../mappings/components.json";

interface ImportTransformResult {
  transformed: string;
  changes: string[];
}

/**
 * Build a map from Radix package names to Base UI import paths.
 */
function buildImportMap(): Map<string, string> {
  const map = new Map<string, string>();
  const components = componentMappings.components as Record<
    string,
    { radix: string; baseui: string }
  >;

  for (const [, component] of Object.entries(components)) {
    map.set(component.radix, component.baseui);
  }

  return map;
}

const importMap = buildImportMap();

/**
 * Transform Radix UI imports to Base UI imports in a source file.
 *
 * Handles:
 * - import * as DialogPrimitive from "@radix-ui/react-dialog"
 *   → import * as DialogPrimitive from "@base-ui-components/react/dialog"
 *
 * - import { Dialog } from "radix-ui"
 *   → import { Dialog } from "@base-ui-components/react/dialog"
 */
export function transformImports(
  content: string,
  filePath: string
): ImportTransformResult {
  const changes: string[] = [];
  let result = content;

  // Pattern 1: Scoped @radix-ui/react-* imports
  // e.g., import * as DialogPrimitive from "@radix-ui/react-dialog"
  const scopedRadixRegex =
    /(import\s+(?:\*\s+as\s+\w+|{[^}]+})\s+from\s+["'])(@radix-ui\/react-[\w-]+)(["'])/g;

  result = result.replace(
    scopedRadixRegex,
    (match, prefix, radixPackage, suffix) => {
      const baseuiPackage = importMap.get(radixPackage);
      if (baseuiPackage) {
        changes.push(`${radixPackage} → ${baseuiPackage}`);
        return `${prefix}${baseuiPackage}${suffix}`;
      }
      return match;
    }
  );

  // Pattern 2: Bundle "radix-ui" imports
  // e.g., import { Dialog as DialogPrimitive } from "radix-ui"
  // These need to be split into individual Base UI imports
  const bundleRadixRegex =
    /import\s+{([^}]+)}\s+from\s+["']radix-ui["']/g;

  result = result.replace(bundleRadixRegex, (match, importClause) => {
    const imports = importClause
      .split(",")
      .map((s: string) => s.trim())
      .filter(Boolean);

    const newImports: string[] = [];
    for (const imp of imports) {
      // Parse "Dialog as DialogPrimitive" or just "Dialog"
      const parts = imp.split(/\s+as\s+/);
      const originalName = parts[0].trim();
      const alias = parts[1]?.trim() || originalName;

      // Look up in component mappings by matching the name
      const componentKey = findComponentKeyByName(originalName);
      if (componentKey) {
        const component = (componentMappings.components as any)[componentKey];
        const baseuiPackage = component.baseui;
        newImports.push(
          `import * as ${alias} from "${baseuiPackage}"`
        );
        changes.push(`radix-ui { ${imp} } → ${baseuiPackage}`);
      } else {
        // Can't map this import, keep as-is with a comment
        newImports.push(`// TODO: Manual migration needed for: ${imp}`);
        changes.push(`Could not map: ${imp} (manual migration needed)`);
      }
    }

    return newImports.join("\n");
  });

  return { transformed: result, changes };
}

/**
 * Find a component key in the mappings by its display name.
 * e.g., "Dialog" -> "dialog", "DropdownMenu" -> "dropdown-menu"
 */
function findComponentKeyByName(name: string): string | null {
  const components = componentMappings.components as Record<string, any>;

  // Direct lowercase match
  const lower = name.toLowerCase();
  if (components[lower]) return lower;

  // Convert CamelCase to kebab-case
  const kebab = name
    .replace(/([a-z])([A-Z])/g, "$1-$2")
    .toLowerCase();
  if (components[kebab]) return kebab;

  return null;
}

/**
 * Check if a file contains any Radix UI imports.
 */
export function hasRadixImports(content: string): boolean {
  return (
    /@radix-ui\/react-/.test(content) ||
    /from\s+["']radix-ui["']/.test(content)
  );
}
