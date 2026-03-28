/**
 * Customization detection module.
 *
 * Phase 3 feature - stub for now.
 * Will detect user customizations by diffing against the original
 * shadcn registry component.
 */

export interface CustomizationInfo {
  componentName: string;
  hasChanges: boolean;
  changeType: "none" | "style-only" | "structural" | "behavioral";
  linesModified: number;
}

/**
 * Detect customizations in a component file by comparing against
 * the original from the shadcn registry.
 *
 * Phase 3 stub - returns "no changes" for now.
 */
export async function detectCustomizations(
  _componentName: string,
  _currentContent: string,
  _originalContent: string
): Promise<CustomizationInfo> {
  // TODO: Phase 3 - implement diff-based detection
  return {
    componentName: _componentName,
    hasChanges: false,
    changeType: "none",
    linesModified: 0,
  };
}
