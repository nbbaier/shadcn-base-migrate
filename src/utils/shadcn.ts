import pc from "picocolors";

const SHADCN_REGISTRY_URL = "https://ui.shadcn.com/r";

export interface RegistryComponent {
  name: string;
  type: string;
  files: Array<{
    path: string;
    content: string;
    type: string;
    target: string;
  }>;
  dependencies?: string[];
  devDependencies?: string[];
  registryDependencies?: string[];
}

/**
 * Fetch a component definition from the shadcn registry.
 * The registry URL pattern is: https://ui.shadcn.com/r/styles/{style}/{component}.json
 */
export async function fetchRegistryComponent(
  componentName: string,
  style: string
): Promise<RegistryComponent | null> {
  const url = `${SHADCN_REGISTRY_URL}/styles/${style}/${componentName}.json`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      if (response.status === 404) {
        return null;
      }
      throw new Error(`Registry returned ${response.status}`);
    }
    return (await response.json()) as RegistryComponent;
  } catch (error) {
    console.error(
      pc.red(`Failed to fetch ${componentName} from registry: ${error}`)
    );
    return null;
  }
}

/**
 * List installed shadcn components by scanning the UI directory.
 */
export async function listInstalledComponents(
  uiDir: string
): Promise<string[]> {
  const components: string[] = [];
  const glob = new Bun.Glob("*.tsx");

  try {
    for await (const file of glob.scan(uiDir)) {
      // Strip .tsx extension to get component name
      const name = file.replace(/\.tsx$/, "");
      components.push(name);
    }
  } catch {
    // Directory might not exist
  }

  return components.sort();
}

/**
 * Detect which Radix packages are used by a component file.
 */
export function detectRadixImports(content: string): string[] {
  const imports: string[] = [];

  // Match: import ... from "@radix-ui/react-*"
  const radixScopedRegex =
    /from\s+["'](@radix-ui\/react-[\w-]+)["']/g;
  let match: RegExpExecArray | null;
  while ((match = radixScopedRegex.exec(content)) !== null) {
    imports.push(match[1]);
  }

  // Match: import ... from "radix-ui"
  const radixBundleRegex = /from\s+["'](radix-ui)["']/g;
  while ((match = radixBundleRegex.exec(content)) !== null) {
    imports.push(match[1]);
  }

  return [...new Set(imports)];
}
