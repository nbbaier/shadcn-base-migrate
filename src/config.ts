import path from "path";
import pc from "picocolors";

export interface ShadcnConfig {
  $schema: string;
  style: string;
  rsc: boolean;
  tsx: boolean;
  tailwind: {
    config: string;
    css: string;
    baseColor: string;
    cssVariables: boolean;
    prefix?: string;
  };
  aliases: {
    components: string;
    utils: string;
    ui?: string;
    lib?: string;
    hooks?: string;
  };
  registries?: Record<string, { url: string }>;
}

const CONFIG_FILE = "components.json";

export async function readConfig(cwd: string): Promise<ShadcnConfig | null> {
  const configPath = path.join(cwd, CONFIG_FILE);
  const file = Bun.file(configPath);

  if (!(await file.exists())) {
    return null;
  }

  try {
    const content = await file.text();
    return JSON.parse(content) as ShadcnConfig;
  } catch (error) {
    console.error(pc.red(`Error reading ${CONFIG_FILE}: ${error}`));
    return null;
  }
}

export async function writeConfig(
  cwd: string,
  config: ShadcnConfig
): Promise<void> {
  const configPath = path.join(cwd, CONFIG_FILE);
  await Bun.write(configPath, JSON.stringify(config, null, 2) + "\n");
}

export function isRadixStyle(config: ShadcnConfig): boolean {
  // shadcn styles that use Radix: "default", "new-york"
  // Base UI styles contain "base" in the name
  const style = config.style.toLowerCase();
  return !style.includes("base");
}

export function getComponentsDir(config: ShadcnConfig, cwd: string): string {
  // Resolve the UI alias to find where components live
  // Typically "@/components/ui" -> "src/components/ui" or "components/ui"
  const uiAlias = config.aliases.ui || `${config.aliases.components}/ui`;

  // Strip the alias prefix (e.g., "@/") and resolve
  const stripped = uiAlias.replace(/^@\//, "");
  return path.join(cwd, stripped);
}

export function getBaseStyle(currentStyle: string): string {
  // Map Radix styles to their Base UI equivalents
  const styleMap: Record<string, string> = {
    "new-york": "new-york",
    default: "default",
  };
  return styleMap[currentStyle] || currentStyle;
}
