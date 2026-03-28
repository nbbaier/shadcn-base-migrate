import dataAttrMappings from "../../mappings/data-attributes.json";

interface CssTransformResult {
  transformed: string;
  changes: string[];
  warnings: string[];
}

const cssMappings = dataAttrMappings.selectors.css as Record<string, string>;
const tailwindMappings = dataAttrMappings.selectors.tailwind as Record<
  string,
  string
>;

/**
 * Transform Radix data attribute selectors to Base UI equivalents.
 *
 * Handles both CSS selectors and Tailwind data-[] variants.
 */
export function transformCssSelectors(
  content: string,
  filePath: string
): CssTransformResult {
  const changes: string[] = [];
  const warnings: string[] = [];
  let result = content;

  // Determine if this is a CSS file or a JSX/TSX file
  const isCssFile = /\.(css|scss|sass|less)$/.test(filePath);

  if (isCssFile) {
    result = transformCssFile(result, changes, warnings, filePath);
  } else {
    result = transformTailwindClasses(result, changes, warnings, filePath);
  }

  return { transformed: result, changes, warnings };
}

/**
 * Transform CSS data attribute selectors.
 */
function transformCssFile(
  content: string,
  changes: string[],
  warnings: string[],
  filePath: string
): string {
  let result = content;

  for (const [radixSelector, baseuiSelector] of Object.entries(cssMappings)) {
    // Escape the selector for use in regex
    const escaped = escapeRegex(radixSelector);
    const regex = new RegExp(escaped, "g");

    if (regex.test(result)) {
      const count = (result.match(regex) || []).length;
      result = result.replace(regex, baseuiSelector);
      changes.push(
        `${radixSelector} → ${baseuiSelector} (${count} occurrence${count > 1 ? "s" : ""})`
      );
    }
  }

  // Warn about complex selectors that might need manual review
  // e.g., [data-state] used without a specific value
  const complexSelectorRegex = /\[data-state(?!=)(?:\]|[^\]]*\])/g;
  const complexMatches = content.match(complexSelectorRegex);
  if (complexMatches) {
    for (const match of complexMatches) {
      warnings.push(
        `${filePath}: Complex selector "${match}" may need manual review`
      );
    }
  }

  return result;
}

/**
 * Transform Tailwind data-[state=...] variants in JSX/TSX files.
 */
function transformTailwindClasses(
  content: string,
  changes: string[],
  warnings: string[],
  filePath: string
): string {
  let result = content;

  for (const [radixVariant, baseuiVariant] of Object.entries(
    tailwindMappings
  )) {
    // These appear inside className strings
    // Match the variant as a word boundary in class strings
    const escaped = escapeRegex(radixVariant);
    const regex = new RegExp(escaped, "g");

    if (regex.test(result)) {
      const count = (result.match(regex) || []).length;
      result = result.replace(regex, baseuiVariant);
      changes.push(
        `${radixVariant} → ${baseuiVariant} (${count} occurrence${count > 1 ? "s" : ""})`
      );
    }
  }

  return result;
}

/**
 * Count data attribute selector usages for analysis.
 */
export function countDataAttributeUsage(
  content: string,
  filePath: string
): { cssCount: number; tailwindCount: number; lines: number[] } {
  const lines: number[] = [];
  const contentLines = content.split("\n");
  let cssCount = 0;
  let tailwindCount = 0;

  contentLines.forEach((line, index) => {
    // Check for CSS selectors
    for (const selector of Object.keys(cssMappings)) {
      if (line.includes(selector)) {
        cssCount++;
        lines.push(index + 1);
        break;
      }
    }

    // Check for Tailwind variants
    for (const variant of Object.keys(tailwindMappings)) {
      if (line.includes(variant)) {
        tailwindCount++;
        if (!lines.includes(index + 1)) {
          lines.push(index + 1);
        }
        break;
      }
    }
  });

  return { cssCount, tailwindCount, lines };
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
