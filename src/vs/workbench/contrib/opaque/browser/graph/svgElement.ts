/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { $ } from '../../../../../base/browser/dom.js';
import type { SvgNode } from '../../common/graph/render.js';

/**
 * Turns the render tree into SVG elements. Text goes in as text nodes, so no markup is parsed (the workbench enforces Trusted Types).
 */
export function svgElement(node: SvgNode): SVGElement {
	const children = node.children?.map(svgElement) ?? (node.text !== undefined ? [node.text] : []);
	return $.SVG(node.tag, node.attributes, ...children);
}
