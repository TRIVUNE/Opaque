/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { Extensions as ConfigurationExtensions, IConfigurationRegistry } from '../../../../../platform/configuration/common/configurationRegistry.js';
import { Registry } from '../../../../../platform/registry/common/platform.js';

// Application settings, which an extension's `configurationDefaults` may not set, so Opaque sets them here:
// Cursor's title bar has no search box in the middle (CURSOR_STUDY.md, section 3), and its pop-ups are solid (D26).
Registry.as<IConfigurationRegistry>(ConfigurationExtensions.Configuration).registerDefaultConfigurations([{
	overrides: {
		'window.commandCenter': false,
		'workbench.modernUIFrostedGlass': false,
		// Flat columns with thin lines between them, as in Cursor, and as in the Agents window (user, 2026-12-16).
		'workbench.experimental.modernUI': false,
		// Copilot's own panel offers its sign-in; the title bar stays quiet.
		'chat.titleBar.signIn.enabled': false,
		// Opaque's theme and layout. Set here, and not by the theme's extension, so a window has them from its first frame.
		'workbench.colorTheme': 'Opaque Neovim',
		'workbench.preferredDarkColorTheme': 'Opaque Neovim',
		'workbench.activityBar.location': 'top',
		'editor.guides.indentation': false,
		'editor.guides.highlightActiveIndentation': false,
		'editor.minimap.enabled': false,
		'workbench.hover.delay': 250,
		'workbench.experimental.modernUIUppercaseViewHeaders': true,
		'editor.fontFamily': '\'Cascadia Mono\', Menlo, Consolas, monospace',
		'terminal.integrated.fontFamily': '\'Cascadia Mono\', Menlo, Consolas, monospace',
		'editor.lineNumbers': 'relative',
		'editor.cursorStyle': 'block',
		'editor.cursorBlinking': 'solid',
		'editor.renderLineHighlight': 'all',
		'workbench.tree.indent': 12,
	}
}]);
