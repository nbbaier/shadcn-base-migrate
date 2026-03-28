import path from "path";
import pc from "picocolors";
import { ShadcnConfig, getComponentsDir, isRadixStyle } from "./config.js";
import { listInstalledComponents, detectRadixImports } from "./utils/shadcn.js";
import { countAsChildUsage } from "./transforms/app-code.js";
import { countDataAttributeUsage } from "./transforms/css.js";
import { hasRadixImports } from "./transforms/imports.js";

export interface AnalysisResult {
  cwd: string;
  style: string;
  isRadix: boolean;
  components: string[];
  asChildUsages: Array<{ file: string; lines: number[] }>;
  dataAttributeUsages: Array<{
    file: string;
    lines: number[];
    cssCount: number;
    tailwindCount: number;
  }>;
  radixImportFiles: string[];
}

/**
 * Analyze a project for Radix → Base UI migration.
 * Scans components, application code, and CSS for things that need migration.
 */
export async function analyzeProject(
  config: ShadcnConfig,
  cwd: string
): Promise<AnalysisResult> {
  const style = config.style;
  const isRadix = isRadixStyle(config);
  const uiDir = getComponentsDir(config, cwd);

  // 1. List installed shadcn components
  const components = await listInstalledComponents(uiDir);

  // 2. Scan for asChild usage in application code
  const asChildUsages: AnalysisResult["asChildUsages"] = [];
  const dataAttributeUsages: AnalysisResult["dataAttributeUsages"] = [];
  const radixImportFiles: string[] = [];

  // Scan all TSX/JSX files (excluding node_modules and ui dir)
  const glob = new Bun.Glob("**/*.{tsx,jsx,ts,js}");
  const excludeDirs = ["node_modules", ".next", "dist", ".git"];

  for await (const file of glob.scan({ cwd, dot: false })) {
    // Skip excluded directories
    if (excludeDirs.some((dir) => file.startsWith(dir + "/"))) continue;

    const fullPath = path.join(cwd, file);
    const content = await Bun.file(fullPath).text();

    // Check for asChild usage
    const asChild = countAsChildUsage(content);
    if (asChild.count > 0) {
      asChildUsages.push({ file, lines: asChild.lines });
    }

    // Check for data attribute selectors
    const dataAttrs = countDataAttributeUsage(content, file);
    if (dataAttrs.cssCount > 0 || dataAttrs.tailwindCount > 0) {
      dataAttributeUsages.push({
        file,
        lines: dataAttrs.lines,
        cssCount: dataAttrs.cssCount,
        tailwindCount: dataAttrs.tailwindCount,
      });
    }

    // Check for Radix imports
    if (hasRadixImports(content)) {
      radixImportFiles.push(file);
    }
  }

  // Also scan CSS files for data attribute selectors
  const cssGlob = new Bun.Glob("**/*.{css,scss,sass,less}");
  for await (const file of cssGlob.scan({ cwd, dot: false })) {
    if (excludeDirs.some((dir) => file.startsWith(dir + "/"))) continue;

    const fullPath = path.join(cwd, file);
    const content = await Bun.file(fullPath).text();

    const dataAttrs = countDataAttributeUsage(content, file);
    if (dataAttrs.cssCount > 0 || dataAttrs.tailwindCount > 0) {
      dataAttributeUsages.push({
        file,
        lines: dataAttrs.lines,
        cssCount: dataAttrs.cssCount,
        tailwindCount: dataAttrs.tailwindCount,
      });
    }
  }

  return {
    cwd,
    style,
    isRadix,
    components,
    asChildUsages,
    dataAttributeUsages,
    radixImportFiles,
  };
}

/**
 * Print the analysis results in a human-readable format.
 */
export function printAnalysis(result: AnalysisResult): void {
  console.log();
  console.log(pc.bold("shadcn-migrate-baseui analyze"));
  console.log();
  console.log(`Project: ${pc.cyan(result.cwd)}`);
  console.log(
    `Style: ${pc.cyan(result.style)} (${result.isRadix ? "Radix" : "Base UI"})`
  );
  console.log(
    `Components: ${pc.cyan(String(result.components.length))} installed`
  );

  if (!result.isRadix) {
    console.log();
    console.log(
      pc.green("This project appears to already use Base UI. No migration needed.")
    );
    return;
  }

  // Components
  if (result.components.length > 0) {
    console.log();
    console.log(pc.bold("Installed components:"));
    for (const component of result.components) {
      console.log(`  ${pc.green("*")} ${component}`);
    }
  }

  // asChild usage
  if (result.asChildUsages.length > 0) {
    console.log();
    console.log(pc.bold("Application code:"));
    const totalUsages = result.asChildUsages.reduce(
      (sum, u) => sum + u.lines.length,
      0
    );
    console.log(
      `  ${pc.yellow("!")} ${totalUsages} file${totalUsages !== 1 ? "s" : ""} use${totalUsages === 1 ? "s" : ""} asChild prop`
    );
    for (const usage of result.asChildUsages) {
      for (const line of usage.lines) {
        console.log(`    ${pc.dim(usage.file)}:${line}`);
      }
    }
  }

  // Data attribute selectors
  if (result.dataAttributeUsages.length > 0) {
    console.log();
    console.log(pc.bold("CSS/Tailwind:"));
    const totalFiles = result.dataAttributeUsages.length;
    console.log(
      `  ${pc.yellow("!")} ${totalFiles} file${totalFiles !== 1 ? "s" : ""} use data-[state=...] selectors`
    );
    for (const usage of result.dataAttributeUsages) {
      for (const line of usage.lines) {
        console.log(`    ${pc.dim(usage.file)}:${line}`);
      }
    }
  }

  // Radix imports
  if (result.radixImportFiles.length > 0) {
    console.log();
    console.log(pc.bold("Radix imports:"));
    console.log(
      `  ${pc.yellow("!")} ${result.radixImportFiles.length} file${result.radixImportFiles.length !== 1 ? "s" : ""} import from Radix UI`
    );
    for (const file of result.radixImportFiles) {
      console.log(`    ${pc.dim(file)}`);
    }
  }

  console.log();
  console.log(
    `Run ${pc.cyan("shadcn-migrate-baseui migrate")} to proceed.`
  );
  console.log();
}
