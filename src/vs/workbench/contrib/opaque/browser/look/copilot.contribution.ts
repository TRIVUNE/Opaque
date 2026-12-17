/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type { Mutable } from '../../../../../base/common/types.js';
import { localize2 } from '../../../../../nls.js';
import { Registry } from '../../../../../platform/registry/common/platform.js';
import { Extensions as ViewExtensions, type IViewContainersRegistry, type IViewDescriptor, type IViewsRegistry, type ViewContainer } from '../../../../common/views.js';
import { ChatViewContainerId, ChatViewId } from '../../../chat/browser/chat.js';

// VS Code's own chat is called Copilot in Opaque; the name Agents is kept for Opaque's own space (user, 2026-12-16).
// Changing the registered titles here, before any view is drawn, leaves VS Code's files as they are.
const title = localize2('opaque.copilot', "Copilot");

const container: Mutable<ViewContainer> | undefined = Registry.as<IViewContainersRegistry>(ViewExtensions.ViewContainersRegistry).get(ChatViewContainerId);
if (container) {
	container.title = title;
}

const view: Mutable<IViewDescriptor> | null = Registry.as<IViewsRegistry>(ViewExtensions.ViewsRegistry).getView(ChatViewId);
if (view) {
	view.name = title;
	view.containerTitle = title.value;
	view.singleViewPaneContainerTitle = title.value;
}
