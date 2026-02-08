import pc from "picocolors";

export interface GitStatus {
  isRepo: boolean;
  hasUncommittedChanges: boolean;
  branch: string | null;
}

export async function getGitStatus(cwd: string): Promise<GitStatus> {
  try {
    // Check if it's a git repo
    const revParse = Bun.spawn(["git", "rev-parse", "--is-inside-work-tree"], {
      cwd,
      stdout: "pipe",
      stderr: "pipe",
    });
    await revParse.exited;

    if (revParse.exitCode !== 0) {
      return { isRepo: false, hasUncommittedChanges: false, branch: null };
    }

    // Check for uncommitted changes
    const status = Bun.spawn(["git", "status", "--porcelain"], {
      cwd,
      stdout: "pipe",
      stderr: "pipe",
    });
    const statusOutput = await new Response(status.stdout).text();
    await status.exited;

    // Get current branch
    const branch = Bun.spawn(["git", "rev-parse", "--abbrev-ref", "HEAD"], {
      cwd,
      stdout: "pipe",
      stderr: "pipe",
    });
    const branchOutput = await new Response(branch.stdout).text();
    await branch.exited;

    return {
      isRepo: true,
      hasUncommittedChanges: statusOutput.trim().length > 0,
      branch: branchOutput.trim() || null,
    };
  } catch {
    return { isRepo: false, hasUncommittedChanges: false, branch: null };
  }
}

export function warnUncommittedChanges(): void {
  console.warn(
    pc.yellow(
      "⚠ You have uncommitted changes. Consider committing or stashing before migrating."
    )
  );
  console.warn(
    pc.yellow("  Use --force to proceed anyway, or commit your changes first.")
  );
}
