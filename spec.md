# shadcn-migrate-baseui

A CLI tool to migrate shadcn/ui projects from Radix UI to Base UI primitives.

## Problem Statement

shadcn/ui now supports both Radix UI and Base UI as underlying primitive libraries. Projects initialized with Radix want to migrate to Base UI for:

- Active maintenance (Base UI is actively developed; Radix has stalled)
- Modern API patterns (`render` prop vs `asChild`)
- Single dependency (`@base-ui-components/react` vs multiple `@radix-ui/react-*`)
- Additional components (Combobox, multi-select, etc.)

Currently, there's no official migration path. Users must manually:
1. Update `components.json`
2. Re-add all components (losing customizations)
3. Update application code that uses `asChild`
4. Fix CSS selectors targeting Radix data attributes

## Goals

1. **Zero-config migration** for projects without component customizations
2. **Preserve customizations** where possible
3. **Transform application code** that uses Radix-specific patterns
4. **Migrate CSS/Tailwind** data attribute selectors
5. **Validate before migrating** to catch incompatible patterns

## Non-Goals

- Supporting non-shadcn Radix projects (direct Radix usage without shadcn wrapper)
- Migrating to/from other primitive libraries (Ariakit, Headless UI, etc.)
- Handling shadcn blocks or registry items beyond core components

---

## Architecture

```
shadcn-migrate-baseui/
├── src/
│   ├── cli.ts                    # Entry point (#!/usr/bin/env bun)
│   ├── config.ts                 # Read/write components.json
│   ├── analyze.ts                # Pre-migration analysis
│   ├── transforms/
│   │   ├── components.ts         # Replace component implementations
│   │   ├── app-code.ts           # Transform asChild → render in app
│   │   ├── css.ts                # Migrate data attribute selectors
│   │   └── imports.ts            # Update import statements
│   ├── diff/
│   │   ├── detect.ts             # Detect user customizations
│   │   └── apply.ts              # Apply customizations to new components
│   └── utils/
│       ├── ast.ts                # AST manipulation helpers (ts-morph)
│       ├── shadcn.ts             # Interact with shadcn registry
│       └── git.ts                # Git operations for safety
├── mappings/
│   ├── components.json           # Component name mappings
│   ├── props.json                # Prop rename mappings per component
│   └── data-attributes.json      # CSS selector mappings
├── tests/
│   └── fixtures/                 # Test projects for each scenario
├── package.json
└── bunfig.toml                   # Bun configuration
```

---

## Core Transformations

### 1. `asChild` → `render` Prop

**Radix pattern:**
```tsx
<DialogTrigger asChild>
  <Button>Open</Button>
</DialogTrigger>
```

**Base UI pattern:**
```tsx
<DialogTrigger render={<Button />}>
  Open
</DialogTrigger>
```

**Transform rules:**
- Remove `asChild` prop
- Move child element to `render` prop (without children)
- Move child's children to become direct children of the wrapper

**Edge cases:**
- Multiple children (invalid in both, but should warn)
- Child has spread props (`{...props}`)
- Child is a variable/expression, not JSX literal
- Nested `asChild` usage

### 2. Positioning Props Migration

**Radix pattern:**
```tsx
<PopoverContent side="left" align="start">
  ...
</PopoverContent>
```

**Base UI pattern:**
```tsx
<PopoverPositioner side="left" align="start">
  <PopoverContent>
    ...
  </PopoverContent>
</PopoverPositioner>
```

**Affected components:**
- Popover
- Tooltip  
- DropdownMenu
- Select
- HoverCard
- ContextMenu

**Note:** This transform only applies if user is using positioning props directly on Content. The shadcn wrapper components handle this internally, so this mainly affects users who've customized their components.

### 3. Data Attribute Selectors

**Radix:**
```css
[data-state="open"] { ... }
[data-state="closed"] { ... }
[data-disabled] { ... }
```

**Base UI:**
```css
[data-open] { ... }
[data-closed] { ... }  /* or use :not([data-open]) */
[data-disabled] { ... }  /* same */
```

**Tailwind variants:**
```tsx
// Radix
className="data-[state=open]:bg-blue-500"

// Base UI
className="data-[open]:bg-blue-500"
```

### 4. Import Updates

**Radix:**
```tsx
import * as DialogPrimitive from "@radix-ui/react-dialog"
// or
import { Dialog as DialogPrimitive } from "radix-ui"
```

**Base UI:**
```tsx
import { Dialog as DialogPrimitive } from "@base-ui-components/react/dialog"
```

### 5. Component-Specific Prop Changes

| Component | Radix Prop | Base UI Prop |
|-----------|------------|--------------|
| Checkbox | `checked` (boolean \| 'indeterminate') | `checked` (boolean), `indeterminate` (boolean) |
| Select | `value` (string) | `value` (array) |
| Slider | `value` | `value` (always array) |
| Popover/Tooltip | `align="center"` | `alignment="center"` |

---

## CLI Interface

```bash
# Analyze project without making changes
bunx shadcn-migrate-baseui analyze

# Run full migration
bunx shadcn-migrate-baseui migrate

# Run specific transforms only
bunx shadcn-migrate-baseui migrate --only components
bunx shadcn-migrate-baseui migrate --only app-code
bunx shadcn-migrate-baseui migrate --only css

# Preserve customizations (slower, uses diff)
bunx shadcn-migrate-baseui migrate --preserve-customizations

# Dry run
bunx shadcn-migrate-baseui migrate --dry-run

# Specify working directory
bunx shadcn-migrate-baseui migrate --cwd ./packages/ui
```

### Commands

#### `analyze`

Scans the project and reports:
- Current shadcn style and primitive library
- List of installed shadcn components
- Detected customizations per component
- `asChild` usage in application code
- Radix data attribute selectors in CSS/Tailwind
- Potential breaking changes or manual fixes needed

Output example:
```
shadcn-migrate-baseui analyze

Project: /Users/nico/my-app
Style: new-york (Radix)
Components: 24 installed

Customizations detected:
  ✓ button.tsx - no changes
  ⚠ dialog.tsx - 12 lines modified
  ⚠ dropdown-menu.tsx - 3 lines modified
  ✓ input.tsx - no changes
  ...

Application code:
  ⚠ 8 files use asChild prop
    src/components/nav.tsx:24
    src/components/user-menu.tsx:15
    ...

CSS/Tailwind:
  ⚠ 3 files use data-[state=...] selectors
    src/app/globals.css:142
    src/components/sidebar.tsx:38
    ...

Run `shadcn-migrate-baseui migrate` to proceed.
```

#### `migrate`

Executes the migration:

1. **Pre-flight checks**
   - Verify `components.json` exists
   - Check for uncommitted git changes (warn or require `--force`)
   - Run `analyze` if not already run

2. **Component replacement**
   - Update `components.json` style field
   - For each component in `components/ui/`:
     - If `--preserve-customizations`: diff against original, apply to new
     - Else: fetch Base UI version from shadcn registry, overwrite

3. **Application code transforms**
   - Find all `.tsx`/`.jsx` files outside `components/ui/`
   - Apply `asChild` → `render` transform
   - Update any direct primitive imports

4. **CSS transforms**
   - Find all `.css`, `.scss`, `.tsx`, `.jsx` files
   - Replace `data-[state=open]` → `data-[open]`
   - Replace `data-[state=closed]` → `data-[closed]`
   - Warn on complex selectors that need manual review

5. **Dependency updates**
   - Remove `radix-ui` or `@radix-ui/react-*` from `package.json`
   - Add `@base-ui-components/react`
   - Run `bun install`

6. **Post-migration**
   - Run TypeScript check (`tsc --noEmit`)
   - Report any remaining issues

---

## Customization Preservation

The hardest part of the migration. Strategy:

### Detection

1. Fetch original Radix component from shadcn registry (same style)
2. Diff against user's version
3. Categorize changes:
   - **Style-only**: Tailwind class changes → easy to port
   - **Structural**: Added/removed JSX elements → medium difficulty
   - **Behavioral**: Changed props, added hooks → needs manual review

### Application

1. Fetch Base UI component from shadcn registry
2. For style-only changes: apply same class modifications
3. For structural changes: attempt to merge, flag conflicts
4. For behavioral changes: warn user, don't auto-apply

### Fallback

If diff application fails:
1. Keep both versions (`.tsx` and `.tsx.radix-backup`)
2. Generate a diff file showing what user changed
3. User manually applies customizations

---

## Edge Cases & Limitations

### Won't Handle

- Direct Radix primitive usage outside shadcn components
- Custom components that compose Radix primitives directly
- Third-party shadcn-compatible registries using Radix
- Animation libraries tied to Radix data attributes (Framer Motion variants)

### Requires Manual Review

- Complex `asChild` usage with render props or HOCs
- CSS selectors combining multiple data attributes
- Components with heavy behavioral customizations
- Usage of Radix-specific hooks (`useDialogContext`, etc.)

---

## Implementation Phases

### Phase 1: MVP (Weekend)

- [ ] CLI scaffold with `analyze` and `migrate` commands
- [ ] `components.json` style update
- [ ] Basic component replacement (no customization preservation)
- [ ] `asChild` → `render` transform for simple cases
- [ ] `data-[state=open/closed]` CSS transform
- [ ] Dependency updates
- [ ] Basic tests with `bun test`

### Phase 2: Robust Transforms (Week 1)

- [ ] Handle all `asChild` edge cases
- [ ] Component-specific prop renames
- [ ] Import statement updates
- [ ] TypeScript validation post-migration
- [ ] Comprehensive test fixtures

### Phase 3: Customization Preservation (Week 2)

- [ ] Component diff detection
- [ ] Style-only change application
- [ ] Structural change merging
- [ ] Conflict resolution UI
- [ ] Backup/rollback support

### Phase 4: Polish (Week 3)

- [ ] Interactive mode with previews
- [ ] VS Code extension for inline migration
- [ ] Documentation and examples
- [ ] Publish to npm

---

## Runtime & Dependencies

**Runtime:** Bun (for speed, native TypeScript, and simpler tooling)

```json
{
  "name": "shadcn-migrate-baseui",
  "type": "module",
  "bin": {
    "shadcn-migrate-baseui": "./src/cli.ts"
  },
  "dependencies": {
    "ts-morph": "^21.0.0",
    "commander": "^12.0.0",
    "picocolors": "^1.0.0",
    "diff": "^5.2.0"
  },
  "devDependencies": {
    "@types/bun": "latest",
    "@types/diff": "^5.0.0"
  }
}
```

**Why Bun:**
- Native TypeScript execution (no build step for CLI)
- `Bun.glob()` for file discovery (replaces `fast-glob`)
- `Bun.file()` / `Bun.write()` for fast file I/O
- `Bun.spawn()` for running package manager commands
- Built-in test runner (replaces `vitest`)
- Faster install and execution

**Bun-specific APIs we'll use:**
```ts
// File discovery
const files = await Array.fromAsync(new Bun.Glob("**/*.tsx").scan("."))

// File I/O
const content = await Bun.file("components.json").text()
await Bun.write("components.json", JSON.stringify(config, null, 2))

// Run commands
const proc = Bun.spawn(["bun", "install"], { cwd: projectRoot })
await proc.exited

// Prompts (use built-in or keep prompts package)
const answer = prompt("Continue? [y/n]")
```
```

---

## Open Questions

1. **Should this be a standalone CLI or a PR to shadcn/ui?**
   - Standalone allows faster iteration
   - PR to shadcn would have official support and maintenance
   - Could start standalone, contribute upstream once stable

2. **How to handle monorepos?**
   - Multiple `components.json` files
   - Shared components across packages
   - Different packages at different migration stages

3. **What about partial migration?**
   - Migrate some components but not others
   - Keep Radix for components with heavy customizations
   - Both primitives as dependencies (bundle size concern)

4. **Rollback strategy?**
   - Git-based (require clean working tree)
   - Backup files (`.radix-backup`)
   - Migration log for manual reversal

---

## References

- [shadcn/ui Base UI docs](https://ui.shadcn.com/docs/components/base/dialog)
- [Base UI documentation](https://base-ui.com/)
- [GitHub Discussion #6248](https://github.com/shadcn-ui/ui/discussions/6248) - Original migration request
- [GitHub Discussion #9562](https://github.com/shadcn-ui/ui/discussions/9562) - Community migration guide
- [GitHub Issue #9142](https://github.com/shadcn-ui/ui/issues/9142) - Documentation request
- [basecn.dev migration guide](https://basecn.dev/docs/get-started/migrating-from-radix-ui) - Community reference (not official)
