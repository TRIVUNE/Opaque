# Obsidian — workspace layout and plugin model, and what Opaque takes

Studied 2026-11-20 from Obsidian's public plugin API (`obsidian.d.ts`, 11.5k lines, MIT licence, Dynalist
Inc.). The installer in `Inspiration/` was not unpacked (no extractor on this machine); the API describes the
architecture exactly. Code below is ours.

## How it is built
- **Vault** = a plain folder of Markdown files (`Vault`): the app never owns your data in a database.
- **MetadataCache**: an index built from the files — links, backlinks, headings, tags, front matter —
  updated when a file changes. Searches and the graph view read the cache, not the files.
- **Workspace tree** (`Workspace`): `WorkspaceRoot` (centre) and two `WorkspaceSidedock`s (left/right, each
  with a `WorkspaceRibbon` of icons), plus `WorkspaceFloating`/`WorkspaceWindow` for pop-out windows. Inside:
  `WorkspaceSplit` (horizontal/vertical) → `WorkspaceTabs` → `WorkspaceLeaf`.
- **Leaf hosts a View by type**: a leaf holds one `View`; plugins register view factories
  (`registerView(type, leaf => new MyView(leaf))`). A leaf's **ViewState** = `{type, state}` is serialisable,
  so the whole layout saves to `workspace.json` (debounced `requestSaveLayout`) and restores on start
  (`onLayoutReady`). `getLeaf('split' | 'tab' | 'window')` opens content in a new split, tab or window.
- **Component lifecycle**: every View/Plugin is a `Component` with `onload`/`onunload`; anything registered
  through it (`registerEvent`, `registerDomEvent`, `registerInterval`, child components) is released
  automatically when it unloads.
- **Commands** (`addCommand` with id, name, hotkeys, callback / checkCallback) feed the command palette and
  the hotkey settings; **ribbon icons** and **status bar items** are added by plugins.
- **Modals**: `SuggestModal` / `FuzzySuggestModal` — the quick switcher and palette pattern.
- **Settings**: `PluginSettingTab` + `Setting` rows (name, description, control).

## What Opaque takes
| Obsidian | Opaque | Step |
|---|---|---|
| Vault = plain folder | project = plain folder of text patches and module sources (M13) | 5 |
| MetadataCache (links, backlinks) | a project index: which patches use which module, which help patch documents it, search | 5 |
| Workspace tree: root + side docks with ribbons + splits/tabs/leaves | Opaque's window: centre splits/tabs (patches, code, figures), left/right docks (ribbon icons) | 5 (UI v2 leftovers) |
| View type + serialisable state per leaf | each panel kind registers a factory; layout saved/restored per project | 5 |
| `Component` with auto-released registrations | an owner object per panel that removes listeners/timers/children on close — fixes the JUCE ownership class of bugs (CLAUDE.md lessons) | 3 |
| Commands + hotkeys + palette | command registry (VSCODE.md) | 3 |
| Fuzzy suggest modal | the command palette (Ctrl+P, exists) and quick-open | — |
| Plugin API: views, commands, ribbon, status bar, settings tab | the optional `opaque_plugin.h` (Kind 2 plugins) exposes the same five things | 15 |

## Code sketches (ours)

The layout tree, saved as JSON:
```cpp
// A node is a split (children side by side), a tab group, or a leaf showing one panel.
struct LayoutNode {
    enum class Kind { Split, Tabs, Leaf } kind;
    bool vertical = false;                       // for Split
    std::vector<float> sizes;                    // for Split: fractions per child
    std::vector<std::unique_ptr<LayoutNode>> children;
    int activeTab = 0;                           // for Tabs
    std::string viewType;                        // for Leaf: "patch", "code", "figures", "inspector", ...
    juce::var viewState;                         // for Leaf: what the panel needs to restore itself
};
// Saved to <project>/.opaque/workspace.json after changes (debounced 1 s); restored on open.
```

Panels registered by type:
```cpp
using PanelFactory = std::function<std::unique_ptr<Panel>(const juce::var& state)>;
std::map<std::string, PanelFactory>& panelFactories();     // "patch" -> PatchPanel, "code" -> CodePanel, ...

std::unique_ptr<Panel> restoreLeaf(const LayoutNode& leaf) {
    auto it = panelFactories().find(leaf.viewType);
    return it != panelFactories().end() ? it->second(leaf.viewState)
                                        : std::make_unique<MissingPanel>(leaf.viewType);  // e.g. a removed plugin
}
```

A component that releases what it registered (no dangling listeners after a panel closes):
```cpp
class Owned {
public:
    virtual ~Owned() { for (auto& release : releases_) release(); }
protected:
    template <class Broadcaster, class Listener>
    void listen(Broadcaster& b, Listener* l) { b.addListener(l); releases_.push_back([&b, l] { b.removeListener(l); }); }
    void every(int ms, std::function<void()> f) {
        auto t = std::make_shared<LambdaTimer>(std::move(f)); t->startTimer(ms);
        releases_.push_back([t] { t->stopTimer(); });
    }
private:
    std::vector<std::function<void()>> releases_;
};
```
