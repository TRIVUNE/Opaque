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

/**
 * Brings `element`, which was built from `before`, to `after` by changing only the attributes and text that differ.
 * Returns false when the two trees are not the same shape; the element is then left half-patched, so the caller must build it anew.
 */
export function patchSvgElement(element: Element, before: SvgNode, after: SvgNode): boolean {
	const count = before.children?.length ?? 0;
	if (before.tag !== after.tag || count !== (after.children?.length ?? 0) || element.children.length !== count) {
		return false;
	}
	for (const name of new Set([...Object.keys(before.attributes), ...Object.keys(after.attributes)])) {
		const value = after.attributes[name];
		if (value === before.attributes[name]) {
			continue;
		}
		if (value === undefined) {
			element.removeAttribute(name);
		} else {
			element.setAttribute(name, value);
		}
	}
	if (after.text !== before.text) {
		element.textContent = after.text ?? '';
	}
	return (after.children ?? []).every((child, index) => patchSvgElement(element.children[index], before.children![index], child));
}
