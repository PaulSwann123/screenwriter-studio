# Screenwriter Studio

A local-first, browser-based professional screenwriting workspace built with React, TypeScript, Vite, and IndexedDB. It combines structured screenplay editing, code-editor-style hierarchy, project organisation, professional formatting, and local export without requiring an account, network service, or paid API.

## Phase 1 feature set

- Project dashboard with recent, pinned, archived, recovered, imported, and template-created projects
- Fourteen project types, including feature film, short film, television, documentary, stage play, audio drama, commercial, and blank screenplay
- Structured screenplay data model: project, acts, chapters, sequences, scenes, subscenes, and typed screenplay elements
- Independent scene containers with collapse/expand, indentation guides, active-scene highlighting, colour coding, locking, bookmarking, duplication, splitting, merging, subscene conversion, deletion, and restoration
- Synchronised project explorer with drag-and-drop structural organisation
- Inline new-scene form with automatic scene numbering, INT./EXT. options, time-of-day options, duration, colour, characters, summary, and parent section
- Typed screenplay elements including scene headings, action, character, dialogue, parenthetical, transition, shot, notes, montage, flashback, intercut, title cards, sound, music, and page breaks
- Slash-command template insertion with keyboard navigation and placeholder highlighting/navigation
- Character and location extraction, autocomplete, project-wide rename with confirmation, and automatic dialogue element flow
- Context-aware Enter/Tab keyboard behaviour plus configurable numbered shortcuts
- Find and replace across the screenplay
- Continuous editor and paginated print-style preview
- Inspector with scene metadata, notes, statistics, duration override, and validation warnings
- Undo/redo, debounced autosave, manual save snapshots, local crash recovery, and IndexedDB persistence
- Fountain and native project import; PDF/print, Fountain, plain text, HTML, and native project export
- Editor-only colours, guides, notes, collapse state, and planning metadata excluded from standard professional exports
- Light, dark, and system themes; resizable/collapsible sidebars; focus and fullscreen modes
- Persistent settings for appearance, accessibility, project metadata, paper/formatting presets, editor scale and spacing, hierarchy levels, exports, writing goals, and Enter-key behaviour
- Built-in interface localization for 16 major languages, including right-to-left Arabic layout, browser-language detection, local language persistence, and English fallback for untranslated advanced strings

## Requirements

- Node.js 22.12 or newer
- npm 10 or newer

## Setup

```bash
npm install
```

## Run locally

```bash
npm run dev
```

Open the printed local URL, normally `http://127.0.0.1:5173/`.

The application stores projects in browser IndexedDB. No account or cloud service is required. Recovery data is stored locally in browser storage as a best-effort crash protection measure.

## Verify

```bash
npm run lint
npm test
npm run build
```

`npm test` runs the structured screenplay model test suite in `test-logic.ts`. The tests cover hierarchy operations, scene movement without content loss, splitting, merging, duplication, deletion/restoration, character renaming, templates, imports, exports, validation, placeholder handling, and derived statistics.

## Production build

```bash
npm run build
npm run preview
```

The production output is written to `dist/`.

## Windows desktop package

Run the desktop build locally:

```bash
npm run desktop
```

Create the portable Win32 x64 package:

```bash
npm run dist:win
```

Create the Win32 x64 installer executable:

```bash
npm run installer:win
```

The installer build requires Inno Setup 7. Set the `ISCC` environment variable to its `ISCC.exe` path or place a portable copy in `.build-tools/InnoSetup7/`.

Both packages are written to `release/` with matching SHA-256 checksums. Users can either run the installer executable or extract the portable ZIP and run `Screenwriter Studio.exe` inside the extracted folder. Desktop projects remain local and are stored by Electron rather than uploaded to a service.

Browser and desktop storage are separate because they use different local application origins. Existing browser projects can be moved to the desktop application with the native `.spproj` export/import format.

## Microsoft Store MSIX package

The MSIX build requires Windows and the Windows SDK `makeappx.exe`/`makepri.exe` tools. The build first looks for the pinned SDK tools in `.build-tools/Microsoft.Windows.SDK.BuildTools/` and then in the standard Windows Kits installation directory.

Validate the packaging pipeline with a temporary test identity:

```powershell
npm run msix:test
```

The temporary package is only a structural validation artifact and cannot be submitted as the Store product. For the real package, copy the exact identity values from **Partner Center → Product management → Product identity**, then run:

```powershell
$env:MSIX_IDENTITY_NAME="12345Publisher.ReservedAppName"
$env:MSIX_PUBLISHER="CN=00000000-0000-0000-0000-000000000000"
$env:MSIX_PUBLISHER_DISPLAY_NAME="Publisher display name"
$env:MSIX_DISPLAY_NAME="Reserved app name"
npm run msix:win
```

The generated unsigned `.msix`, checksum, and build receipt are written to `release/`. Do not sign the package before Store submission; Partner Center signs it during publication. The default package version is `1.0.0.0`, satisfying the Store requirement that the revision component is zero.

Regenerate the required tile assets after changing `build/icon-master.png` or `build/icon.png`:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/generate-store-assets.ps1
```

## Keyboard shortcuts

- `Ctrl/Cmd+S` save now
- `Ctrl/Cmd+Z` undo
- `Ctrl/Cmd+Y` or `Ctrl/Cmd+Shift+Z` redo
- `Ctrl/Cmd+F` find
- `Ctrl/Cmd+H` replace
- `Ctrl/Cmd+P` PDF/print export
- `Ctrl/Cmd+Enter` page break
- `Ctrl/Cmd+Shift+Enter` new scene
- `Ctrl/Cmd+Shift+F` focus mode
- `Ctrl/Cmd+1` scene heading
- `Ctrl/Cmd+2` action
- `Ctrl/Cmd+3` character
- `Ctrl/Cmd+4` dialogue
- `Ctrl/Cmd+5` parenthetical
- `Ctrl/Cmd+6` transition
- `Ctrl/Cmd+7` shot
- `Ctrl/Cmd+8` writer note
- `Ctrl/Cmd+9` new scene
- `/` at the start of an empty or current paragraph opens the template command menu
- `Tab` moves through template placeholders or cycles element types
- `Shift+Tab` cycles backwards

## Data architecture

The screenplay is not stored as one HTML string. Every element has a stable unique ID, element type, parent scene ID, order, text, formatting object, metadata object, timestamps, and revision number. Scenes live inside a hierarchical tree of structural nodes, so moving or collapsing a scene moves or hides its complete content without copying text through the visual editor.

Core source files:

- `src/types.ts` — project, tree, scene, element, template, settings, statistics, and validation types
- `src/lib/screenplay.ts` — structured screenplay operations, templates, import/export text logic, validation, and statistics
- `src/lib/storage.ts` — IndexedDB persistence, snapshots, recovery, serialization, and downloads
- `src/lib/export.ts` — print/PDF and HTML rendering
- `src/components/Dashboard.tsx` — project dashboard and creation wizard
- `src/components/Editor.tsx` — main screenplay workspace
- `src/components/Explorer.tsx` — hierarchical project explorer
- `src/components/Inspector.tsx` — scene properties, notes, statistics, and checks
- `src/components/SceneForm.tsx` — compact new-scene autofill form
- `src/components/SettingsModal.tsx` and `src/lib/preferences.ts` — application and project settings
- `src/lib/i18n.tsx` and `src/lib/translations.ts` — interface language selection, translation lookup, fallback, interpolation, and text direction

## Export notes

PDF export uses the browser print pipeline with a Courier-compatible screenplay layout and a generated title page. Fountain export uses editable plain-text screenplay interchange syntax. Native `.spproj` files preserve the complete editable project and are the recommended backup format.

Unfinished placeholder fields are detected before non-project exports and require confirmation. Private notes and editor-only presentation metadata are omitted unless an export path explicitly includes notes.

## Current phase boundary

Phase 1 is implemented and verified. Later-phase interfaces are not represented by fake controls. The architecture leaves room for Phase 2 character/location databases, outline/index-card/timeline views, Phase 3 revision comparison and production tools, and Phase 4 optional collaboration or cloud services.
