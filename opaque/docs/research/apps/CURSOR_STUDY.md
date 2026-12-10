# Cursor study R1: what CURSOR_UI.md did not hold

Studied 2026-12-10 from the installed app (`%LOCALAPPDATA%\Programs\cursor\resources\app`), its official docs and changelog, and official screenshots. Values, selector names, setting names and plain descriptions only; no Cursor code or CSS text is copied. Each finding is marked **observed** (evidence given), **inferred** or **unknown**.

Read first:
- The installed app is now **3.34.8** on VS Code 1.147.0 (`product.json`), not 3.33.38. It auto-updated on 2026-12-10. The Cursor Dark and Light theme files still hold the values in CURSOR_UI.md (spot check of 8 keys: same).
- The product is now branded **Grok Build** (`displayBrand: grok-build`, window title "workspace - Grok Build"). Theme ids are still "Cursor Dark" and so on. cursor.com docs pages redirect to `grok.com` and `docs.grok.com`.
- **The installed app cannot be used past a sign-in screen** (question 7b). All running-app findings are therefore not available; screenshots come from the web.

Tools: REA was used for the application inventory (evidence `ev_11700b26153242fd3866a0ae87a6dcc3a67737309e5aef412a11208f93267345`, 3,335 files, `product.json`/`package.json` only). REA gave nothing for CSS or settings because the bundles are minified; every other finding comes from text search of the CSS and JS bundles (`workbench.desktop.main.css`, `.js`, `workbench.glass.main.css`, `.js`, `out/main.js`) and from a parsed rule-by-rule comparison of Cursor's stylesheet against this repo's CSS (VS Code 1.151).

## 1. Motion (answered)

Cursor's stylesheet has 424 rules with `transition` or `animation`; about 330 are chat, browser, composer and glass rules that OPX does not take. The workbench ones:

| thing | Cursor value | VS Code 1.151 (this repo) | evidence |
| --- | --- | --- | --- |
| Context menu open | `fadeIn` 0.083s linear, opacity only | same fade plus scale 0.97 to 1 over 250ms with a close animation (150ms) when modern motion is on | observed: menu stylesheet text inside `workbench.desktop.main.js` (search `.context-view.monaco-menu-container`) vs `src/vs/base/browser/ui/menu/menu.ts` lines 1750 to 1812 and `contextview.ts` lines 127 to 136 |
| Context menu close | none (element removed at once) | 150ms | observed: no close rule in the menu stylesheet |
| Menu item | `transform 50ms ease` on `.monaco-menu .monaco-action-bar .action-item` | same | observed |
| Command palette open and close | none: no keyframes and no `quick-input-widget-closing` class anywhere in the Cursor bundles | open 250ms `cubic-bezier(0.22, 1, 0.36, 1)` (opacity and scale 0.97 to 1), close 150ms, only with `.modern-ui.monaco-enable-motion` | observed: counts of `quick-input-widget-open` and `-closing` in Cursor CSS and JS are 0; repo `quickInput.css` lines 17 to 56 |
| Command palette width | 820px default (`rie.DEFAULT_WIDTH`), user setting `workbench.quickOpen.width` min 580 max 1000; CSS `width: var(--quick-input-width)` | 600px | observed: JS `getConfiguredWidth` and `clampConfiguredWidth`; registered setting default 820 |
| Hover fade | `.monaco-hover.fade-in` 0.1s linear | 100ms linear | observed |
| Hover delay (workbench) | `workbench.hover.delay` default 250 | 500 (1500 on macOS) | observed (JS schema) vs `workbench.contribution.ts` line 788 |
| Hover delay (editor) | `editor.hover.delay` 300, `hidingDelay` 300, sticky | same | observed |
| Notification toast | `transform .3s ease-out, opacity .3s ease-out`; 0ms when reduced motion | same | observed |
| Notification buttons | `background-color .2s ease` | same | observed |
| Editor tab open, close, hover, active | no transition on any tab rule | none | observed: search of all 424 rules for tab selectors found none |
| Tab drag | no tab animation; the editor drop overlay indicator uses opacity .15s ease-out and a 70ms move transition (as upstream); the pane drop overlay the same | same, plus card animations of 160ms to 200ms `cubic-bezier(0.22, 1, 0.36, 1)` for part cards (`partGrid.css`) | observed |
| Side bar, panel, aux bar show and hide | no CSS animation (layout set directly by JS) | partGrid cards animate 160 to 200ms in the modern layout only | observed: no match in Cursor CSS; inferred for JS (no animation class found) |
| Pane collapse and expand | `.monaco-pane-view.animated .split-view-view` `.15s ease-out` on height or width | same | observed |
| Sash hover | `background-color .1s ease-out` (not under reduced motion) | 0.1s ease-out | observed |
| List row hover, selection, focus | no transition | none | observed: only notebook rows and tree indent guides (`border-color .1s linear`) have one |
| Buttons, inputs, dropdowns (workbench) | no transition | none | observed |
| Status bar | `background-color .15s ease-out` | same | observed |
| Activity bar item indicator | `transition-delay .1s; duration 0ms; property background-color` | same | observed |
| Find widget | `transform .2s linear`; 0ms when reduced | same | observed |
| Scrollbar fade | in .1s linear, out .8s linear | same | observed |
| Minimap slider | `opacity .1s linear`; autohide `opacity .5s` | same | observed |
| Dialog open | custom "pretty dialog" fade 28ms (modal) and 20ms (parent), `cubic-bezier(.22,.9,.35,1)` | native-style dialog | observed |
| Press feedback `--ui-press-scale` | 0.98 by default, 1 when the OS asks for reduced motion (`prefers-reduced-motion`); applied by `transform: scale(var(--ui-press-scale))` on `:active` of two component rules in the `@anysphere/ui` sheet (one class, one `[data-ui-press="part"]`), skipped when `[data-disabled]` or `[data-readonly]`. It is a React-package feature (chat, settings, glass); no workbench CSS rule uses it | not present | observed: 2 rules in the extracted sheet, 0 in the desktop CSS |
| Reduced motion | `workbench.reduceMotion` = `on`, `off` or `auto` (default `auto`, follows the OS). The workbench toggles classes `reduce-motion` and `enable-motion` on the main container. Under `reduce-motion`: toast, find widget, getting-started slide, pane split and sash transitions go to 0; looping spinners become slow pulses; `--ui-press-scale` stays tied to the OS flag only | 1.151 uses the class `monaco-enable-motion` (not `enable-motion`); `.reduce-motion` is not used for its new motion rules | observed: JS (search `"reduce-motion"`), CSS (49 `.reduce-motion` rules), repo CSS list of 40 files that use `monaco-enable-motion` |

Token durations (from CURSOR_UI.md section 1.8) are used by about 125 of the rules: `fast` 100ms for buttons and tooltips, `normal` 150ms for browser controls, `slow` 200ms, `slower` 300ms for `fade-in` and `scale-in`; easing `--ease-sharp` `cubic-bezier(0.165, 0.84, 0.44, 1)` is the default for `fade-in` and `scale-in`. Tooltip classes use `opacity var(--cursor-duration-fast)` with delays 0.1s, 0.5s and 1s.

Net: **Cursor's classic workbench is nearly motionless.** It has menu fade 83ms, hover fade 100ms, toast 300ms, find widget 200ms and a few 100 to 150ms colour changes. Everything else is instant. VS Code 1.151 added scale-and-fade motion for menus and the palette; Cursor does not have it.

## 2. Part rules not in CURSOR_UI.md (answered, summarised)

Method: all Cursor rules whose selector also exists in this repo were compared declaration by declaration with this repo's CSS (VS Code 1.151), after normalising `0.5` to `.5`, `bold` to 700 and similar. Only differences that matter for look are kept. Most remaining differences are VS Code 1.151 polish that Cursor lacks (1.151 uses `--vscode-cornerRadius-*`, `--vscode-spacing-size*`, `--vscode-fontWeight-semiBold`, `--vscode-bodyFontSize`, `--vscode-strokeThickness`). Cursor's literals are given; the 1.151 value is the one to override.

**Activity bar** (observed): only 5 selectors differ. `.part.activitybar` width 48px literal; action label 48 x 48 literal; `:not(.codicon)` label line-height 40px (1.151: 48px) and padding-left 36px (1.151: 48px); icon 24px literal; badge glyph 12px (1.151: 13px). Side-bar and aux-bar composite tabs: 11px, weight 700, uppercase, padding 2px 10px, height 35px for icon tabs, padding 0 3px, icon label 16 x 16 (selector `.pane-composite-part > .title > .composite-bar-container ... .action-item`). Aux bar tabs (chat tabs, not needed): height 30px composite bar, tab padding 0 6px, 60 to 120px wide, 12px label.

**Editor tabs, title row, breadcrumbs** (observed): beyond CURSOR_UI.md section 2.5: `.tab.sizing-fit` width fit-content (1.151: 120px); `.title.breadcrumbs .breadcrumbs-control` line-height 28px, min-height 28px, flex centered (1.151: line-height tab height); `.part > .title > .title-label h2` weight 400 (1.151: normal, same); `.part.sidebar > .title > .title-label h2` weight 700 (1.151: unset); open-editors group label 12px weight 700 (1.151: 11px); editor actions bar `padding 0 8px 1px`, `gap 8px` (1.151: `0 8px 0 4px`).

**Panel and terminal** (observed): terminal padding-left 20px (1.151: `--vscode-spacing-size200`), scrollable margin-left -20px; terminal tab entry `position: relative`; sidebar title "switch terminal" 12px (1.151: 11px); terminal scrollbar has a mask triangle on the arrow; voice progress text uses ghost-text border and italic (not needed). `.terminal-tabs-entry.terminal-contribution-needs-attention:after` 6px dot is in CURSOR_UI.md.

**Debug toolbar** (observed): radius 4px (1.151: `cornerRadius-large`), height 26px (1.151: 28px), padding-left 7px (1.151: 2px), drag area 16px wide (1.151: 20px), select padding `0 22px 0 6px` (1.151: `0 24px 0 8px`), select container margin-right 7px (1.151: 2px).

**Peek view** (observed): no workbench-level differences except highlight `!important` removed and exception widget font 12px on macOS. Colours are in the theme: peekView background keys all `#141414` (CURSOR_UI.md section 3).

**Diff editor** (observed): hidden-lines bar is Cursor's own pill: `.diff-hidden-lines .center` height 28px (1.151: 24px), radius 4px, flex centered, gap 6px, padding 0 8px, background `--cursor-bg-secondary` (8%), hover `--cursor-bg-secondary-hover`, transitions .15s; "expand all" text 11px, opacity 0 until hover; link icon hover colour is the yellow token; top and bottom hairlines offset `translateY(2px)` and `translateY(-4px)` (1.151: 4px and -6px); container `padding-top 8px`. Gutter items fade `opacity .7s`, `.1s ease-in-out` on hover. Inline diff navigation pill: radius 4px, padding 2px 6px, gap 2px, background bg-secondary at 67%.

**Search view** (observed): `.search-view .textsearchresult` weight 500 (1.151: semi-bold token), file-result codicon 12px and `top: 1px` (1.151: unset and 3px), `query-details more h4` 12px (1.151: 11px), widgets container `z-index: 1`, search editor input padding `3px 3px 3px 6px`.

**SCM view** (observed): `.scm-view` is a size container; input and button container padding-left 12px (1.151: 11px); history item icon 14px padding 2px (1.151: 1px); current-item description weight 500; provider action icons 12px.

**Outline** (observed): `.monaco-list .outline-element .outline-element-icon` margin-right 4px; message padding `10px 22px 0`. Nothing else.

**Problems** (observed): none that change geometry.

**Extensions view and editor** (observed): `.extension-editor` max-width 80% (1.151: 95%), header padding `20px 20px 14px`, details padding-left 20px (1.151: 12px), subtitle height 20px; preview badge background `#d63f26`; status label colour `extensionButton-foreground`.

**Welcome and start page** (observed): getting-started line-height 22px (1.151: 16px); category title 14px weight 500; category padding `3px 6px 6px`, font 13px; featured ribbon 30px wide with `border-top: 30px solid activityBarBadge.background`; new badge radius 4px, 12px. Empty-editor watermark (Cursor only, `.watermark-card`): card background `input.background`, border 1px `--cursor-stroke-tertiary`, radius 8px, padding 8px, label 12px weight 400 and icon 16px in `--cursor-text-tertiary`; the "create" label is 12px with margin-top 20px.

**Dialogs** (observed): box radius 3px (1.151: `cornerRadius-xLarge`), min-width 500px (1.151: 480px), padding 10px (1.151: 8px), dim overlay `rgba(0,0,0,.3)` (1.151: .5), icon 48px with 48px flex basis (1.151: 24px), message 18px with line-height 22px and min-height 48px (1.151: 14px), buttons row padding `20px 10px 10px`, button margin `4px 5px`, padding `5px 10px`, outline-offset 2px; toolbar row height 22px. Plus a Cursor "pretty dialog" with 28ms fade (section 1).

**Progress bar** (observed): infinite 4s linear, discrete `width .1s linear`. Colour is `progressBar.background` `#0D9A57` (green, from the theme). Same geometry as 1.151.

**Keybinding labels** (observed): `.monaco-keybinding > .monaco-keybinding-key` `display: inline-block`, padding 3px, `vertical-align: middle` (1.151: inline-flex, padding `3px 5px`). Keybindings editor padding `12px 0 0 27px` (1.151: 11px).

**Inline chat**: not answered. Cursor replaced it with its own "aipopup" editor widget (Ctrl+K); it is chat UI, out of OPX scope.

**Minimap** (observed): CSS only `z-index: 11` (1.151: 4) and the shadow. The visible difference is the **default**: minimap is off in Cursor (section 3).

**Other `--cursor-*` workbench rules found (not in CURSOR_UI.md)** (observed): `.partialHoverButton` radius 4px, padding 2px 6px, transitions 100ms; hover tooltip container for contributions: `backdrop-filter: blur(4px)`, background `--cursor-bg-elevated`, no border, radius 4px, `box-shadow: 0 0 0 1px` at stroke-tertiary; blame hover blur 8px radius 8px (CURSOR_UI.md has it); status of `body`: `background: color-mix(in srgb, sideBar.background 80%, transparent)` with font-size 11px (observed; lets the window material show on supported systems); `.cursor-button-tertiary` radius 6px, 1px stroke-secondary border; notebook cell status items radius 3px, 16px high.

**Corner smoothing** (observed): 24 rules set `-electron-corner-smoothing: 60%` on small pseudo-elements and chips (twisties, drop indicators, toggles, toasts' inner lists). This property exists only in Cursor's patched Electron (inferred); stock Electron ignores it. OPX gets nothing from it.

## 3. Setting defaults (answered)

Cursor's registered defaults were read from the schema text in the JS bundle and diffed against this repo (VS Code 1.151) with a script over 568 literal defaults. Settings not listed are equal.

| setting | Cursor | VS Code 1.151 | note |
| --- | --- | --- | --- |
| `editor.minimap.enabled` | **false** | true | observed (option object `enabled:!1`) |
| `editor.minimap.autohide` | false | 'none' | 1.151 uses a string; observed |
| `window.commandCenter` | **false** | true | observed |
| `workbench.startupEditor` | **'none'** | 'welcomePage' | observed |
| `workbench.hover.delay` | **250** | 500 (1500 on macOS) | observed |
| `window.enableMenuBarMnemonics` | false | true | observed |
| `window.customMenuBarAltFocus` | false | true | observed |
| `window.restoreFullscreen` | true | false | observed |
| `extensions.ignoreRecommendations` | true | false | observed |
| `workbench.welcomePage.walkthroughs.openOnInstall` | false | true | observed |
| `workbench.quickOpen.width` | new setting, default 820 | none (palette 600px) | observed |
| `workbench.experimental.modernUI` | **not present** | true (floating cards, rounded) | observed: no match for `modernUI` in Cursor |
| `window.density.editorTabHeight` | not present as a setting (tab height 35, compact 22 in JS) | `default`/`compact` | observed |
| `window.menuStyle` | not present in either | n/a | observed |

Equal to 1.151 (observed): `editor.fontFamily` stack per platform (Windows `Consolas, 'Courier New', monospace`, macOS `Menlo, Monaco, 'Courier New', monospace`, Linux `'Droid Sans Mono', 'monospace', monospace`; Cursor's Linux string has an extra quoted `monospace`), `editor.fontSize` 14 (12 on macOS), `lineHeight` 0, `letterSpacing` 0, `cursorStyle` line, `cursorBlinking` blink, `cursorSmoothCaretAnimation` off, `smoothScrolling` false, `renderWhitespace` selection, `cursorWidth` 0, `bracketPairColorization` default, `guides` (bracketPairs false, indentation true), `stickyScroll` enabled true max 5, scrollbar 14 / 12 (arrows 11), `workbench.tree.indent` 8, `workbench.list.smoothScrolling` false, `workbench.editor.tabSizing` `fit`, `window.titleBarStyle` custom, `window.menuBarVisibility` classic (compact on web), `workbench.editor.showTabs` multiple, `workbench.reduceMotion` auto, `window.zoomLevel` 0.

Cursor has **no `configurationDefaults` in `product.json`** (null). Its one built-in default override found is for its "orbit" build (`cursor.orbit`, not a look setting). Cursor once set `editor.fontFamily` to JetBrains Mono for new users and now resets that value on first start (JS key `hasNotResetJetBrainsMonoFont`): the shipped font is not the default font any more.

Cursor's **glass (agents) window** has its own Appearance page (observed in the settings-search registry): Theme, Light Theme, Dark Theme, Follow System Color Scheme, High Contrast themes, Manage Themes, **Hue** and **Intensity** (a tint colour and strength; settings `glass.theme.customTintHue`, `glass.theme.customTintIntensity`), **Reduce Transparency** (`cursor.general.reduceTransparency`), UI Font Size, UI Font Family, Code Font Size, Code Font Family, Font Smoothing (macOS only), Reduce Motion. None of these exist for the classic editor window.

## 4. Fonts and icons (answered)

- **Fonts shipped** (observed): `out/media/jetbrains-mono-regular.ttf` (JetBrains Mono, regular weight only; `@font-face` family name `Jetbrains Mono`; no CSS rule uses it by name, only a migration in JS and inline charts in the shared UI package), `out/media/codicon.ttf` (141,620 bytes; this repo's is 158,364 bytes, so Cursor's codicon set is older), and the KaTeX fonts. No Inter, no SF, no custom UI font. UI text uses `--vscode-font-family` (the system stack `-apple-system, BlinkMacSystemFont, Segoe WPC, Segoe UI, system-ui, Ubuntu, Droid Sans, sans-serif` appears in 3 rules) through `--cursor-font-family-sans`. Editor text uses `--monaco-monospace-font`.
- **Icons** (observed): no own icon font and no product icon theme (`productIconThemes` appears only in `theme-defaults`; `iconThemes` only in `theme-defaults` and `theme-seti`; the file icon theme default is Seti). The icon font is stock codicon plus 16 added codicon ids in the codicon library (`sparkle`, `cursor`, `cursor-frame`, `bugbot`, `search-sparkle` and similar, all AI related). The `.cursor-icon` class is only a size helper (16px, line-height 1). New icons in the chat UI are inline SVG components from the shared UI package (inferred; the web screenshots show a different icon style from codicons in the agents window).
- OPX: keep codicons; nothing to copy.

## 5. The glass (agents) window (answered)

- **What it is** (observed): a second window type, loaded from `workbench.glass.main.js` and `workbench.glass.main.css` (1.28 MB, 80 percent the same selectors as the desktop sheet (7,539 shared of 9,461 and 10,509) plus 2,970 StyleX `glass-*` classes). Its layout is a React app (`[data-component=root]`), its source path in the bundle is `src/vs/glass/browser/...`. The main process creates it with `isGlassWindow`, minimum width 500, minimum height 520, and applies **macOS vibrancy or Windows `backgroundMaterial` (Mica)** to it; body is transparent. On Windows and Linux the root draws a 1px window border (`--glass-window-border-color`, foreground colour, 1px hairline).
- **Layout tokens** (observed): chrome bar `--glass-chrome-bar-height` 40px (44px when resizing is on), control size 24px (28px), control gap 1px (6px), control radius 6px (8px), in-app menu bar 36px, hairline 1px, focus ring 1px (and `--cursor-focus-ring-width` 0 inside the root; focus drawn as an inset outline), sidebar width 180px and collapsed 48px (`--sidebar-width`, `--sidebar-width-collapsed` in the shared sheet), a workspaces container with a soft shadow (`0 10px 15px -3px` and `0 4px 6px -4px` at 10 percent black), scrollbars `scrollbar-width: thin` with 14px terminal scrollbars and 8px pill sliders (radius full, 3px inset). Design accent `#3A96DD`, card border base at 10 percent (20 percent in contrast), card shadow `0 8px 24px -6px` at 10 percent.
- **Look** (observed from screenshots, section 7): sidebar of agent lists on the left (flat, `#F3F3F3` on light), a conversation column, and an editor or diff column that has a tab row with icon tabs; round window corners; rounded 8 to 12px cards, pill buttons; overall softer and rounder than the classic window.
- **Verdict**: it is a **different, chat-first application look**, not a restyle of the editor window. Cursor's staff say on the forum (2026-09-29) that the classic editor chrome will not take VS Code's card look, that the rounded style is "gradually" reaching more of the app, and that Cursor keeps its design separate from upstream (see section 6). **Do not copy it for the OPX main window.** Take only the small tokens in section "What OPX should take" (hairline window border, thin pill scrollbars, hue and intensity tint, reduce transparency).

## 6. Docs (answered)

All from official pages unless marked.

- Cursor 3.0 changelog (2026-04-02, `https://cursor.com/changelog/3-0`): new **Agents Window** (internal name Glass) beside the IDE, opened from the command palette ("Agents Window"); the IDE layout stays; "switch back to the IDE anytime, or have both open". No theme or look settings named.
- Cursor 2.3 changelog (`https://cursor.com/changelog/2-3`, 2025-12-22): four default layouts (agent, editor, zen, browser), switch with Cmd+Option+Tab (Shift reverses); layouts persist across upgrades. No setting names.
- Cursor 0.46.x (`https://cursor.com/changelog/0-46-x`): "Phase one of a fresh coat of paint with new default Cursor themes designed for focus". No values.
- IDE release notes (`https://cursor.com/docs/release-notes/ide`) now redirect to `https://grok.com/product/build/changelog`. The fetched list mentions only: Dashboard theme follows the account, Settings search highlights, "Auto theme" follows terminal and editor variables (CLI). Nothing on editor appearance. (Search snippet from a third party says a later IDE note refreshed Cursor Dark and Cursor Light and dropped Dark v2 and v3 beta; unverified.)
- Themes help page (`https://cursor.com/help/customization/themes`, now `https://docs.grok.com/build/agents-window/help/customization/themes`): switch with "Preferences: Color Theme" (Cursor Dark, Default Dark Modern, Default Light Modern); follow the OS with "Auto Detect Color Scheme". (From the search summary; the page itself did not load.)
- Forum, "Color theme: Cursor Dark colors changed" (`https://forum.cursor.com/t/color-theme-cursor-dark-colors-changed/178904`, staff reply): Cursor Dark got a new palette in 3.31; "Dark Classic" (3.32) restores the old syntax colours and keeps the new backgrounds; a staff snippet for the old grey backgrounds under `workbench.colorCustomizations` gives `#181818` for editor, gutter, active tab, breadcrumb and `#141414` for side bar, activity bar, panel, terminal, status bar, title bar, tabs strip, inactive tab, and `contrastBorder` `#00000000`. This shows the earlier Cursor Dark was `#181818` and `#141414`, close to what CURSOR_UI.md measured (`#191919` and `#141414`).
- Forum, "About Cursor IDE UI" (`https://forum.cursor.com/t/about-cursor-ide-ui/170047`, 2026-08-31 to 2026-09-29): a user asks for VS Code's card-based look; a reply that reads as staff says there is no plan to move the classic chrome to that look, the rounded style comes in gradually, and Cursor keeps its own design language apart from upstream.
- Forum, "Reverting to old Cursor look" (`https://forum.cursor.com/t/reverting-to-old-cursor-look/164502`, from search result): turn off "Open Agents Window on Startup" under Cursor Settings > Agents to get the editor window at start.
- Not found: any official page that lists Cursor's tab height, fonts, density or radii. The look is documented only in the product.

## 7. Screenshots

### 7a. Web screenshots (answered, 6 of 4 to 8)

Saved in `.workers/cursor-shots/web/` (ignored by git). All six are of the **Agents window** or its editor column in the **light theme**; none shows the classic editor window with the Cursor Dark theme. Source pages: `https://cursor.com/changelog/3-0`, `/2-3`, `/2-0`, `/2-2`, `/3-1` (image URLs on the public blob host used by those pages).

| file | shows | measured (exact pixel readings only for `w09`; the others are read by eye and are inferred) |
| --- | --- | --- |
| `w09-agent-tabs.png` (1833 x 1179, 3.0) | macOS window with three columns: agent chat, chat, code editor | title bar `#F3F3F3`, 35px tall (y 47 to 81) with a 1px `#E1E1E1` border; tab row 35px (y 82 to 116) with border; editor and chat background `#FCFCFC`; status bar `#F3F3F3`, 22px (y 1109 to 1131) with a 1px `#E0E0E0` top border; pane divider 1px `#E8E8E8`; current line `#EDEDED`; editor line pitch 23px (a larger editor font than the default; inferred); window corner radius about 12px (inferred). Chrome is a step darker than the editor, as in the dark theme |
| `w13-agents-window-3-0.jpg` (1600 x 927, 3.0) | sidebar list, chat, diff panel | sidebar grey `#F3F3F3`-like and flat; top icon row with traffic lights and 2 icons; rows about 28px; diff cards with 1px borders and radius about 6px; green and red diff lines; small caps group labels 11px grey |
| `w14-layouts-menu-2-3.jpg` (1600 x 1023, 2.3) | stacked windows and the layout popover (Agent, Editor, Zen, Browser) with toggles for Agents, Chat, Editors, Panel, Sidebar, Status Bar | popover radius about 10px, 13px text, shortcut text right aligned in grey, toggle switches 28 x 16 |
| `w10-plan-build-2-0.png` (2032 x 1162, 2.0) | chat plan card, dropdown with two items | button fill amber `#C48A3A`-like (the 2.0 accent, not the current blue; inferred), card radius about 12px, dropdown radius 10px |
| `w11-search-3-1.png` (1872 x 1081, 3.1) | search side panel plus markdown editor | inputs radius about 8px, 1px light border, icon tab row, breadcrumb below the tab row, line numbers right aligned grey; markdown tokens in muted purple and green |
| `w12-agents-sidebar-2-2.jpg` (1415 x 953, 2.2) | agent list with search field | search field radius about 8px, fill `#EBEBEB`-like, "New Agent" outlined button, group labels grey 13px, rows 33px |

What the images agree on: the chrome (title bar, side bar, status bar) is a step darker than the editor; hairlines 1px at about 8 percent; row height 22 to 33px; a 35px title bar; a 22px status bar; icon-only tab rows; no coloured status bar. They match CURSOR_UI.md section 5.

### 7b. Installed app (not answered)

Launched as described (`Start-Process`, PID kept, isolated `--user-data-dir` and `--extensions-dir`, workspace with `demo.ts` and `demo.py`). The window opened with the title "workspace - Grok Build" and showed a **full-window sign-in gate** ("GROK BUILD", "The best way to code with AI", a Log In button and a Sign Up button) on top of the workbench. The task forbids signing in, Escape did nothing, and no other control is reachable, so screenshots 2 to 5 (file open, palette, context menu, explorer) were **not taken**. The workbench is drawn behind the gate (strips of the explorer and editor show at the window edges in the first capture) but is not usable.

What was taken (in `.workers/cursor-shots/app/`): `01-first.png` (screen capture, window partly off screen), `01b-resized.png` (screen capture after moving the window to 100,50 and 1600 x 1000), `01c-esc.png` (window capture with `PrintWindow`, the clean one). Measured on `01c-esc.png` (physical pixels; the display is probably scaled 150 percent, inferred):
- gate background `#191919` (editor colour); window-controls area (minimize, maximize, close, 68px tall, x 1313 to 1587) `#141414` (chrome colour); back and forward arrows at top left, dimmed.
- Log In button `#1372DA` (`button.background`), x 380 to 1219 (840px), y 834 to 897 (64px), radius about 12px; Sign Up button fill `#383838` (the `button.secondaryBackground` `#F5F5F524` over `#191919`), top y 918, same width and height; gap between buttons 21px.
- Title text white 500 weight uppercase, tag line grey; cube logo about 50px.
A second attempt to capture with `CopyFromScreen` caught another application on the user's screen because the Cursor window was not in front. That image was deleted. After that `PrintWindow` was used and no keys were sent again.

Process check at 20:45:01: `Get-Process -Name Cursor` returned nothing, and no process with `cursor-run` in its command line exists. Only the PID I kept (22448) and its 18 child processes were stopped (graceful close, then force for 2 extension-host children). No other Cursor or OPX process was touched.

## 8. The running Cursor side by side with OPX (2026-12-10)

Cursor 3.34, signed in, default theme, a throwaway window on a copy of the OPX demo workspace; screenshots in `.workers/cursor-shots/compare/` (not in the repo), colours sampled by pixel at 200 % scaling.

| Part | Cursor | OPX before | OPX now |
| --- | --- | --- | --- |
| Title bar | No search box; the title in the middle | Search box (command center) | Off by default (`look.contribution.ts`) |
| Tab row | Same colour as the side bar (#141414) | #2B2B2B: Modern UI's connected tab strip | `editorGroupHeader.connectedTabsBackground` #141414 |
| Side bar icons | In the middle of the top row | At the left | Centred (`activityBar.css`) |
| Side bar icon row | Plain icons, the active one white; no lines | A tab frame round the active icon, dividers, an underline (Modern UI connected tabs) | `sideBarTitle.connectedTabsBorder` and `tab.divider` transparent |
| Section headers | Uppercase | Mixed case | `modernUIUppercaseViewHeaders` on by default |
| Editor tabs | Classic tabs joined to the editor | Same (connected) | Unchanged; the pill style was tried and dropped |
| Pop-ups | Solid; context menu flat, no blur | Frosted glass | `workbench.modernUIFrostedGlass` off by default (D26) |
| Palette | 820 px wide, flat, at the top | VS Code's width | Unchanged (VS Code sets the width from code) |
| Layout | Agent chat left, explorer right | Side bar left, chat right | Unchanged: decided (user, 2026-12-10) |
| Panels | Flat, edge to edge | Floating rounded cards (Modern UI) | Unchanged: D23 |

## 9. Editor syntax colours (Cursor Dark, measured)

Measured on a 13-line TypeScript sample (`sample.ts`), the dominant colour of each token. These are not the chat code-block colours in `CURSOR_UI.md`.

| Token | Colour |
| --- | --- |
| Keywords (`export`, `if`, `while`), primitive types | #FF9690 |
| Declaration words (`const`, `let`, `class`, `interface`, `function`, `type`) | #FF9690 italic |
| Functions and methods, declared and called | #FF8750 |
| Strings | #AD90FF |
| Numbers | #FFACCB |
| Variables, parameters, `true`, `null`, `undefined`, class, interface and type names | #ACCFFF |
| Unused code | faded to 50 % (`editorUnnecessaryCode.opacity` #00000080; an unused class name shows as #63748C) |
| Built-in objects (`console`, `Math`, `JSON`) | #5BC6B3 |
| Properties, operators | #F5F5F5 (the editor foreground) |
| Brackets, first level | #C6DEFF |
| Comments | #A4A4A4 italic |

## What OPX should take

Priorities are for the plan units: **UI3** part rules, **UI4** motion, **UI5** graph look, **UI6** graph controls, **new unit** for anything else.

**UI3 (part rules)**
1. Re-set the 1.151 token values with Cursor's literals for: dialogs (radius 3px, min-width 500, padding 10, dim .3, buttons `5px 10px`, margin `4px 5px`), debug toolbar (radius 4, height 26, drag area 16), keybinding labels (inline-block, padding 3px), extension editor (max-width 80%, details padding-left 20), getting-started (line-height 22, category 13px/14px 500), activity bar (literal 48px, badge glyph 12px), terminal padding 20px, search and SCM paddings (12px) and font sizes (12px headers, weight 500). Values are in section 2.
2. Keep the diff hidden-lines pill (height 28, radius 4, 8 percent fill): it is Cursor's most visible own widget.
3. Set defaults in the Opaque Classic extension where scope allows: `workbench.startupEditor` none, `editor.minimap.enabled` false (a window-scope setting; the user can turn it on), `workbench.hover.delay` 250. `window.commandCenter` is application-scoped (D21), so it needs the layout step.
4. Turn `workbench.experimental.modernUI` off by default if OPX wants the flat Cursor chrome. 1.151 has it on (floating cards, rounded gaps); Cursor has no such setting. The Cursor forum staff reply says Cursor does not plan to take that look. Decide this first because it changes what every other part rule has to override.
5. Raise the quick-input width to 820px (`--quick-input-width` and a `workbench.quickOpen.width` style setting) if the palette should match.

**UI4 (motion)**
1. Match Cursor by removing motion, not adding it: no palette open or close animation, context menu fade only (83ms linear), no tab, list or button transitions. VS Code 1.151's scale-and-fade needs an override in the `.modern-ui.monaco-enable-motion` selectors, or `workbench.reduceMotion` set to `on`, which disables only the 1.151 `monaco-enable-motion` rules.
2. Keep the five timings that exist in Cursor: hover fade 100ms linear, toast 300ms ease-out, find widget 200ms linear, pane collapse 150ms ease-out, scrollbar fade in 100ms and out 800ms.
3. For OPX's own controls (graph, tidy button) use the token durations: 100ms colour changes, 150ms for 4px-radius pill transitions, easing `cubic-bezier(0.165, 0.84, 0.44, 1)` for enter, and a 0.98 press scale for 50 to 100ms on `:active`, off under reduced motion. Cursor applies the press scale only to its React components, never to workbench parts.
4. The reduced-motion class differs: Cursor `reduce-motion` / `enable-motion`; 1.151 `monaco-enable-motion`. Write OPX motion rules against the 1.151 class.

**UI5 (graph look)**
- Reuse Cursor's token pairs: surface chrome `#141414` and pane `#191919`; strokes at 8 percent (`#F5F5F514`) and 12 percent; hover fill 8 percent; focus ring accent 2px with 2px offset; card radius 6px for nodes and 8px for popups; popup shadow `0 3px 8px` layers; diff-pill style (8 percent fill, 4px radius, 28px high) for group headers and port chips.
- The agents-window screenshots use 1px hairline cards with 6 to 12px radius and no heavy shadows: the same recipe for graph boxes.

**UI6 (graph controls)**
- Controls: 24px square, radius 6px, gap 1px, in a 40px bar (agents window `--glass-chrome-*`). The layout popover (toggle rows with shortcut text, 4 preset tiles on top) is a good model for a "Show ports, Show types, Tidy" popover.
- Thin pill scrollbars (8px slider, radius full) for any graph-side list.

**New unit (suggested)**
1. A `window.density`-like tint: Cursor's glass window offers Hue and Intensity for a tint colour and Reduce Transparency. A single hue slider for OPX chrome would be cheap with the single-hue token model in CURSOR_UI.md section 0 (all colours are one base at fixed alpha).
2. A 1px window border drawn by a root pseudo-element on Windows and Linux, as the glass root does.
3. A "reset to Cursor look" check in the verify skill: the simplest regression test is the colour and size list in section 7a (title 35, tabs 35, status 22, dividers 1px).

## Unknowns

- Cursor Dark in the running classic window: seen signed in on 2026-12-10 (sections 8 and 9). Hovers and notifications are still inferred from CSS only.
- The exact cause of the sign-in gate (first run, updated build, network) is unknown. A signed-in or pre-configured profile would remove it; the user may sign in themselves if a running study is wanted.
- Whether 3.34.8 changed any rule from 3.33.38 other than the version: not checked beyond the theme spot check.
- Cursor's dark classic screenshots from the web: none found; the official images are the agents window in light.
