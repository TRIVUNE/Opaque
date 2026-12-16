# Third-party code in OPX

- `opaque/agents/`: T3 Code 0.1.16, MIT, Copyright (c) 2026 T3 Tools Inc., https://github.com/pingdotgg/t3code. Its licence is in the folder.
- `extensions/opaque-theme-classic/themes/opx-neovim.json`: the colours of Neovim's default colour scheme (`src/nvim/highlight_group.c`), Apache 2.0, https://github.com/neovim/neovim.
- `extensions/opaque-agents/view/ghostty/` (`core.ts`, `surface.ts`, `renderer.ts`, `runtime.ts`, `keyCodes.ts`, and the key matching, thread search and wrapped-line code inside `compat.ts`): T3 Code, MIT, Copyright (c) 2026 T3 Tools Inc., https://github.com/pingdotgg/t3code, `apps/web/src/terminal/ghostty/`. Only the imports changed, and `surface.ts` has one added `encodeKey` option. The T3 Code licence is in `opaque/agents/`.
- `extensions/opaque-agents/view/ghostty/vendor/ghostty-vt.wasm` and `ghostty-write-pty.wasm`: libghostty-vt, built by T3 Code from Ghostty (revision `573c4a21e02311ae87844af26b6a7a179f82858e`), MIT, Copyright (c) 2024 Mitchell Hashimoto, Ghostty contributors, https://github.com/ghostty-org/ghostty. Its licence is `vendor/LICENSE-ghostty`.
- `extensions/opaque-agents/view/ghostty/fonts/SymbolsNerdFontMono-Regular.woff2`: Symbols Nerd Font Mono (Nerd Fonts), MIT, https://github.com/ryanoasis/nerd-fonts. Its licence is `fonts/LICENSE` (Copyright (c) 2014 Ryan L McIntyre).
