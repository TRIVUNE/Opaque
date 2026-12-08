# VS Code — how its editor and workbench work, and what Opaque's editor takes

Studied 2026-11-20 from VS Code's public source (MIT; sparse clone of `src/vs/editor/common/model`,
`viewModel`, `browser/view`, `platform/contextkey`, `platform/keybinding`) and the installed app. Opaque builds
its own JUCE editor (decision Q23); nothing is copied — the code below is ours.

## The editor in layers
| Layer | VS Code files | What it does |
|---|---|---|
| Text buffer | `model/pieceTreeTextBuffer/{pieceTreeBase, rbTreeBase}` | **piece tree**: the text is the original file buffer plus an append-only "added" buffer; the document is a balanced (red-black) tree of pieces pointing into them, each node caching its length and line-break count. Inserts and deletes touch O(log n) nodes; a 100 MB file opens without copying |
| Decorations | `model/intervalTree.ts`, `decorationProvider.ts` | squiggles, highlights, breakpoints, search matches are ranges kept in an **interval tree** that shifts them as text changes (with "stickiness" rules at their edges) |
| Undo | `model/editStack.ts` | each undo element stores the edit operations **and the cursor/selection state** before and after |
| Tokens | `model/tokens/{tokenizerSyntaxTokenBackend, treeSitter}` | syntax colours from TextMate grammars or tree-sitter, computed incrementally per line, in the background |
| Brackets | `bracketPairsTextModelPart/bracketPairsTree` | a tree of bracket pairs for matching and colourised brackets |
| Indentation | `indentationGuesser.ts`, `guidesTextModelPart.ts` | guesses tabs/spaces and size; draws indent guides |
| View model | `viewModel/{viewModelLines, modelLineProjection, monospaceLineBreaksComputer}` | maps **model lines to view lines**: word wrap splits a line, folding hides lines; the cursor moves in view coordinates |
| Rendering | `browser/view/{viewLayer, viewOverlays, viewPart}` | only the **visible lines** are rendered; layers for text, cursors, selections, decorations, overlays (glyph margin, line numbers) |
| Minimap | `viewModel/minimapTokensColorTracker.ts` | a scaled rendering of the tokens' colours |
| Commands and keys | `platform/contextkey`, `platform/keybinding` | every action is a **command** with an id; keybindings and menus refer to commands and are enabled by **when-clauses** over context keys (`editorTextFocus && !editorReadonly`) |
| Languages | LSP (in extensions) | completion, hover, diagnostics, go-to-definition, rename come from a language server |
| Debugging | `contrib/debug/common` | a generic debugger UI speaking DAP to adapters |
| Extensions | `services/extensions/common` | extensions run in a separate **extension host** process, talking to the UI by RPC |

## Observed UI (VS Code 1.147 on the Opaque folder, 2026-11-20)
- **Title bar**: menu (File, Edit, Selection, View, Go, Run, Terminal, Help), the window title in the middle
  (the command centre), layout toggles (primary side bar, panel, secondary side bar), accounts, settings.
- **Activity bar** (vertical icons): Explorer, Search, Source Control (badge "27" = changed files), Run and
  Debug, Extensions, "…" for more.
- **Primary side bar**: the Explorer tree; the opened file's folders expanded to it.
- **Editor groups**: tabs with file-type icons ("live.cpp"); actions at the right of the tab bar; split
  editor.
- **Panel** (bottom): Problems, Output, Debug Console, Terminal — tabs, with trash/…/close.
- **Secondary side bar** (right): Chat / Sessions.
- **Quick pick** at the top centre: a filter field and a list with a highlighted item and a grey
  description per item. Example seen: CMake's **"Select a Kit"** — "[Scan for kits] Search for compilers on
  this computer", "[Scan recursively …]", "[Unspecified] Let CMake guess", then one row per compiler found
  ("Visual Studio Community 2026 Release – amd64 · Using compilers for 18.12.0 (x64 architecture)").

**Opaque takes:** the activity bar + side bar + editor groups + bottom panel + right side bar layout (step 5);
quick pick for every list choice; **a "Select a toolchain" quick pick** that scans for compilers (Visual
Studio via vswhere, clang, gcc) and lets the user choose — the concrete form of decision Q11.

## What Opaque's editor takes (step 5)
- A **piece table** text buffer (a tree only if files get large; code modules are small).
- **Decorations as tracked ranges** (errors, breakpoints, search hits) that move with edits.
- **Undo with cursor state**, grouped by typing pauses.
- **Incremental, per-line tokenizing** (our own lexers for C++ and opx; no TextMate engine).
- A **view model** separate from the text: wrap and fold map model lines to view lines.
- **Draw only visible lines**; layers for text, selection, cursors, decorations, gutter.
- **Commands with ids + when-clauses**; keybindings and menus reference ids (also gives remappable keys —
  WISHLIST).
- LSP client for clangd; DAP client for lldb-dap (decisions Q32, Q34).

## Code sketches (ours)

A piece table:
```cpp
// The text is never copied on edit: pieces point into the original file or the append-only "added" text.
class PieceTable {
public:
    explicit PieceTable(std::string original) : original_(std::move(original)) {
        pieces_.push_back({Source::Original, 0, original_.size()});
    }
    void insert(size_t pos, std::string_view text) {
        auto [i, offset] = locate(pos);
        Piece added{Source::Added, added_.size(), text.size()};
        added_ += text;
        if (offset == 0) { pieces_.insert(pieces_.begin() + i, added); return; }
        Piece left = pieces_[i], right = pieces_[i];
        left.length = offset; right.start += offset; right.length -= offset;
        pieces_[i] = left;
        pieces_.insert(pieces_.begin() + i + 1, {added, right});
    }
    // erase(pos, n) splits the first and last pieces the same way and drops those between.
private:
    enum class Source { Original, Added };
    struct Piece { Source source; size_t start, length; };
    std::pair<size_t, size_t> locate(size_t pos) const {     // piece index and offset inside it
        for (size_t i = 0; i < pieces_.size(); ++i) {
            if (pos <= pieces_[i].length) return {i, pos};
            pos -= pieces_[i].length;
        }
        return {pieces_.size(), 0};
    }
    std::string original_, added_;
    std::vector<Piece> pieces_;   // shortcut: a vector, O(pieces) per edit; a balanced tree if files get large
};
```

Tracked ranges (decorations) that follow edits:
```cpp
struct Decoration { size_t start, end; DecorationKind kind; };   // e.g. Error, Breakpoint, SearchHit

// After inserting `n` characters at `pos`, shift everything at or after it; ranges containing it grow.
void shiftForInsert(std::vector<Decoration>& ds, size_t pos, size_t n) {
    for (auto& d : ds) {
        if (d.start >= pos) d.start += n;
        if (d.end > pos || (d.end == pos && d.kind == DecorationKind::GrowsAtEnd)) d.end += n;
    }
}
```

Commands, keybindings and when-clauses:
```cpp
// Menus, the palette and shortcuts all point at command ids; a command runs only when its condition holds.
struct Command { std::string id, title; std::function<void()> run; std::function<bool(const Context&)> when; };

class CommandRegistry {
public:
    void add(Command c) { commands_[c.id] = std::move(c); }
    bool execute(const std::string& id, const Context& ctx) {
        auto it = commands_.find(id);
        if (it == commands_.end() || (it->second.when && !it->second.when(ctx))) return false;
        it->second.run();
        return true;
    }
private:
    std::map<std::string, Command> commands_;
};
// keymap.json (user-editable): [{ "key": "ctrl+e", "command": "patch.toggleLock", "when": "canvasFocus" }]
```

Drawing only the visible lines in JUCE:
```cpp
void CodeView::paint(juce::Graphics& g) {
    const int first = scrollY_ / lineHeight_;
    const int last = std::min(view_.lineCount(), first + getHeight() / lineHeight_ + 2);
    for (int v = first; v < last; ++v) {                      // v = view line (after wrap and fold)
        const int y = v * lineHeight_ - scrollY_;
        drawSelection(g, v, y);
        drawTokens(g, view_.line(v), y);                      // coloured runs from the tokenizer cache
        drawDecorations(g, v, y);                             // squiggles, search hits
    }
    drawCursors(g);
}
```
