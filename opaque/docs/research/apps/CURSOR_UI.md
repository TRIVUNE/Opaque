# Cursor UI: measured design spec for OPX

Source: Cursor 3.33.38 (VS Code 1.147.0 base) installed on this machine. Measured from `workbench.desktop.main.css` (9,656 rules), the `@anysphere/ui` token stylesheet that Cursor injects at run time (stored as a string inside `workbench.desktop.main.js`), the JS-injected menu stylesheet, and the theme extension `theme-cursor`. Baseline for "VS Code value": this repo's CSS (VS Code 1.151) and, where noted, the upstream 1.147.0 tag. Cursor was not launched; nothing here comes from screenshots. Values and selector names only; no Cursor rule text is copied.

## 0. How Cursor builds its look (read first)

1. Cursor draws almost everything with colour tokens `--cursor-*` (813 distinct names). Text, icon, stroke and background levels are all one base colour at fixed alpha steps. The classic (non-"glass") workbench derives the base from the theme's `editor.foreground`. The `@anysphere/ui` layer has a fixed dark base `#F5F5F5`.
2. The workbench part geometry is stock VS Code: tab height 35 (compact 22), activity bar width 48 and action height 48, title/header height 35, tree row 22, status bar 22, pane header 22. Cursor did not change these numbers.
3. For most generic widgets Cursor's literal values equal the older flat VS Code look, not the 2026 polish in VS Code 1.151 (which uses `--vscode-cornerRadius-*`, `--vscode-shadow-*`, `--vscode-spacing-size*` tokens and a `.modern-ui` class that Cursor does not have). Example: input box radius is 2px in Cursor and 4px in VS Code 1.147 and 1.151. To draw like Cursor, OPX must override the 1.151 token-based values with the literals in section 2.
4. Cursor's real design is in the theme colours (section 3), the token layer (section 1), the removal of the title bar (section 4), and about 40 part rules that use `--cursor-*` variables directly.
5. Measured counts: 813 `--cursor-*` names (167 defined in the desktop stylesheet, the rest in the `@anysphere/ui` layer); 970 desktop rules use or define one (most are for chat/composer, which OPX does not take); 675 rules whose selector also exists in VS Code 1.151 have at least one differing or added property (668 against 1.147). About 40 workbench-part rules use `--cursor-*` directly.

## 1. Design tokens

All values below are for the dark default. Light mode in the classic workbench re-derives from the light theme's `editor.foreground` (`#1C1C1C`); there is no second hex table for light in the `@anysphere/ui` layer.

### 1.1 Base colours (dark)

| token | value |
| --- | --- |
| --cursor-base (text/foreground) | #F5F5F5 |
| --cursor-chrome (activity bar, panel, status bar, title, terminal) | #141414 |
| --cursor-pane (editor, elevated surfaces) | #191919 |
| --cursor-sidebar (glass-mode side bar) | #101010 |
| --cursor-brand | #F54E00 |
| --cursor-accent / blue | #71AEFF |
| --cursor-focus | #1F87FC |
| --cursor-green / added / success | #41CB7E |
| --cursor-red / removed / danger | #FF6161 (danger #FF6161) |
| --cursor-orange | #FF8750 |
| --cursor-yellow / warn / modified | #F69F16 |
| --cursor-purple | #AD90FF |
| --cursor-magenta | #FF6CAC |
| --cursor-cyan / untracked | #5BC6B3 |
| --cursor-brown | #D7AE8A |
| --cursor-gray (fill #464646, bright #393939, hover #545454, pressed #636363) | #BEBEBE |
| --cursor-on-primary (text on solid fills) | #F5F5F5 |
| --cursor-syntax-background / foreground | #181818 / #D6D6DD |

In classic mode the same names resolve to VS Code theme keys: blue = `terminal.ansiBlue`, green = `charts.green`, red = `charts.red`, orange = `charts.orange`, yellow = `charts.yellow`, purple = `charts.purple`, cyan = `terminal.ansiCyan`, magenta = `terminal.ansiMagenta`, added/modified/removed/untracked = the `gitDecoration.*ResourceForeground` keys.

### 1.2 Text levels

| token | dark glass layer | classic mode |
| --- | --- | --- |
| --cursor-text-primary | base (100%) | editor.foreground |
| --cursor-text-secondary | base at 74% | editor.foreground at 74% |
| --cursor-text-tertiary | base at 62% | editor.foreground at 60% |
| --cursor-text-quaternary | base at 36% | editor.foreground at 36% |
| --cursor-text-link | accent | n/a |
| --cursor-text-on-primary | #F5F5F5 | n/a |

High contrast: secondary 84%, tertiary 72%, quaternary 60%. Colour families (red, blue, green, and so on) each have text `-primary` (100%) and `-secondary` (78%); the git families add `-tertiary` (64%) and `-quaternary` (40%).

### 1.3 Icon levels

primary = base; secondary = 66%; tertiary = 52%; quaternary = 28%. Colour icon families: primary 100%, secondary 70%. Git icon families add tertiary 56%, quaternary 32%.

### 1.4 Strokes

| token | value |
| --- | --- |
| --cursor-stroke-primary | base at 20% |
| --cursor-stroke-secondary | base at 12% |
| --cursor-stroke-tertiary | base at 8% |
| --cursor-stroke-quaternary | base at 4% |
| --cursor-stroke-tertiary-opaque | base at 8% over chrome |
| --cursor-stroke-focused | focus colour at 15% |
| --cursor-stroke-focus-ring / --cursor-focus-ring-color | accent |
| --cursor-focus-ring-width / offset | 2px / 2px |
| colour stroke `-primary` / `-secondary` | colour at 56% / 42% (accent, danger, success, warning also have 32%, 20%, 12% steps) |
| git strokes | colour at 56% (80% in high contrast) |

### 1.5 Backgrounds

| token | value |
| --- | --- |
| --cursor-bg-primary | base |
| --cursor-bg-secondary | base at 8% (#F5F5F514) |
| --cursor-bg-secondary-hover | base at 14% (glass layer #F5F5F524, about 14%) |
| --cursor-bg-secondary-active | #F5F5F533 |
| --cursor-bg-secondary-disabled | #F5F5F50F |
| --cursor-bg-tertiary | base at 6% (#F5F5F50F) |
| --cursor-bg-quaternary | base at 4% (classic) / #F5F5F50F (glass) |
| --cursor-bg-hover / focused / active | #F5F5F514 (classic: list.focusBackground / list.activeSelectionBackground) |
| --cursor-bg-input-field | base at 3% |
| --cursor-bg-editor | pane |
| --cursor-bg-chrome | chrome |
| --cursor-bg-sidebar | sidebar |
| --cursor-bg-elevated | pane (classic: dropdown.background, else quickInput.background) |
| --cursor-bg-card | bg-tertiary |
| --cursor-bg-search-match / -current | yellow at 22% / 32% |
| colour `-secondary` fills | colour at 24% (purple 12%; 6% in high contrast) |
| accent solid fill | #71AEFF; hover = base at 10% mixed into it |
| semantic quaternary / tertiary / secondary | colour at 10% / 18% / 20% (git: 8% / 12% / 24%) |
| diff added line / text | #14C16F14 / #14C16F33 |
| diff removed line / text | #FE324114 / #FE324133 |

### 1.6 Spacing (pixels)

`--cursor-spacing-N` is on a 4px grid: 0-25 = 1, 0-5 = 2, 0-75 = 3, 1 = 4, 1-25 = 5, 1-5 = 6, 1-75 = 7, 2 = 8, 2-25 = 9, 2-5 = 10, 2-75 = 11, 3 = 12, 3-25 = 13, 3-5 = 14, 3-75 = 15, 4 = 16, 4-5 = 18, 5 = 20, 5-5 = 22, 6 = 24, 6-5 = 26, 7 = 28, 7-5 = 30, 8 = 32, 8-5 = 34, 9 = 36, 9-5 = 38, 10 = 40, up to 20 = 80. Negative steps `ne-*` mirror them down to -20px. Control heights: `--cursor-height-sm` 20, `md` 24, `lg` 28, `xl` 32.

### 1.7 Radii

| token | value |
| --- | --- |
| xs | 2px |
| sm | 4px |
| base | 6px |
| lg | 8px |
| xl | 12px |
| 2xl | 14px |
| 3xl | 16px |
| 4xl | 20px |
| full | 9999px |

### 1.8 Motion

| token | value |
| --- | --- |
| --cursor-duration-instant | 50ms |
| --cursor-duration-fast | 100ms |
| --cursor-duration-normal | 150ms |
| --cursor-duration-slow | 200ms |
| --cursor-duration-slower | 300ms |
| --cursor-duration-drawer | 500ms |
| --ease | ease |
| --ease-sharp | cubic-bezier(0.165, 0.84, 0.44, 1) |
| --ease-heavy | cubic-bezier(0.645, 0.045, 0.355, 1) |
| --ease-drawer | cubic-bezier(0.32, 0.72, 0, 1) |
| --ui-press-scale | 0.98 (1 when reduced motion is set) |

### 1.9 Fonts

| token | value |
| --- | --- |
| --cursor-font-family-sans | `--cursor-font-family`, else `--vscode-font-family`, else system sans |
| --cursor-font-family-mono | `--monaco-monospace-font`, else system monospace |
| font-size 2xs / xs / sm / base / lg / xl / 2xl / 3xl | 10 / 11 / 12 / 13 / 14 / 17 / 19 / 22 px |
| --cursor-font-size-transcript | 15px (chat only) |
| line-height 2xs / xs / sm / base / lg / xl / 2xl / 3xl | 12 / 14 / 16 / 18 / 22 / 21 / 26 / 26 px |
| letter-spacing 2xl / 3xl / base / lg / sm / xl / xs | -0.46 / -0.26 / -0.08 / -0.15 / 0 / 0.08 / 0.07 px |
| font weight normal / medium / semibold / bold | 400 / 500 / 600 / 700 |
| smoothing (webkit / moz) | antialiased / grayscale |

### 1.10 Shadows

| token | value |
| --- | --- |
| --cursor-shadow-primary | black at 20% |
| --cursor-shadow-secondary / tertiary | primary at 60% / 30% |
| --cursor-box-shadow-base | 0 0 8px 2px at shadow-primary |
| --cursor-box-shadow-soft | 0 0 8px 2px at shadow-tertiary |
| --cursor-box-shadow-sm | 0 2px 8px at shadow-secondary |
| --cursor-box-shadow-popup | three layers: 0 3px 8px, 0 2px 5px, 0 1px 1px, all at shadow-secondary |
| --cursor-box-shadow-lg | inset 0 0 4px white at 5%; 0 0 3px at secondary; 0 16px 24px at tertiary |
| --cursor-box-shadow-xl | inset 0 0 4px white at 5%; 0 0 6px 8px at secondary; 0 24px 16px 6px at tertiary |
| --cursor-box-shadow-workbench | 0 0 8px 2px, widget shadow at 40% |
| --cursor-specular-primary to quaternary | white at 12%, 3%, 2%, 1% |

### 1.11 Component tokens

| token | value |
| --- | --- |
| button primary / hover | accent fill / accent mixed with base 10% |
| button secondary / hover | bg-secondary / bg-secondary-hover |
| command-center background / border / foreground | bg-secondary / stroke-secondary / text-secondary |
| command-center active background / border | bg-secondary-hover / stroke-primary |
| command-center inactive foreground | text-tertiary |
| control disabled background / border / foreground | bg-secondary-disabled / stroke-tertiary / text-quaternary |
| input border / placeholder | stroke-secondary / text-quaternary |
| scrollbar thumb / hover / active | base at 14% / 22% / 26% |
| scrollbar size vertical / horizontal | 14px / 12px |
| titlebar foreground active / inactive | text-secondary / text-tertiary |
| editor line highlight | base at 8% |
| editor selection / inactive / highlight | accent at 42% / 30% / 32% |
| editor indent guide / active | base at 22% / 40% |
| editor bracket-match background / border | success at 22% / base at 52% |
| editor find match / highlight | warn at 72% / 32% |
| editor widget background / border | bg-elevated / stroke-secondary |
| terminal background / selection | chrome / base at 12% |
| terminal ANSI (blue, green, red, yellow, magenta, cyan) | #71AEFF, #41CB7E, #FF6161, #F69F16, #FF6CAC, #5BC6B3 |
| terminal ANSI bright (blue, green, red, yellow, magenta, cyan) | #8FBFFF, #73D697, #FF7F7A, #F9B25A, #FF90BC, #80D1C1 |

## 2. Parts

Notation: VS Code value is from this repo (1.151) unless marked 1.147. "(not set)" means VS Code 1.151 sets no value for that selector and Cursor adds one. Selectors are the ones OPX would target; they exist in both code bases. Where Cursor equals VS Code 1.147 or older, the part changed only in 1.151, so OPX overrides back.

### 2.1 Title bar and command center

Cursor's default layout has no title bar (see section 4); these rules apply when it is shown.

| element | VS Code value | Cursor value | selector |
| --- | --- | --- | --- |
| toolbar gap | gap 4px | gap 2px | `.part.titlebar > .titlebar-container .monaco-toolbar .actions-container` |
| right toolbar padding | padding-right 4px | padding-right 8px | `.part.titlebar > .titlebar-container > .titlebar-right > .action-toolbar-container` |
| left / center / right region | (not set) | widths 20% / 60% / 20%, centre margin 0 10px, left and right flex-grow 2 | `.part.titlebar > .titlebar-container > .titlebar-left`, `-center`, `-right` |
| command center pill | margin 0 6px (radius from VS Code) | border-radius 6px on all four corners | `.part.titlebar ... .command-center .action-item.command-center-center` |
| command center text colour | inherit | `titleBar.activeForeground` | `.part.titlebar ... .command-center ... .action-item` |
| app icon order | 1 | 0 | `.part.titlebar > .titlebar-container > .titlebar-left > .window-appicon` |
| title bar font | (not set) | `--cursor-font-family`, else VS Code font family | `.part.titlebar` |
| action separator | (not set) | background stroke-tertiary (important) | `.part.titlebar .monaco-action-bar .action-item .action-label.separator` |
| menubar item title | (VS Code) | radius 5px, padding 0 8px | `.menubar-menu-title` |
| menubar overflow button | (VS Code) | height 22px, width 22px, padding 0 8px | `.menubar .toolbar-toggle-more` |

### 2.2 Activity bar

Geometry is stock: width 48, action height 48, icon 24px. Only small diffs against 1.151.

| element | VS Code value | Cursor value | selector |
| --- | --- | --- | --- |
| part width | `var(--activity-bar-width, 48px)` | literal 48px | `.monaco-workbench .part.activitybar` |
| action label size | tokens, 48 x 48 | literal 48 x 48 | `.activitybar > .content :not(.monaco-menu) > .monaco-action-bar .action-label` |
| icon size | `var(--activity-bar-icon-size, 24px)` | literal 24px | `... .action-label.codicon` |
| badge | (not set in 1.151 diff) | radius 20px, 9px font, weight 600, height 16px, line-height 16px, padding 0 4px | `... .badge .badge-content` |
| badge glyph size | 13px | 12px | `... .badge .codicon.badge-content` |
| active indicator | border-left 2px, full height | same | `... .action-item.checked .active-item-indicator:before` |
| composite tab (side/aux bar) | (not set) | padding 2px 10px, border-radius 0 for sidebar and auxiliary bar tabs | `.pane-composite-part > .title > .composite-bar-container > .composite-bar > .monaco-action-bar .action-item` |
| focus indicator | border-top 1px | border-top 2px, `focusBorder` colour | `... .action-item:focus .active-item-indicator:before` |
| background / foreground colour | Dark Modern #181818 / #D7D7D7 | #141414 / #F5F5F5BD | theme keys (section 3) |

### 2.3 Side bar and view headers

| element | VS Code value | Cursor value | selector |
| --- | --- | --- | --- |
| pane header height | `var(--pane-header-size)` | 22px literal | `.monaco-pane-view .pane > .pane-header` |
| pane header font | 11px, bold (1.151 tokens) | 11px, weight 700; title 11px | `.monaco-pane-view .pane > .pane-header h3.title` |
| header description | (not set) | opacity .6, margin-left 10px, weight 400, no uppercase | `.monaco-pane-view .pane > .pane-header .description` |
| header actions | (not set in diff) | margin-left auto, margin-right 8px; item margin-right 4px; label padding 2px | `.monaco-pane-view .pane > .pane-header > .actions` |
| title actions label | (not set) | padding 2px | `.part > .title > .title-actions .action-label` |
| title actions padding | padding-left 8px | padding-left 5px | `.part > .composite.title > .title-actions` |
| title label | font-weight normal | 400 | `.part > .title > .title-label h2` |
| pane header select | min-height 24px | min-height 18px, min-width 110px, padding 2px 23px 2px 8px | `.monaco-pane-view .pane > .pane-header .action-item .monaco-select-box` |
| welcome content | padding 0 20px 1em 20px | padding 0 20px 1em (same value) | `.pane > .pane-body .welcome-view-content` |
| section header colour | `#181818` base | #141414 background, foreground #F5F5F5BD | theme keys |

### 2.4 Explorer tree and list rows

Row height is 22px in JS (`ITEM_HEIGHT`), unchanged. Cursor does not round list rows in the classic workbench.

| element | VS Code value | Cursor value | selector |
| --- | --- | --- | --- |
| explorer row height / line-height | 22px | 22px | `.explorer-folders-view .explorer-item` |
| explorer row left padding | (VS Code) | padding-left 4px | `.explorer-folders-view .monaco-list-row` |
| explorer count badge | (VS Code) | margin-left 5px | `.explorer-folders-view .monaco-list-row .explorer-item .monaco-count-badge` |
| count badge | padding 3px 5px, weight normal | padding 3px 6px, weight 400 | `.monaco-count-badge` |
| custom tree row | (not set) | padding-left 0, padding-right 12px; item height and line-height 22px, padding-left 3px | `.customview-tree .monaco-list .monaco-list-row` |
| custom tree checkbox | (VS Code) | 16px square, margin 3px 6px 3px 0 | `... .custom-view-tree-node-item-checkbox` |
| list hover / selection / focus | (not set in Dark Modern) | #F5F5F514 / #F5F5F514 / #F5F5F524 (list.hoverBackground, activeSelectionBackground, focusBackground) | theme keys |
| indent guides | (not set) | #F5F5F533 active, #F5F5F514 inactive | `tree.indentGuidesStroke`, `tree.inactiveIndentGuidesStroke` |
| type-filter box | (VS Code) | input height 23px, padding 2px 4px | `.monaco-tree-type-filter-input .monaco-inputbox` |

### 2.5 Editor tabs and breadcrumbs

Tab height is JS (35 normal, 22 compact), unchanged. Tab rules equal VS Code 1.147 (tab label 13px, padding-left 10px, action slot 28px wide with a 16px glyph and 2px padding).

| element | VS Code value | Cursor value | selector |
| --- | --- | --- | --- |
| tab fit width | width 120px | fit-content (min-width fit-content) | `.part.editor > .content .editor-group-container > .title .tabs-container > .tab.sizing-fit` |
| tab actions bar | padding 0 8px 0 4px | padding 0 8px 1px, gap 8px, align-items center, box-sizing border-box | `... .title .editor-actions` |
| editor-actions toolbar container | (not set) | flex 1, min-width 0, padding-right 8px, width 100% | `... .editor-group-container-toolbar .actions-container` |
| divider between tabs and layout actions | (not set) | 1px wide, 16px tall, stroke-tertiary, margin-right 8px | `... .action-toolbar-container.in-editor-tabs` |
| breadcrumbs control | line-height `--editor-group-tab-height` | line-height 28px, min-height 28px, align-items center | `.part.editor > .content .editor-group-container > .title.breadcrumbs .breadcrumbs-control` |
| breadcrumbs strip | (not set) | height 21px, line-height 18px | `.monaco-breadcrumbs` |
| below-tabs breadcrumb item | (VS Code) | max-width 80% | `... .breadcrumbs-below-tabs .breadcrumbs-control .monaco-breadcrumb-item` |
| tab colours (dark) | active #1F1F1F, inactive #181818, active border-top #0078D4, hover #1F1F1F | active #191919, inactive #141414, active border-top transparent, hover #F5F5F514, tab border #F5F5F51F | theme keys |
| tab foreground | #FFFFFF / #9D9D9D | #F5F5F5 / #F5F5F5BD | `tab.activeForeground` / `tab.inactiveForeground` |
| tabs strip | background #181818, border #2B2B2B | #141414, border #F5F5F514 | `editorGroupHeader.tabsBackground`, `.tabsBorder` |
| breadcrumb colours | (not set) | foreground #F5F5F599, focus #F5F5F5, background #191919 | `breadcrumb.*` |
| settings tabs label | font-size 11px | 12px, padding 7px 8px 6.5px | `.settings-tabs-widget > .monaco-action-bar .action-item .action-label` |

### 2.6 Editor (scrollbar, minimap, sticky scroll, widgets)

| element | VS Code value | Cursor value | selector |
| --- | --- | --- | --- |
| scrollbar slider | VS Code tokens | slider colours `#F5F5F524` / hover `#F5F5F533` / active `#F5F5F533`; scrollbar shadow transparent | `.monaco-scrollable-element > .scrollbar > .slider` |
| scrollbar fade | 800ms | .8s | `.monaco-scrollable-element > .invisible.fade` |
| minimap z-index | 4 | 11 | `.monaco-editor .minimap` |
| minimap shadow | `--vscode-shadow-md` | scrollbar shadow inset -6px 0 6px -6px | `.monaco-editor .minimap-shadow-visible` |
| minimap slider fade | 100ms | .1s, opacity 0 until hover | `.monaco-editor .minimap.slider-mouseover .minimap-slider` |
| minimap autohide | (n/a) | opacity 0, .5s transition, 1 on hover | `.minimap.autohide` |
| minimap colours | (not set) | background #191919; slider #F5F5F50F / hover #F5F5F514 / active #F5F5F524 | `minimap.*`, `minimapSlider.*` |
| sticky scroll | (not set background) | background `editorStickyScroll.background`; border-bottom 1px `editorStickyScroll.border` (#F5F5F514) | `.monaco-editor .sticky-widget` |
| find widget shadow | `--vscode-shadow-lg` | 0 0 8px 2px at widget shadow (#00000066) | `.monaco-editor .find-widget` |
| find match | #9E6A03 | #13BAA53D; highlight #13BAA524 | theme keys |
| suggest widget | radius `cornerRadius-large` | radius 3px, width 430px | `.monaco-editor .suggest-widget` |
| editor hover | radius `cornerRadius-large`, shadow `shadow-lg` | radius 3px | `.monaco-editor .monaco-hover` |
| post-edit widget / dictation shadow | `shadow-lg` | 0 0 8px 2px at widget shadow / 0 4px 8px at widget shadow | `.post-edit-widget`, `.monaco-editor .editor-dictation-widget` |
| diff hidden-lines bar | (VS Code) | height 28px, radius 4px, padding 0 8px, gap 6px, background bg-secondary, hover bg-secondary-hover, .15s transition | `.monaco-editor .diff-hidden-lines .center` |
| editor colours | background #1F1F1F, foreground #CCCCCC, line highlight (none) | background #191919, foreground #F5F5F5, line highlight #2A2A2A, selection #F5F5F514, cursor #F5F5F5 | theme keys |
| line numbers | #6E7681 / active #CCCCCC | #F5F5F55C / #F5F5F5BD | `editorLineNumber.*` |
| find / selection highlight | #ADD6FF26 | #13BAA524 | `editor.selectionHighlightBackground` |

### 2.7 Panel and terminal

| element | VS Code value | Cursor value | selector |
| --- | --- | --- | --- |
| panel background / border | #181818 / #2B2B2B | #141414 / #F5F5F514 | `panel.background`, `panel.border` |
| panel title active border | #0078D4 | transparent (#0B0B2D00) | `panelTitle.activeBorder` |
| panel title colours | #CCCCCC / #9D9D9D | #F5F5F5 / #F5F5F5BD | `panelTitle.activeForeground` / `.inactiveForeground` |
| filter box max width | 200px | 400px | `.panel > .title .monaco-action-bar .action-item.viewpane-filter-container` |
| terminal left padding | `--vscode-spacing-size200` | 20px literal (scrollable element margin-left -20px) | `.xterm`, `.xterm .xterm-scrollable-element` |
| terminal wrapper | (not set) | flex-direction column | `.pane-body.integrated-terminal .terminal-wrapper` |
| terminal needs-attention dot | (n/a) | 6px circle, accent icon colour, right 8px, top 4px | `.terminal-tabs-entry.terminal-contribution-needs-attention:after` |
| terminal colours | background (not set) | background #141414, foreground #F5F5F5, cursor #F5F5F5, selection #F5F5F524, ANSI palette as in 1.11 but note theme maps ansiBlue #8FBFFF, ansiGreen #73D697, ansiRed #FF7F7A, ansiYellow #F9B25A, ansiCyan #80D1C1, ansiMagenta #FFACCB | theme keys |

### 2.8 Status bar

Height 22px, font-size 12px, line-height 22px: stock.

| element | VS Code value | Cursor value | selector |
| --- | --- | --- | --- |
| first/last visible item padding | 2px | 7px | `.part.statusbar > .items-container > .statusbar-item.left.first-visible-item`, `.right.last-visible-item` |
| compact item label margin | 5px | 3px | `... .statusbar-item.compact-left > .statusbar-item-label` (and `compact-right`) |
| item with own background, label padding | 8px | 10px | `... .statusbar-item.has-background-color > .statusbar-item-label` |
| item codicon size | (inherit) | 14px | `... .statusbar-item span.codicon` |
| item label margin | 3px | 3px | `... .statusbar-item > .statusbar-item-label` |
| colours | background #181818, foreground #CCCCCC, border #2B2B2B | background #141414, foreground #F5F5F599, border #F5F5F514 | `statusBar.*` |
| item hover / active | #F1F1F133 / (not set) | #F5F5F514 / #F5F5F524 | `statusBarItem.hoverBackground`, `.activeBackground` |
| debugging / remote | #0078D4 blue | #141414 (no coloured status bar) | `statusBar.debuggingBackground`, `statusBarItem.remoteBackground` |

### 2.9 Quick input and command palette

| element | VS Code value | Cursor value | selector |
| --- | --- | --- | --- |
| widget radius | `cornerRadius-xLarge` | 8px (a second rule gives 6px for the standalone editor) | `.quick-input-widget` |
| widget shadow | `shadow-xl` | `--cursor-box-shadow-xl` | `.quick-input-widget` |
| widget border | (VS Code) | none | `.quick-input-widget` |
| widget width | 600px | `var(--quick-input-width)`, max-width 80vw | `.quick-input-widget` |
| header padding | 6px 6px 4px 6px | 8px 6px 2px | `.quick-input-header` |
| list row radius | 3px | 6px | `.quick-input-list .monaco-list-row` |
| list row margin | (not set) | 0 5px | `.quick-input-list .monaco-list-row` |
| list scroll padding | 0 6px | 0 | `.quick-input-list .monaco-scrollable-element` |
| list max height | `calc(20 * 22px)` | 440px | `.quick-input-list .monaco-list` |
| list bottom padding | 7px | 5px | `.quick-input-list .monaco-list` |
| entry action bar margin-top | 1px | 2px | `.quick-input-list .quick-input-list-entry-action-bar` |
| titlebar radius | inherit | 5px top corners | `.quick-input-titlebar` |
| focused match highlight colour | `quickInputList.focusHighlightForeground` | `list.focusHighlightForeground` | `.quick-input-list .monaco-list-row.focused .highlight` |
| action list (code actions) | radius `cornerRadius-large`, background `menu.background`, padding 4px | radius 5px, background `editorActionList.background`, border `editorWidget.border`; row radius 4px, padding 0 10px, gap 8px; group header 12px | `.action-widget` |

### 2.10 Hover and context menus

Context menu CSS is injected by JS, not in the stylesheet.

| element | VS Code value | Cursor value | selector |
| --- | --- | --- | --- |
| menu container | radius `cornerRadius-large`, 1px border, frosted-glass layers | radius 5px, font-size 13px, min-width 160px, no frosted glass | `.monaco-menu` |
| menu list padding | 4px 0 | (not set) | `.monaco-menu .monaco-action-bar.vertical` |
| menu item | height 24px, margin 0 4px | height 2em, margin 0 4px, radius 4px | `.monaco-menu .monaco-action-bar.vertical .action-menu-item` |
| separator | margin 5px 0 | 1px bottom border `menu.separatorBackground`, height 0 | `.monaco-menu .monaco-action-bar.vertical .action-label.separator` |
| menu open animation | fadeIn .083s plus scale motion | fadeIn 0.083s only | `.context-view.monaco-menu-container` |
| menu colours | background #1F1F1F, separator #454545 | background #141414, foreground #F5F5F5BD, separator #F5F5F514 | `menu.*` |
| menu item (editor action list) | (n/a) | radius 4px, 13px, line-height 26px, padding 0 10px, gap 8px | `.monaco-menu-option` |
| hover paragraph margin | 0 | 8px 0 | `.monaco-hover p` |
| hover rule | (not set) | margin 4px -8px -4px | `.monaco-hover hr` |
| hover fade | 100ms | .1s | `.monaco-hover.fade-in` |
| hover link colour | `editorHoverWidget.linkForeground` | `textLink.foreground` | `.monaco-editor .monaco-hover a` |
| hover colours | (not set) | background #141414, border #F5F5F533, foreground #F5F5F5 | `editorHoverWidget.*` |
| blame hover (Cursor only) | n/a | backdrop blur 8px, radius 8px, max 420 x 520px, font 12px | `.monaco-hover.cursor-blame-gutter-hover` |

### 2.11 Notifications

| element | VS Code value | Cursor value | selector |
| --- | --- | --- | --- |
| list container | background `notifications.background`, radius (VS Code) | background `dropdown.background`, radius 0, shadow `--cursor-box-shadow-base`, width 340px | `.notifications-list-container` |
| center position | bottom 29px, right 7px, radius `cornerRadius-small` | bottom 33px, right 11px, radius 4px | `.monaco-workbench > .notifications-center` |
| item padding | 10px 5px | 8px; main-row gap 6px | `.notifications-list-container .notification-list-item` |
| message | (not set) | 13px, colour `notifications.foreground` | `... .notification-list-item-message` |
| source | 12px | 11px, opacity .7 | `... .notification-list-item-source` |
| buttons | margin 4px 5px | margin 4px; button radius 4px, 12px, padding 4px 10px, no border | `... .notification-list-item-buttons-container .monaco-text-button` |
| toast | radius 4px | radius 6px, backdrop blur 40px, background `dropdown.background` | `.monaco-workbench > .notifications-toasts .notification-toast-container > .notification-toast` |
| toast motion | transform and opacity 300ms ease-out | same | same |
| colours | background #1F1F1F, border #2B2B2B | background #141414, border #F5F5F514, link #5BC6B3 | `notifications.*` |

### 2.12 Buttons, inputs, dropdowns, checkboxes

| element | VS Code value | Cursor value | selector |
| --- | --- | --- | --- |
| text button | padding 4px 8px, radius 4px, 12px | padding 5px, radius 4px, 12px, weight 500, line-height 16px | `.monaco-text-button` |
| short-label button | padding 0 4px | padding 1px 4px | `.monaco-text-button.monaco-text-button-with-short-label` |
| button focus outline | (VS Code) | outline-offset 2px | `.monaco-text-button:focus` |
| button disabled | opacity .4 | opacity .4 | `.monaco-button.disabled` |
| dropdown button | (VS Code) | radius 0 4px 4px 0, no left border | `.monaco-button-dropdown > .monaco-button.monaco-dropdown-button` |
| button colours | background #0078D4, hover #026EC1, secondary #00000000 | background #1372DA, hover #288AFC, secondary #F5F5F524, secondary hover #F5F5F533 | `button.*` |
| input box | radius 4px | radius 2px; inner padding 4px 6px | `.monaco-inputbox` |
| input colours | background #313131, border #3C3C3C | background #191919, border #F5F5F533 | `input.*` |
| input validation message | (VS Code) | 12px, line-height 17px, padding .4em | `.monaco-inputbox-container .monaco-inputbox-message` |
| find input | (VS Code) | font 13px | `.monaco-findInput .monaco-inputbox` |
| toggle / checkbox | border `strokeThickness` 1px | border 1px transparent, radius 3px, 20px; checkbox variant 18px, radius 3px, margin-right 9px | `.monaco-custom-toggle`, `.monaco-custom-toggle.monaco-checkbox` |
| settings checkbox (Cursor only) | n/a | background bg-secondary, border 1px stroke-secondary; xsmall uses `input.background`, weight 600; focus-visible border stroke-primary | `.cursor-setting-value-checkbox` |
| select box | radius `cornerRadius-small` | radius 2px (mac 5px); dropdown radius 3px; option padding-left 3.5px | `.monaco-select-box`, `.monaco-select-box-dropdown-container` |
| split dropdown | radius `cornerRadius-medium` for action labels | radius 5px | `.monaco-dropdown-with-primary`, `.monaco-action-bar .action-label` |
| dropdown colours | background #313131, border #3C3C3C | #191919, #F5F5F514 | `dropdown.*` |
| focus ring | outline 1px focusBorder | `focusBorder` #F5F5F533 in theme; token layer ring 2px accent offset 2px | `focusBorder`, `--cursor-focus-ring-*` |
| partial hover button | n/a | radius 4px, padding 2px 6px, secondary variant background stroke-secondary, hover stroke-primary, transitions 100ms | `.partialHoverButton` |

### 2.13 Settings editor

| element | VS Code value | Cursor value | selector |
| --- | --- | --- | --- |
| content max width | 1400px | 1200px | `.settings-editor > .settings-header`, `.settings-toc-wrapper`, `.monaco-tl-contents` |
| header margin | auto | 12px auto auto | `.settings-editor > .settings-header` |
| header controls | (not set) | height 32px, border-bottom 1px | `.settings-editor > .settings-header > .settings-header-controls` |
| group title padding | 10px | 10px 10px 10px 15px | `.settings-group-title-label` |
| markdown code | 11px | 12px | `.setting-item-markdown code` |
| list buttons | (not set) | padding 2px 14px | `.setting-item-list .monaco-text-button` |
| list object value | width 60% | 100% | `.setting-list-object-value` |
| list object input | max-width unset | 320px | `.setting-list-object-input` |
| Cursor settings sidebar (Cursor only) | n/a | width clamp(100px, 25%, 200px), gap 12px, padding-top 48px; cell radius 6px, 12px, padding 4px 6px, gap 6px, line-height 16px; avatar 28px circle | `.cursor-settings-sidebar`, `-cell`, `-avatar` |
| row text gap / section header gap | n/a | spacing-0-25 / spacing-2 | `--cursor-settings-row-text-gap`, `--cursor-settings-section-header-gap` |

### 2.14 Scrollbars

| element | VS Code value | Cursor value | selector |
| --- | --- | --- | --- |
| slider colours (dark) | (not set) | #F5F5F524, hover #F5F5F533, active #F5F5F533 | `scrollbarSlider.*` |
| token layer thumb | n/a | base at 14%, hover 22%, active 26% | `--cursor-scrollbar-thumb-*` |
| visible fade-in | opacity 100ms linear | .1s linear | `.monaco-scrollable-element > .visible` |
| invisible fade-out | 800ms linear | .8s linear | `.monaco-scrollable-element > .invisible.fade` |
| edge shadows | VS Code | top 3px, left 3px, inset 6px blur using `scrollbar.shadow` (transparent in Cursor) | `.monaco-scrollable-element > .shadow.*` |
| sizes | 14 / 12 | 14 / 12 | `--cursor-scrollbar-vertical-size`, `-horizontal-size` |

## 3. Theme colours (Cursor Dark, id "Cursor Dark")

File `extensions/theme-cursor/themes/cursor-dark-color-theme.json`; 288 workbench keys differ from or are added beyond VS Code Dark Modern. Semantic highlighting on, 115 token rules. Values are from the file. Aside: the package labels these themes "Grok Build ..." in the picker; the ids are "Cursor Dark" and so on. Ten variants ship: Dark, Dark Classic, Dark Midnight, Dark Cool, Dark Colorblind, Dark High Contrast, Light, Light Warm, Light Colorblind, Light High Contrast.

Key | Cursor value (Dark Modern value in brackets where VS Code sets one)

Surfaces
- editor.background | #191919 (#1F1F1F)
- activityBar.background, sideBar.background, sideBarSectionHeader.background, panel.background, statusBar.background, titleBar.activeBackground, titleBar.inactiveBackground, editorGroupHeader.tabsBackground, tab.inactiveBackground, terminal.background, debugToolBar.background, statusBar.noFolderBackground | #141414 (Dark Modern #181818 or #1F1F1F)
- tab.activeBackground, tab.activeBorder, tab.unfocusedActiveBorder, editorGutter.background, breadcrumb.background, minimap.background | #191919
- editorWidget.background, menu.background, notifications.background, editorHoverWidget.background, editorSuggestWidget.background, peekViewEditor.background, peekViewResult.background, peekViewTitle.background | #141414
- dropdown.background, input.background, debugExceptionWidget.background | #191919 (#313131)
- editor.lineHighlightBackground, editor.lineHighlightBorder | #2A2A2A

Text and icons
- foreground, editor.foreground, input.foreground, dropdown.foreground, tab.activeForeground, panelTitle.activeForeground | #F5F5F5 (#CCCCCC or #FFFFFF)
- descriptionForeground, sideBar.foreground, sideBarTitle.foreground, sideBarSectionHeader.foreground, activityBar.foreground, menu.foreground, editorWidget.foreground, tab.inactiveForeground, panelTitle.inactiveForeground | #F5F5F5BD
- statusBar.foreground, statusBar.noFolderForeground, statusBar.debuggingForeground | #F5F5F599
- titleBar.activeForeground | #F5F5F5A8 (#CCCCCC); titleBar.inactiveForeground | #F5F5F580 (#9D9D9D)
- icon.foreground | #F5F5F580 (#CCCCCC)
- editorLineNumber.foreground | #F5F5F55C (#6E7681); editorLineNumber.activeForeground | #F5F5F5BD
- input.placeholderForeground | #F5F5F55C (#989898)
- textLink.foreground, textLink.activeForeground | #8FBFFF (#4DAAFC)
- textPreformat.foreground, textSeparator.foreground, notificationLink.foreground, list.highlightForeground | #5BC6B3
- errorForeground | #FF7F7A (#F85149); editorError.foreground #FF7F7A; editorWarning.foreground #FF8750

Strokes and focus
- focusBorder | #F5F5F533 (#0078D4)
- widget.border, sash.hoverBorder, pickerGroup.border, tab.border, peekView.border | #F5F5F51F (#313131 or #2B2B2B or #3C3C3C)
- sideBar.border, panel.border, statusBar.border, titleBar.border, notifications.border, editorGroup.border, editorGroupHeader.tabsBorder, editorSuggestWidget.border, dropdown.border, menu.separatorBackground | #F5F5F514
- input.border | #F5F5F533 (#3C3C3C)
- editorHoverWidget.border | #F5F5F533
- widget.shadow | #00000066

Controls
- button.background | #1372DA (#0078D4); button.hoverBackground | #288AFC (#026EC1); button.foreground | #F5F5F5
- button.secondaryBackground | #F5F5F524 (#00000000); button.secondaryHoverBackground | #F5F5F533 (#2B2B2B); button.secondaryForeground | #F5F5F5
- activityBarBadge.background | #ACCFFF (#0078D4); activityBarBadge.foreground | #141414
- badge.background | #141414 (#616161); badge.foreground | #F5F5F5A8
- progressBar.background | #0D9A57 (#0078D4)
- inputOption.activeBackground | #F5F5F524 (#2489DB82); inputOption.activeBorder | #14141400
- inputValidation error / warning / info backgrounds | #391D1F / #382A18 / #18302D; borders #FF6161 / #F69F16 / #5BC6B3
- commandCenter.background | #F5F5F514; commandCenter.border | #F5F5F514; commandCenter.foreground | #F5F5F5BD; commandCenter.activeBackground #F5F5F524; commandCenter.activeBorder #F5F5F51F; commandCenter.inactiveBorder #F5F5F514; commandCenter.inactiveForeground #F5F5F599
- scrollbarSlider.background / hoverBackground / activeBackground | #F5F5F524 / #F5F5F533 / #F5F5F533; scrollbar.shadow #00000000
- minimapSlider.background / hoverBackground / activeBackground | #F5F5F50F / #F5F5F514 / #F5F5F524

Lists
- list.hoverBackground, list.activeSelectionBackground, list.inactiveSelectionBackground, list.dropBackground | #F5F5F514
- list.focusBackground | #F5F5F524
- list.hoverForeground, list.activeSelectionForeground, list.inactiveSelectionForeground, list.focusForeground | #F5F5F5
- menubar.selectionBackground | #F5F5F514
- tree.indentGuidesStroke | #F5F5F533; tree.inactiveIndentGuidesStroke | #F5F5F514
- tab.hoverBackground | #F5F5F514 (#1F1F1F); tab.activeBorderTop | #FCFCFC00 (#0078D4); panelTitle.activeBorder | #0B0B2D00 (#0078D4)

Editor
- editor.selectionBackground, editor.inactiveSelectionBackground | #F5F5F514
- editor.selectionHighlightBackground, editor.rangeHighlightBackground, editor.findMatchHighlightBackground | #13BAA524
- editor.findMatchBackground | #13BAA53D (#9E6A03)
- editor.wordHighlightBackground #F5F5F524; wordHighlightStrongBackground #F5F5F50F
- editorIndentGuide.background1 | #F5F5F514 (#404040); activeBackground1 | #F5F5F533 (#707070)
- editorGutter.addedBackground #0D9A57 (#2EA043); modifiedBackground #F69F16 (#0078D4); deletedBackground #FF7F7A (#F85149)
- editorBracketHighlight 1 to 6 | #C6DEFF, #8FBFFF, #71AEFF, #FFC6DA, #FF90BC, #FF6CAC
- diffEditor.insertedLineBackground #14C16F24; insertedTextBackground #00B06838; removedLineBackground #FE324138; removedTextBackground #FE324157
- editorOverviewRuler.border | #FCFCFC00 (#010409)
- editorInlayHint.foreground #F5F5F5BD; background transparent
- gitDecoration added #73D697, deleted #FF7F7A, modified #F69F16, untracked #80D1C1, ignored #F5F5F599

Terminal
- terminal.foreground #F5F5F5; background #141414; selectionBackground #F5F5F524; ansiBlack #1F1F1F; ansiRed #FF7F7A; ansiGreen #73D697; ansiYellow #F9B25A; ansiBlue #8FBFFF; ansiMagenta #FFACCB; ansiCyan #80D1C1; ansiWhite #DBDBDB; ansiBright Black #F5F5F5AD, Red #FF6161, Green #41CB7E, Yellow #F69F16, Blue #71AEFF, Magenta #FF6CAC, Cyan #5BC6B3, White #F5F5F5

Status bar
- statusBarItem.hoverBackground #F5F5F514 (#F1F1F133); activeBackground #F5F5F524; prominentBackground #F5F5F514 (#6E768166); remoteBackground #141414 (#0078D4); remoteForeground #F5F5F5BD (#FFFFFF); statusBar.debuggingBackground #141414 (#0078D4)

Light theme main surfaces for reference: foreground #1C1C1C, editor and tab.active #FFFFFF, sideBar, activityBar, titleBar, statusBar, panel, menu, notifications, editorWidget #FCFCFC, button #1680F3, focusBorder #1C1C1C33, widget.border #1C1C1C1F, list hover and selection #1C1C1C14, input.border #1C1C1C33, scrollbarSlider #1C1C1C24, commandCenter.background #1C1C1C14.

Syntax of the chat code blocks (token layer, dark; the editor theme differs, see `CURSOR_STUDY.md` section 9): keyword #82D2CE, function #EFB080, string #E394DC, number #EBC88C, constant and type #F8C762, comment #E4E4E45E, variable and foreground #D6D6DD, link #87C3FF.

## 4. What Cursor hides or removes, and OPX decision

User rule: nothing is removed from OPX. Every item below is marked "OPX keeps it".

| Cursor change | evidence | OPX |
| --- | --- | --- |
| Title bar removed by default (class `no-titlebar-layout`): panes grow to full height, a 35px top padding keeps traffic lights clear, the status bar is pinned at 22px | rules on `body.no-titlebar-layout` for `.part.sidebar`, `.part.panel`, `.part.auxiliarybar`, `.part.editor`, `.part.statusbar` | OPX keeps it: the title bar, menu bar, and command center stay; this look is optional layout only |
| Layout actions moved into the editor tab row (divider 1px by 16px before them) | `.action-toolbar-container.in-editor-tabs` | OPX keeps it: the title bar layout controls stay |
| Auxiliary-bar title and pane headers hidden in the no-title layout | `body.no-titlebar-layout .part.auxiliarybar .pane > .pane-header`, `> .header-or-footer` set to display none | OPX keeps it: headers stay visible |
| Side bar merged into a "unified sidebar" part | class `unifiedsidebarvisible`, `.part.unifiedsidebar` | OPX keeps it: separate activity bar, side bar, and auxiliary bar stay |
| Activity bar bordered variant dropped, and hover/focus pseudo-elements of composite-bar items hidden | `.activitybar.bordered:before`, `.composite-bar > .monaco-action-bar .action-item:before/:after` | OPX keeps it: activity bar items keep their indicators |
| Tab active top border drawn transparent (`tab.activeBorderTop` #FCFCFC00), panel active border transparent, status bar not coloured for debugging or remote | theme keys (section 3) | OPX keeps it: OPX may keep these accents on, because transparent borders only restyle |
| Breadcrumb rows moved below tabs, last separator hidden | `.breadcrumbs-below-tabs`, `.monaco-breadcrumb-item:last-child .codicon:last-child` set to display none | OPX keeps it: breadcrumbs stay |
| Context menu frosted glass and menu open scale motion absent | menu stylesheet comparison | OPX keeps whatever VS Code 1.151 provides; Cursor only lacks it |
| Cursor does not ship VS Code 1.151's `.modern-ui` class or the `cornerRadius`, `shadow`, `spacing-size` tokens | no rule uses them | OPX keeps the tokens and overrides values only |
| Microsoft account, Copilot, and Marketplace entries replaced with Cursor's own | product.json (`aiConfig`), no config defaults set | OPX keeps all VS Code parts; accounts and gallery follow the repo rules (Open VSX, no Microsoft telemetry) |

## 5. Eight changes that most define the look

1. Single-hue palette: all text, icon, stroke and fill colours are `#F5F5F5` at fixed alpha (74/62/36 text; 20/12/8/4 strokes; 8/14 fills).
2. Flatter, darker chrome: chrome `#141414` for activity bar, side bar, panel, status bar and title; editor `#191919`; tab bar and status bar share the chrome colour.
3. Borders are 1px white at 8 percent (`#F5F5F514`) everywhere; no coloured status bar and no coloured active tab line.
4. List hover, selection and focus are quiet greys (8 percent, 8 percent, 14 percent), not blue.
5. Smaller radii: inputs 2px, buttons 4px, quick input 8px, menus 5px, quick input rows 6px, toasts 6px (instead of VS Code 1.151's token-based larger radii).
6. Soft diffuse shadows (`0 0 8px 2px` at 20 percent black) on notifications and widgets; quick input uses a layered XL shadow.
7. No default title bar; the command center pill, if shown, has 6px radius and a 8 percent fill.
8. Tight button and control sizing: 12px text, weight 500 buttons with 5px padding, status bar items at 12px with 7px edge padding.

## 6. Not measured

- JS-set sizes: tab height (35), row height (22) were read from the Cursor JS, but fonts and densities set by settings defaults were not checked.
- Light-mode CSS derivations beyond the theme file; no light token table exists in the token layer.
- The glass-mode stylesheet `workbench.glass.main.css` (the agents window) was not analysed.
- Hover states and the exact compound radius of the whole window frame need a running app.
- Most rules differ only because Cursor's stylesheet predates VS Code 1.151's polish; I could not separate "Cursor chose this" from "Cursor did not take the newer VS Code change" for generic widgets, except where `--cursor-*` variables are used directly.
