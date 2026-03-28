import path from "path";
import pc from "picocolors";
import { ShadcnConfig, getComponentsDir, getBaseStyle } from "../config.js";
import {
  fetchRegistryComponent,
  listInstalledComponents,
} from "../utils/shadcn.js";

interface ComponentReplaceResult {
  replaced: string[];
  failed: string[];
  skipped: string[];
}

/**
 * Replace shadcn component implementations with Base UI versions.
 *
 * For Phase 1 (MVP), this does a simple replacement without
 * preserving customizations.
 */
export async function replaceComponents(
  config: ShadcnConfig,
  cwd: string,
  options: { dryRun?: boolean } = {}
): Promise<ComponentReplaceResult> {
  const uiDir = getComponentsDir(config, cwd);
  const installedComponents = await listInstalledComponents(uiDir);
  const baseStyle = getBaseStyle(config.style);

  const replaced: string[] = [];
  const failed: string[] = [];
  const skipped: string[] = [];

  console.log(
    pc.blue(`Found ${installedComponents.length} installed component(s)`)
  );

  for (const componentName of installedComponents) {
    process.stdout.write(`  ${componentName}... `);

    // Fetch the Base UI version from the registry
    const registryComponent = await fetchRegistryComponent(
      componentName,
      baseStyle
    );

    if (!registryComponent) {
      console.log(pc.yellow("not found in registry, skipping"));
      skipped.push(componentName);
      continue;
    }

    if (options.dryRun) {
      console.log(pc.cyan("would replace (dry run)"));
      replaced.push(componentName);
      continue;
    }

    try {
      // Write each file from the registry component
      for (const file of registryComponent.files) {
        const targetPath = path.join(
          uiDir,
          file.target || path.basename(file.path)
        );
        await Bun.write(targetPath, file.content);
      }
      console.log(pc.green("replaced"));
      replaced.push(componentName);
    } catch (error) {
      console.log(pc.red(`failed: ${error}`));
      failed.push(componentName);
    }
  }

  return { replaced, failed, skipped };
}

/**
 * Update the components.json config to use Base UI style.
 */
export async function updateConfigStyle(
  config: ShadcnConfig,
  cwd: string,
  options: { dryRun?: boolean } = {}
): Promise<void> {
  // For now, we update the style field to indicate Base UI usage
  // The actual style name depends on what shadcn expects
  const currentStyle = config.style;

  // shadcn uses the same style names for both Radix and Base UI
  // The difference is in the registry URL / registry field
  console.log(pc.blue(`Current style: ${currentStyle}`));

  if (options.dryRun) {
    console.log(pc.cyan("Would update components.json registry (dry run)"));
    return;
  }

  // Add or update the registry to point to Base UI
  config.registries = config.registries || {};
  config.registries["base"] = {
    url: "https://ui.shadcn.com/r",
  };
}

/**
 * Update package.json dependencies: remove Radix, add Base UI.
 */
export async function updateDependencies(
  cwd: string,
  options: { dryRun?: boolean } = {}
): Promise<{ removed: string[]; added: string[] }> {
  const pkgPath = path.join(cwd, "package.json");
  const pkgFile = Bun.file(pkgPath);

  if (!(await pkgFile.exists())) {
    console.error(pc.red("No package.json found"));
    return { removed: [], added: [] };
  }

  const pkg = JSON.parse(await pkgFile.text());
  const removed: string[] = [];
  const added: string[] = [];

  // Find and remove Radix packages
  for (const depType of ["dependencies", "devDependencies"] as const) {
    if (!pkg[depType]) continue;

    for (const dep of Object.keys(pkg[depType])) {
      if (dep.startsWith("@radix-ui/react-") || dep === "radix-ui") {
        if (!options.dryRun) {
          delete pkg[depType][dep];
        }
        removed.push(dep);
      }
    }
  }

  // Add Base UI
  if (!pkg.dependencies) pkg.dependencies = {};
  if (!pkg.dependencies["@base-ui-components/react"]) {
    if (!options.dryRun) {
      pkg.dependencies["@base-ui-components/react"] = "latest";
    }
    added.push("@base-ui-components/react");
  }

  if (!options.dryRun) {
    await Bun.write(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
  }

  return { removed, added };
}
