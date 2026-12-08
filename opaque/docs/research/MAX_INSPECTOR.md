# Max 9 Inspector Research

Data: extracted from Max 9's refpage XML (15 objects, 341 attributes).

This document describes how Max 9's inspector is organised and behaves, based on the reference XML files shipped with Max 9. All data comes from reading the refpage XML files and `maxinterface.json`. No Max code or text was copied; only the attribute data (names, labels, categories, styles, defaults, basic flags) was extracted.

## 0. Observed in Max 9 itself (2026-11-20, Windows, dark theme)
Checked by driving Max 9 with a small patch (slider, number, cycle~, gain~, toggle). **Where this section and
the sections below disagree, this section wins.**

**Where and how it opens**
- Ctrl+I with an object selected opens the inspector **docked in the right sidebar** of the patcher window
  (not a floating window). A vertical icon strip sits between the canvas and the sidebar (search, info, docs,
  list, snapshot, mixer).
- Header: the object's class in bold, then "inspector" in light weight ("**slider** inspector"). With several
  objects selected the header is just "inspector". The header text turns orange while the inspector has focus.
- To the right of the header: a Filter box (magnifier icon, placeholder "Filter") and a close button.

**Tabs**
- Four tabs: **Basic · Layout · Recent · All▾**. The active tab's label is orange; the others are white.
  All has a small dropdown arrow.
- **Basic**: only rows flagged `basic`, plus the Description and Name rows (Info View Text, Info View Title,
  Scripting Name). Rows inside a category keep their `order` (slider: Range, Output Minimum, Output Multiplier
  — not alphabetical).
- **Layout**: position and presentation rows only (Hide on Lock, Include in Background, Include in
  Presentation, JS Painter File, Patching Rectangle, Presentation Rectangle, Value Popup, Popup Label).
- **All**: every row; **categories in alphabetical order** (Appearance, Behavior, Color, Description, Name,
  Parameter, Value…) and **rows alphabetical by label** inside each category.
- Recent: the recently edited rows (not exercised yet).

**Rows**
- Each category is a collapsible header with a ▼ triangle, bold label, darker background.
- Rows: label on the left (about 45% of the width), editor on the right; alternate rows are striped in two
  dark greys, and the striping continues below the last row to the bottom of the panel.
- Editors seen: checkbox (empty square; checked shows ☒), enum as "▲▼ value" (up/down arrows then the
  current choice), number as plain text ("128.", "0." — floats always show a trailing dot), rectangle as four
  numbers ("40. 40. 20. 140."), colour as a wide rounded pill filled with the colour, text attributes as a
  rounded **edit** button (Hint, Info View Text), files as a rounded **choose** button (JS Painter File).
- **Disabled rows** are drawn in grey text when another setting makes them meaningless (number: "Number of
  Decimal Places" is grey while Display Format is Decimal (Integer)).
- **Modified values**: a row whose value differs from the default gets a **bullet "•" before its label**
  ("• Thickness") — not bold text.
- The selected row is highlighted in blue. Hovering a row shows a small **ⓘ** button after the label (the
  attribute's help).
- Editing a number: double-click the value, type, Enter. The change applies at once to the object on the
  canvas.

**Several objects selected**
- Only the attributes the selected objects **share** are listed.
- The values shown are the **first object's** (no "mixed" marker); editing a row sets it on all of them.

**Filter**
- Typing filters live by label (substring, case-insensitive: "col" → Background Color); empty categories are
  hidden; a clear (×) button appears in the box.

**Not yet checked:** the All▾ dropdown, the right-click menu on a row, the Recent tab, the patcher inspector
(nothing selected), colour picker and enum popups, keyboard navigation.

---

## 1. Structure: Inspector Categories and Row Ordering

Max 9 groups inspector rows into **categories**. Each attribute's `<attributelist>` contains a `category` entry (string) and an `order` entry (integer). Categories appear as tabs or sections; rows within a category are sorted by `order` ascending. The `basic` flag (1 = true) marks attributes shown on the **Basic** tab; attributes without `basic` or with `basic=0` appear only on the **All** (or object-specific) tab.

### Categories observed across all inspected objects

| Category | Purpose / Typical Contents |
|----------|----------------------------|
| **Appearance** | Visual layout: orientation, knob shape, thickness, style, display mode, bubble settings, font face/name/size, text justification, border/presentation rectangles |
| **Behavior** | Interaction modes: ignore click, parameter connect, relative/absolute mousing, active/enabled, mouse output mode, send on click/up |
| **Color** | RGBA colors: background, border, text, element, accent, gradient, highlight, knob, needle, curve, stripe, candycane colors |
| **Description** | Metadata: hint, annotation, scripting name, description, digest, file path, info view title, popup label |
| **Value** | Numeric parameters: min, max, range, size, multiplier, offset, float output, clip, increment, scale, frequency, Q, gain, domain, blink time |
| **Parameter** | Max for Live / mapping: parameter enable, parameter mappable, parameter connect |
| **Font** | Font face, font name, font size, text justification (shared box attributes) |
| **Tracking** (number/flonum) | Mouse/keyboard tracking: cantchange, mousefilter/mouseup, outputonclick, send value on mouse up |
| **Style** (multislider) | Display style: setstyle, settype, contdata, compatibility, listresize, signed, candycane |
| **Filter** (filtergraph~) | Per-filter parameters: edit_mode, edit_freq, edit_amp, edit_Q, edit_analog, edit_gainmode, edit_displaydot, edit_filter, constraints |
| **Sliders** (multislider) | Slider count, range, spacing, slider color |
| **Shadow** (multislider) | Shadow alpha, blend, orientation, proportion, per-bar |
| **View** (patcher) | Window/view settings: scrollbars, grid, toolbars, open rect, presentation, clue bar, snap to grid/objects |
| **Editing** (patcher) | Grid size, box animate time, snap to pixel, isolate audio, help sidebar |
| **OSC** (patcher) | OSC send/receive mode, prefix, query, defer, quantization, threshold, UDP port |
| **Name** (jbox) | Scripting name (varname) |

### Basic vs. All tabs
- The **Basic** tab shows only attributes with `basic=1` in their attributelist.
- The **All** tab (or object-named tab) shows every attribute for that object, including inherited jbox attributes.
- Count of basic attributes per object (from the data):

| Object | Basic | Total |
|--------|-------|-------|
| jbox | 0 | 21 |
| slider | 9 | 19 |
| number | 8 | 21 |
| patcher | 8 | 80 |
| multislider | 7 | 39 |
| filtergraph~ | 5 | 42 |
| flonum | 6 | 16 |
| gain~ | 5 | 17 |
| dial | 4 | 19 |
| toggle | 4 | 12 |
| comment | 2 | 11 |
| live.dial | 2 | 21 |
| message | 1 | 7 |
| button | 5 | 10 |
| cycle~ | 0 | 6 |

### Row ordering
- Within each category, rows appear in ascending `order` value.
- Attributes without an explicit `order` appear after those with one (inferred: they default to a high value or document order).
- Category order: not in the data; to be checked in Max 9 itself.

---

## 2. Editor Types (style values)

The `style` attribute on each attribute's attributelist defines the editor widget used in the inspector. Every distinct `style` value found in the data:

| style value | Editor type implied | Example attribute (object) |
|-------------|---------------------|----------------------------|
| `rgba` | Color picker (RGBA, with swatch/preview) | `color` (jbox) |
| `onoff` | Checkbox / toggle | `background` (jbox) |
| `enumindex` | Dropdown / combo box (index-based enum) | `fontface` (jbox) |
| `enum` | Dropdown / combo box (value-based enum) | `fontsize` (jbox) |
| `style` | Style picker (format palette) | `style` (patcher) |
| `paramconnect` | Parameter connection browser (menu of available parameters) | `param_connect` (slider) |
| `font` | Font family picker | `fontname` (jbox) |
| `text_large_onesymbol` | Multi-line text field (large) | `annotation` (jbox) |
| `text_onesymbol` | Single-line text field | `defaultfocusbox` (patcher) |
| `rect` | Rectangle editor (x, y, w, h) | `patching_rect` (jbox) |
| `filtertext` | Text field with forbidden characters filter | `varname` (jbox) |
| `filename` | File picker dialog | `jspainterfile` (jbox) |

**Notes**
- `rgba` attributes often have `preview` (e.g., `rect_fill`, `circle_fill`, `horizontal_lines`, `text_letter`, `side_arch`, `triangle_fill`, `wave`, `multi_line`, `button_background`, `single_line`, `x`) controlling the swatch shape.
- `stylemap` maps the attribute to a named style color (e.g., `color`, `elementcolor`, `accentcolor`, `textcolor_inverse`, `selectioncolor`, `clearcolor`, `bgcolor`, `live_value_arc`, `live_dial_fg`, etc.) so the Format Palette can drive it.
- `enumindex` vs `enum`: `enumindex` stores the selection as an integer index; `enum` stores the symbolic value. Both render as dropdowns.

---

## 3. Common Box Attributes (from jbox.maxref.xml)

These attributes exist on every object (box) in Max. The table shows the attribute name, inspector label, category, editor type (style), default value, and whether it appears on the Basic tab.

| Attribute | Label | Category | Type (style) | Default | Basic |
|-----------|-------|----------|--------------|---------|-------|
| `annotation` | Annotation | Description | `text_large_onesymbol` | — | — |
| `background` | Include in Background | Appearance | `onoff` | `0` | — |
| `color` | Border Color | Color | `rgba` | — | — |
| `fontface` | Font Style | Font | `enumindex` | — | — |
| `fontname` | Font Name | Font | `font` | — | — |
| `fontsize` | Font Size | Font | `enum` | — | — |
| `hidden` | Hide on Lock | Appearance | `onoff` | `0` | — |
| `hint` | Hint | Description | `text_large_onesymbol` | — | — |
| `ignoreclick` | Ignore Click | Behavior | `onoff` | `0` | — |
| `jspainterfile` | JS Painter File | Appearance | `filename` | — | — |
| `patching_rect` | Patching Rectangle | Appearance | `rect` | `0. 0. 100. 0.` | — |
| `presentation` | Include in Presentation | Appearance | `onoff` | `0` | — |
| `presentation_rect` | Presentation Rectangle | Appearance | `rect` | `0. 0. 0. 0.` | — |
| `textcolor` | Text Color | Color | `rgba` | — | — |
| `textjustification` | Text Justification | Font | `enumindex` | — | — |
| `valuepopup` | Value Popup | Description | `onoff` | `0` | — |
| `valuepopuplabel` | Popup Label | Description | `enumindex` | `0` | — |
| `varname` | Scripting Name | Name | `filtertext` | — | — |

**Notes**
- `color` and `textcolor` are dynamic colors (theme-aware); their defaults come from the theme via `dynamiccolor_default` and `stylemap` (inferred).
- `fontface` enum: 0=regular, 1=bold, 2=italic, 3=bold italic (inferred).
- `fontsize` enum: standard point sizes 8–72 (inferred).
- `textjustification` enum: 0=left, 1=center, 2=right (inferred).
- `valuepopuplabel` enum: 0=None, 1=Hint, 2=Scripting Name, 3=Parameter Long Name, 4=Parameter Short Name (inferred).
- `varname` has `unique=1` (must be unique per patcher) and `filterval=".:` (forbidden chars) (inferred).
- `jbox` has **no** attribute with `basic=1` in the data.

---

## 4. Per-Object Inspector Row Lists

For each of five objects, the full row list as the inspector would show it: category → rows in `order` ascending, with label, type (style), and default. Rows with no `order` appear last, in file order.

### 4.1 slider

| Category | Order | Label | Type | Default |
|----------|-------|-------|------|---------|
| **Description** | 4 | Info View Title | (symbol) | — (basic) |
| **Color** | 1 | Background Color | `rgba` | — (basic) |
| | 2 | On Color | `rgba` | — (basic) |
| | 3 | Off Color | `rgba` | — (basic) |
| | 4 | Draw Off Color | `onoff` | `0` |
| | — | Border Color | (atom) | — |
| **Value** | 1 | Float Output | `onoff` | `0` (basic) |
| | 2 | Mousing Mode | `enumindex` | `0` (basic) |
| | 3 | Range | (float) | `128.` (basic) |
| | 4 | Output Minimum | (float) | `0.` (basic) |
| | 5 | Output Multiplier | (float) | `1.` (basic) |
| | — | Use Output Range for Input | `onoff` | `0` |
| **Appearance** | — | Orientation | `enumindex` | `0` |
| | — | Knob Shape | `enumindex` | `0` |
| | — | Thickness | (float) | `100.` |
| | — | Style | `style` | — |
| **Behavior** | 2 | Connect to Parameter | `paramconnect` | — |
| **Parameter** | 5 | Parameter Mode Enable | `onoff` | — |
| | 10 | Visible to Mapping | `onoff` | `1` |

### 4.2 number

| Category | Order | Label | Type | Default |
|----------|-------|-------|------|---------|
| **Description** | 4 | Info View Title | (symbol) | — (basic) |
| **Color** | — | Background Color | `rgba` | — (basic) |
| | — | Text Color | `rgba` | — (basic) |
| | — | Highlighted Triangle Color | `rgba` | — |
| | — | Triangle Color | `rgba` | — |
| | — | Border Color | (atom) | — |
| | — | Highlighted Background Color | (float) | — |
| | — | Highlighted Text Color | (float) | — |
| **Tracking** | — | Can't Change | `onoff` | `0` (basic) |
| | — | Send Value on Mouse Up | `onoff` | `0` (basic) |
| | — | Send Value on Mouse Click | `onoff` | `0` |
| **Appearance** | — | Display Format | `enumindex` | `0` (basic) |
| | — | Number of Decimal Places | (int) | `0` |
| | — | Draw Triangle | `onoff` | `1` |
| | — | Triangle Scale Factor | (float) | `1.` |
| | — | Style | `style` | — |
| **Value** | 1 | Minimum | (atom) | `<none>` (basic) |
| | 2 | Maximum | (atom) | `<none>` (basic) |
| **Behavior** | 2 | Connect to Parameter | `paramconnect` | — |
| **Parameter** | 5 | Parameter Mode Enable | `onoff` | — |
| | 10 | Visible to Mapping | `onoff` | `1` |

### 4.3 toggle

| Category | Order | Label | Type | Default |
|----------|-------|-------|------|---------|
| **Description** | 4 | Info View Title | (symbol) | — (basic) |
| **Color** | — | Background Color | `rgba` | — (basic) |
| | — | Unchecked Color | `rgba` | — (basic) |
| | — | Unchecked Color | `rgba` | — (basic) |
| | — | Border Color | (atom) | — |
| **Behavior** | 2 | Connect to Parameter | `paramconnect` | — |
| **Parameter** | 5 | Parameter Mode Enable | `onoff` | — |
| | 10 | Visible to Mapping | `onoff` | `1` |
| **Appearance** | — | Content Size (Percent) | (float) | `41.67` |
| | — | Style | `style` | — |
| | — | SVG File | (symbol) | `<none>` |
| | — | Check Thickness (Percent) | (float) | `50.` |

### 4.4 gain~

| Category | Order | Label | Type | Default |
|----------|-------|-------|------|---------|
| **Description** | 4 | Info View Title | (symbol) | — (basic) |
| **Color** | — | Background Color | `rgba` | — (basic) |
| | — | Value Color | `rgba` | — (basic) |
| | — | Off Color | `rgba` | — (basic) |
| | — | Border Color | (atom) | — |
| **Value** | — | Log Increment | (float) | `1.071519` |
| | — | Ramp Time (ms) | (float) | `10.` |
| | — | Number of Steps | (int) | `158` (basic) |
| | — | Log Scale Value | (float) | `7.94321` |
| | — | Mousing Mode | `enumindex` | `0` |
| **Appearance** | — | Display Interpolation Inlet | `onoff` | `0` |
| | — | Orientation | `enumindex` | `0` |
| | — | Style | `style` | — |
| | — | Multiple Sliders | `onoff` | `0` |
| **Behavior** | 2 | Connect to Parameter | `paramconnect` | — |
| **Parameter** | 5 | Parameter Mode Enable | `onoff` | — |
| | 10 | Visible to Mapping | `onoff` | `1` |

### 4.5 filtergraph~

| Category | Order | Label | Type | Default |
|----------|-------|-------|------|---------|
| **Description** | 4 | Info View Title | (symbol) | — (basic) |
| **Color** | — | Background Color | `rgba` | — |
| | — | Curve Color | `rgba` | — |
| | — | Selection Color | `rgba` | — |
| | — | Grid Color | `rgba` | — |
| | — | Label Color | `rgba` | — |
| | — | Border Color | (atom) | — |
| | — | Bandwidth Color | (atom) | — |
| | — | Highlight Bandwidth Color | (atom) | — |
| | — | Highlight Foreground Color | (atom) | — |
| | — | Foreground Color | (atom) | — |
| **Value** | -1 | Output Coefficients on Load | `onoff` | `0` |
| | 1 | Frequency Display Range | (float) | `20. 20000.` (basic) |
| | 2 | Frequency Display | `enumindex` | `1` |
| | 3 | Markers When Displaying on a Linear Scale | (float) | `5512.5 11025. 16537.5` |
| | 4 | Markers When Displaying on a Log Scale | (float) | `10. 100. 1000. 10000.` |
| | 5 | Gain Range (linear) | (float) | `0.0625 16.` |
| | 6 | Amplitude Display | `enumindex` | `1` |
| | 7 | Display Phase Spectrum | `onoff` | `0` |
| | — | DeciBel Display | `onoff` | `1` |
| | — | Full-Spectrum Display | `onoff` | `0` |
| | — | Numerical Display | `onoff` | `1` |
| **Appearance** | — | Display Flat Sign | `onoff` | `1` |
| | — | Style | `style` | — |
| **Filter** | 1 | Active Filter(s) | (int) | `1` (basic) |
| | 2 | Currently Selected Filter | `enum` | `0` (basic) |
| | 3 | Filter Type | `enumindex` | — (basic) |
| | 4 | Gain-Enabled | `onoff` | — |
| | 5 | Imitation Analog Flavor | `onoff` | — |
| | 6 | Interactive User Filter | `onoff` | — |
| | 7 | Frequency | (float) | — (basic) |
| | 8 | Amplitude | (float) | — |
| | 9 | Q or S | (float) | — (basic) |
| | 20 | Constrains Minimum Frequency | (atom) | — |
| | 21 | Constrains Maximum Frequency | (atom) | — |
| | 22 | Constrains Minimum Amplitude | (atom) | — |
| | 23 | Constrains Maximum Amplitude | (atom) | — |
| | 24 | Constrains Minimum Q | (atom) | — |
| | 25 | Constrains Maximum Q | (atom) | — |
| **Behavior** | 2 | Connect to Parameter | `paramconnect` | — |
| **Parameter** | 5 | Parameter Mode Enable | `onoff` | — |
| | 10 | Visible to Mapping | `onoff` | `1` |

---

## 5. Behaviour (from data and maxinterface.json)

### 5.1 What the data shows

| Behaviour | Evidence |
|-----------|----------|
| **Two-tab inspector (Basic / All)** | `basic` flag on attributes; slider 9/19 basic, number 8/21, etc. The Basic tab shows only `basic=1` rows. |
| **Defaults vs. modified values** | Every attribute has a `default` in its attributelist. The inspector likely shows a revert/reset affordance (see gear menu). |
| **Multi-selection** | `maxinterface.json` shows `inspector_gearmenu` with commands `copyattribute`, `revert`, `setdefault`, `setfrozen`. `copyattribute` implies copying an attribute value across selected objects. `setfrozen` likely locks an attribute across selections. |
| **Patcher inspector** | Separate `patcherinspector` id in `maxinterface.json` with its own toolbar (`showattrs` only). Patcher attributes include View, Editing, Color, OSC, Font, Description categories. |
| **Gear menu entries** | `inspector_gearmenu` commands: `copyattribute`, `revert`, `setdefault`, `setfrozen`, `setinspectordefaults`, `setinspectordefaultcolors`. `inspector_prefgearmenu` (preferences): `showprojectinspector`, `projectsearchpaths`, `showopenactions`, `openiomappings`, `audiosetup`, `audiopowerctrl`. |
| **Inspector window toolbars** | `inspectorwindow` toolbar: `inspector_gearmenu`, `showattrs`, `showheader`, `freeze`, `makeselectedattr`, `attr_ref`, `attr_reveal`. Top toolbar: `title`, `sidebarpatcherinspector`, `sidebarsearchbar`, `closesidebar`. |
| **Freeze / pin** | `freeze` command in toolbar; `setfrozen` in gear menu. Likely pins the inspector to the current selection. |
| **Show/hide header** | `showheader` toggles the object name/type header. |
| **Make selected attribute** | `makeselectedattr` likely promotes a row to a floating/always-visible state. |
| **Attribute reference / reveal** | `attr_ref` opens reference docs; `attr_reveal` reveals the attribute in the object's refpage. |
| **Sidebar** | `sidebarpatcherinspector` and `sidebarsearchbar` suggest a sidebar for patcher-level inspector and search. |
| **Parameter connect UI** | `paramconnect` style opens a menu/browser of available parameters (from `param_connect_string`). |
| **Style / Format Palette integration** | `style` attribute with `style` editor; `stylemap` links color attributes to named style colors. |

### 5.2 Inferred behaviours (not directly in the XML but consistent with Max 9)

| Inferred behaviour | Reasoning |
|--------------------|-----------|
| **Categories appear as vertical tabs or accordion sections** | Standard Max 9 inspector UI; categories are distinct and numerous. |
| **Basic tab is the first/default tab** | Most common attributes are marked basic; users see the simplified view first. |
| **Modified values are highlighted (bold or colored)** | Common pattern; `revert` command exists to restore defaults. |
| **Multi-selection shows only common attributes** | `copyattribute` and `setfrozen` only make sense when multiple objects share an attribute. |
| **Inspector updates live while dragging** | `paint=1` on many attributes; `ThreadDocument::Change::Params` refreshes values without rebuilding (from CLAUDE.md). |
| **Color attributes show a swatch with preview shape** | `preview` field on every `rgba` attribute (e.g., `rect_fill`, `circle_fill`, `horizontal_lines`). |
| **Enum attributes with `enumindex` show as dropdown of labels** | `enumlist` with `enum name` provides display strings. |
| **`param_connect` shows a hierarchical menu of target objects → parameters** | Description text in refpages describes "menu in the inspector or the Connect submenu". |
| **Patcher inspector opens on double-click background or via menu** | `patcherinspector` message exists; separate from object inspector. |
| **Attribute order within category respects `order`; categories have fixed tab order** | `order` is numeric; category tabs in Max 9 have a consistent order. |

---

## 6. Checklist for Opaque's Inspector

Behavioural requirements Opaque must copy (no UI code, only behaviour):

- [ ] **Category tabs/sections** with the same category names and grouping (Appearance, Behavior, Value, Color, Description, Parameter, Font, Tracking, Style, Filter, Sliders, Shadow, View, Editing, OSC, Name).
- [ ] **Row ordering** by `order` ascending within each category.
- [ ] **Basic vs. All tabs**: Basic tab shows only `basic=1` attributes; All tab shows all.
- [ ] **Editor widgets** for every `style` value: `rgba` (color picker with shaped swatch), `onoff` (checkbox), `enumindex`/`enum` (dropdown), `style` (format palette), `paramconnect` (parameter browser), `font` (font picker), `text_*` (text fields), `rect` (rectangle editor), `filtertext` (filtered text), `filename` (file dialogs).
- [ ] **Dynamic colors**: respect `dynamiccolor_default` and `stylemap` for theme-aware defaults and Format Palette linking.
- [ ] **Defaults and revert**: show default values; provide revert/reset to default (per attribute and bulk via gear menu).
- [ ] **Multi-selection**: show only attributes common to all selected objects; support `copyattribute` (copy value from one to others), `setfrozen` (lock value across selection), `revert` (reset selected), `setdefault` (make current value the new default).
- [ ] **Patcher inspector** as a separate mode with its own categories (View, Editing, Color, OSC, Font, Description) and toolbar.
- [ ] **Gear menu** with: Copy Attribute, Revert to Default, Set as Default, Freeze, Set Inspector Defaults, Set Inspector Default Colors.
- [ ] **Toolbar**: Show Attributes, Show Header, Freeze, Make Selected Attribute, Attribute Reference, Attribute Reveal.
- [ ] **Live parameter connect UI**: `param_connect` attribute opens a browseable menu of available parameters (host object :: parameter).
- [ ] **Style/Format Palette integration**: `style` attribute applies a named style; color attributes with `stylemap` update when the palette changes.
- [ ] **Preview shapes for colors**: use `preview` value to draw the swatch (rect_fill, circle_fill, horizontal_lines, text_letter, side_arch, triangle_fill, wave, multi_line, button_background, single_line, x).
- [ ] **Attribute metadata**: `label` for display name, `category` for tab, `order` for row order, `basic` for Basic tab, `default` for reset, `enumvals` for dropdown options.
- [ ] **Inherited jbox attributes** appear on every object's inspector (Appearance, Color, Font, Description, Behavior, Name).
- [ ] **No rebuild on value change**: dragging a slider updates only the value, not the whole inspector (Params change only).
- [ ] **Sidebar** for patcher inspector and search (optional but present in Max 9).

---

*End of document. All tables sourced from the listed refpage XML files and `maxinterface.json`.*