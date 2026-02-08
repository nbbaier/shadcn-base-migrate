#!/usr/bin/env bun

import { Command } from "commander";
import path from "path";
import pc from "picocolors";
import { readConfig, writeConfig, isRadixStyle } from "./config.js";
import { getGitStatus, warnUncommittedChanges } from "./utils/git.js";
import { analyzeProject, printAnalysis } from "./analyze.js";
import { transformImports, hasRadixImports } from "./transforms/imports.js";
import { transformAsChild } from "./transforms/app-code.js";
import { transformCssSelectors } from "./transforms/css.js";
import {
  replaceComponents,
  updateConfigStyle,
  updateDependencies,
} from "./transforms/components.js";

const program = new Command();

program
  .name("shadcn-migrate-baseui")
  .description("Migrate shadcn/ui projects from Radix UI to Base UI primitives")
  .version("0.1.0");

// ─── analyze command ───────────────────────────────────────────

program
  .command("analyze")
  .description("Analyze project for migration without making changes")
  .option("--cwd <path>", "Working directory", process.cwd())
  .action(async (options) => {
    const cwd = path.resolve(options.cwd);

    const config = await readConfig(cwd);
    if (!config) {
      console.error(
        pc.red(
          "No components.json found. Is this a shadcn/ui project?"
        )
      );
      process.exit(1);
    }

    const result = await analyzeProject(config, cwd);
    printAnalysis(result);
  });

// ─── migrate command ───────────────────────────────────────────

type MigrateOnly = "components" | "app-code" | "css";

program
  .command("migrate")
  .description("Run the migration from Radix to Base UI")
  .option("--cwd <path>", "Working directory", process.cwd())
  .option("--dry-run", "Show what would change without making changes", false)
  .option("--force", "Proceed even with uncommitted git changes", false)
  .option(
    "--only <transform>",
    "Run specific transform only (components, app-code, css)"
  )
  .option(
    "--preserve-customizations",
    "Attempt to preserve component customizations (slower)",
    false
  )
  .action(async (options) => {
    const cwd = path.resolve(options.cwd);
    const dryRun = options.dryRun as boolean;
    const force = options.force as boolean;
    const only = options.only as MigrateOnly | undefined;

    if (dryRun) {
      console.log(pc.cyan("Dry run mode - no files will be modified\n"));
    }

    // 1. Pre-flight checks
    const config = await readConfig(cwd);
    if (!config) {
      console.error(
        pc.red(
          "No components.json found. Is this a shadcn/ui project?"
        )
      );
      process.exit(1);
    }

    if (!isRadixStyle(config)) {
      console.log(
        pc.green("This project appears to already use Base UI. Nothing to do.")
      );
      process.exit(0);
    }

    // Check git status
    const gitStatus = await getGitStatus(cwd);
    if (gitStatus.isRepo && gitStatus.hasUncommittedChanges && !force) {
      warnUncommittedChanges();
      process.exit(1);
    }

    // Run analysis first
    console.log(pc.bold("Analyzing project...\n"));
    const analysis = await analyzeProject(config, cwd);
    printAnalysis(analysis);

    console.log(pc.bold("\nStarting migration...\n"));

    const shouldRun = (transform: MigrateOnly) => !only || only === transform;

    // 2. Component replacement
    if (shouldRun("components")) {
      console.log(pc.bold("Step 1: Replacing components\n"));
      const compResult = await replaceComponents(config, cwd, { dryRun });
      console.log(
        `\n  Replaced: ${pc.green(String(compResult.replaced.length))}, ` +
          `Failed: ${pc.red(String(compResult.failed.length))}, ` +
          `Skipped: ${pc.yellow(String(compResult.skipped.length))}\n`
      );

      // Update components.json
      console.log(pc.bold("Updating components.json...\n"));
      await updateConfigStyle(config, cwd, { dryRun });
      if (!dryRun) {
        await writeConfig(cwd, config);
      }
    }

    // 3. Application code transforms
    if (shouldRun("app-code")) {
      console.log(pc.bold("Step 2: Transforming application code\n"));
      let appCodeChanges = 0;
      let appCodeWarnings = 0;

      const glob = new Bun.Glob("**/*.{tsx,jsx}");
      const excludeDirs = ["node_modules", ".next", "dist", ".git"];

      for await (const file of glob.scan({ cwd, dot: false })) {
        if (excludeDirs.some((dir) => file.startsWith(dir + "/"))) continue;

        const fullPath = path.join(cwd, file);
        const content = await Bun.file(fullPath).text();

        let modified = content;
        let fileChanged = false;

        // Transform asChild → render
        if (modified.includes("asChild")) {
          const asChildResult = transformAsChild(modified, file);
          if (asChildResult.changes.length > 0) {
            modified = asChildResult.transformed;
            fileChanged = true;
            appCodeChanges += asChildResult.changes.length;
            for (const change of asChildResult.changes) {
              console.log(`  ${pc.green("*")} ${file}: ${change}`);
            }
          }
          for (const warning of asChildResult.warnings) {
            console.log(`  ${pc.yellow("!")} ${warning}`);
            appCodeWarnings++;
          }
        }

        // Transform imports
        if (hasRadixImports(modified)) {
          const importResult = transformImports(modified, file);
          if (importResult.changes.length > 0) {
            modified = importResult.transformed;
            fileChanged = true;
            appCodeChanges += importResult.changes.length;
            for (const change of importResult.changes) {
              console.log(`  ${pc.green("*")} ${file}: ${change}`);
            }
          }
        }

        if (fileChanged && !dryRun) {
          await Bun.write(fullPath, modified);
        }
      }

      console.log(
        `\n  Changes: ${pc.green(String(appCodeChanges))}, ` +
          `Warnings: ${pc.yellow(String(appCodeWarnings))}\n`
      );
    }

    // 4. CSS transforms
    if (shouldRun("css")) {
      console.log(pc.bold("Step 3: Transforming CSS/Tailwind selectors\n"));
      let cssChanges = 0;
      let cssWarnings = 0;

      // Scan both CSS files and TSX/JSX files for Tailwind classes
      const cssGlob = new Bun.Glob("**/*.{css,scss,sass,less,tsx,jsx}");
      const excludeDirs = ["node_modules", ".next", "dist", ".git"];

      for await (const file of cssGlob.scan({ cwd, dot: false })) {
        if (excludeDirs.some((dir) => file.startsWith(dir + "/"))) continue;

        const fullPath = path.join(cwd, file);
        const content = await Bun.file(fullPath).text();

        const cssResult = transformCssSelectors(content, file);
        if (cssResult.changes.length > 0) {
          cssChanges += cssResult.changes.length;
          for (const change of cssResult.changes) {
            console.log(`  ${pc.green("*")} ${file}: ${change}`);
          }

          if (!dryRun) {
            await Bun.write(fullPath, cssResult.transformed);
          }
        }

        for (const warning of cssResult.warnings) {
          console.log(`  ${pc.yellow("!")} ${warning}`);
          cssWarnings++;
        }
      }

      console.log(
        `\n  Changes: ${pc.green(String(cssChanges))}, ` +
          `Warnings: ${pc.yellow(String(cssWarnings))}\n`
      );
    }

    // 5. Dependency updates
    if (shouldRun("components")) {
      console.log(pc.bold("Step 4: Updating dependencies\n"));
      const depResult = await updateDependencies(cwd, { dryRun });

      if (depResult.removed.length > 0) {
        console.log(`  Removed: ${depResult.removed.join(", ")}`);
      }
      if (depResult.added.length > 0) {
        console.log(`  Added: ${depResult.added.join(", ")}`);
      }

      // Run package install
      if (!dryRun && (depResult.removed.length > 0 || depResult.added.length > 0)) {
        console.log(`\n  Running ${pc.cyan("bun install")}...`);
        const install = Bun.spawn(["bun", "install"], {
          cwd,
          stdout: "inherit",
          stderr: "inherit",
        });
        await install.exited;
      }
      console.log();
    }

    // 6. Post-migration summary
    console.log(pc.bold("Migration complete!\n"));

    if (dryRun) {
      console.log(
        pc.cyan(
          "This was a dry run. Run without --dry-run to apply changes.\n"
        )
      );
    } else {
      console.log("Next steps:");
      console.log(`  1. Run ${pc.cyan("tsc --noEmit")} to check for type errors`);
      console.log(`  2. Run your test suite`);
      console.log(`  3. Review any warnings above for manual fixes`);
      console.log(`  4. Commit the changes\n`);
    }
  });

program.parse();
