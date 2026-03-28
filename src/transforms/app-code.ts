import {
  Node,
  SyntaxKind,
  JsxElement,
  JsxOpeningElement,
  JsxSelfClosingElement,
} from "ts-morph";
import {
  parseSource,
  findJsxWithAttribute,
  removeJsxAttribute,
  getJsxChildren,
} from "../utils/ast.js";

interface AsChildTransformResult {
  transformed: string;
  changes: string[];
  warnings: string[];
}

/**
 * Transform asChild prop usage to Base UI's render prop pattern.
 *
 * Before (Radix):
 *   <DialogTrigger asChild>
 *     <Button>Open</Button>
 *   </DialogTrigger>
 *
 * After (Base UI):
 *   <DialogTrigger render={<Button />}>
 *     Open
 *   </DialogTrigger>
 *
 * Rules:
 * - Remove `asChild` prop
 * - Move child element to `render` prop (without its children)
 * - Move child's children to become direct children of the wrapper
 */
export function transformAsChild(
  content: string,
  filePath: string
): AsChildTransformResult {
  const changes: string[] = [];
  const warnings: string[] = [];

  // Use regex-based approach for reliability across various JSX patterns.
  // The ts-morph AST approach is complex for this transform due to
  // needing to restructure parent-child relationships.
  let result = content;

  // Match pattern: <Component asChild>\n  <ChildElement ...>children</ChildElement>\n</Component>
  // This handles the most common case from the spec.
  const asChildRegex =
    /(<(\w[\w.]*)\s+)asChild(\s*>)([\s\S]*?)(<\/\2>)/g;

  result = result.replace(
    asChildRegex,
    (match, openStart, tagName, openEnd, innerContent, closeTag) => {
      const trimmed = innerContent.trim();

      // Try to parse the single child element
      const childMatch = parseChildElement(trimmed);
      if (!childMatch) {
        warnings.push(
          `${filePath}: Could not parse child of <${tagName} asChild> - manual migration needed`
        );
        return match; // Return unchanged
      }

      const { childTag, childProps, childChildren } = childMatch;

      // Build the render prop
      const renderElement = childProps
        ? `<${childTag} ${childProps} />`
        : `<${childTag} />`;

      // Build the transformed output
      const renderContent = childChildren?.trim() || "";
      changes.push(
        `<${tagName} asChild> with <${childTag}> → render={${renderElement}}`
      );

      if (renderContent) {
        return `${openStart}render={${renderElement}}${openEnd}\n${indent(renderContent, detectIndent(innerContent))}\n${closeTag}`;
      } else {
        // Self-closing when no children
        return `${openStart.trimEnd()} render={${renderElement}} />`;
      }
    }
  );

  // Handle self-closing asChild (rare but possible): <Component asChild />
  // This is technically invalid usage but we should handle it gracefully
  const selfClosingAsChildRegex =
    /(<\w[\w.]*\s+)asChild(\s*\/>)/g;

  result = result.replace(selfClosingAsChildRegex, (match, prefix, suffix) => {
    warnings.push(
      `${filePath}: Found asChild on self-closing element - this is likely an error`
    );
    // Just remove asChild
    return `${prefix}${suffix}`.replace(/\s+\//, " /");
  });

  return { transformed: result, changes, warnings };
}

/**
 * Parse a child JSX element string into its parts.
 * Returns null if parsing fails.
 */
function parseChildElement(
  content: string
): { childTag: string; childProps: string; childChildren: string | null } | null {
  // Match self-closing: <Button variant="outline" />
  const selfClosingMatch = content.match(
    /^<(\w[\w.]*)((?:\s+(?:[^>](?!(?:\/\s*>)))*.?)?)?\s*\/>$/s
  );
  if (selfClosingMatch) {
    return {
      childTag: selfClosingMatch[1],
      childProps: selfClosingMatch[2]?.trim() || "",
      childChildren: null,
    };
  }

  // Match full element: <Button variant="outline">Click me</Button>
  const fullMatch = content.match(
    /^<(\w[\w.]*)((?:\s+[^>]*)?)>([\s\S]*)<\/\1>$/s
  );
  if (fullMatch) {
    return {
      childTag: fullMatch[1],
      childProps: fullMatch[2]?.trim() || "",
      childChildren: fullMatch[3],
    };
  }

  return null;
}

/**
 * Count asChild usages in content (for analysis).
 */
export function countAsChildUsage(
  content: string
): { count: number; lines: number[] } {
  const lines: number[] = [];
  const contentLines = content.split("\n");

  contentLines.forEach((line, index) => {
    if (/\basChild\b/.test(line)) {
      lines.push(index + 1); // 1-indexed
    }
  });

  return { count: lines.length, lines };
}

/**
 * Detect indentation level from content.
 */
function detectIndent(content: string): string {
  const match = content.match(/^(\s+)/);
  return match ? match[1] : "  ";
}

/**
 * Indent a string by a given prefix.
 */
function indent(content: string, prefix: string): string {
  return content
    .split("\n")
    .map((line) => (line.trim() ? prefix + line : line))
    .join("\n");
}
