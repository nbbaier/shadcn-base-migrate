import {
  Project,
  SourceFile,
  SyntaxKind,
  JsxAttribute,
  JsxSelfClosingElement,
  JsxElement,
  JsxOpeningElement,
  Node,
} from "ts-morph";

let project: Project | null = null;

/**
 * Get or create a shared ts-morph Project instance.
 */
export function getProject(): Project {
  if (!project) {
    project = new Project({
      compilerOptions: {
        jsx: 4, // JsxEmit.ReactJSX
        allowJs: true,
        skipFileBuild: true,
      },
      skipAddingFilesFromTsConfig: true,
      skipFileDependencyResolution: true,
    });
  }
  return project;
}

/**
 * Parse a TSX/JSX string into a ts-morph SourceFile.
 */
export function parseSource(content: string, fileName: string): SourceFile {
  const proj = getProject();

  // Remove existing source file if it exists (for re-parsing)
  const existing = proj.getSourceFile(fileName);
  if (existing) {
    proj.removeSourceFile(existing);
  }

  return proj.createSourceFile(fileName, content, { overwrite: true });
}

/**
 * Find all JSX elements/self-closing elements with a specific attribute.
 */
export function findJsxWithAttribute(
  sourceFile: SourceFile,
  attributeName: string
): Array<JsxOpeningElement | JsxSelfClosingElement> {
  const results: Array<JsxOpeningElement | JsxSelfClosingElement> = [];

  // Find in opening elements of full JSX elements
  sourceFile.forEachDescendant((node) => {
    if (Node.isJsxOpeningElement(node) || Node.isJsxSelfClosingElement(node)) {
      const attr = node.getAttribute(attributeName);
      if (attr) {
        results.push(node);
      }
    }
  });

  return results;
}

/**
 * Get the tag name of a JSX element.
 */
export function getJsxTagName(
  node: JsxOpeningElement | JsxSelfClosingElement
): string {
  return node.getTagNameNode().getText();
}

/**
 * Remove a JSX attribute from an element.
 */
export function removeJsxAttribute(
  node: JsxOpeningElement | JsxSelfClosingElement,
  attributeName: string
): void {
  const attr = node.getAttribute(attributeName);
  if (attr && Node.isJsxAttribute(attr)) {
    attr.remove();
  }
}

/**
 * Get all JSX children of a JSX element (excluding whitespace-only text).
 */
export function getJsxChildren(
  element: JsxElement
): Node[] {
  return element
    .getJsxChildren()
    .filter((child) => {
      // Filter out whitespace-only text nodes
      if (Node.isJsxText(child)) {
        return child.getText().trim().length > 0;
      }
      return true;
    });
}
