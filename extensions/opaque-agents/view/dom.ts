/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// Small helpers for building the page's elements. Text always goes in through `textContent`.

import type { ProgramIcon } from './programIcons.ts';

/** Makes an element with a class and, when given, text. */
export function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
	const created = document.createElement(tag);
	created.className = className;
	if (text !== undefined) {
		created.textContent = text;
	}
	return created;
}

/** One shape of an icon: an SVG tag and its attributes. */
export type IconShape = readonly [tag: 'rect' | 'path', attributes: Readonly<Record<string, string>>];

/** A 14 by 14 line icon. It takes its colour from `currentColor`, so CSS gives it every state. */
export function icon(shapes: readonly IconShape[]): SVGSVGElement {
	const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
	svg.setAttribute('viewBox', '0 0 14 14');
	svg.setAttribute('aria-hidden', 'true');
	for (const [tag, attributes] of shapes) {
		const shape = document.createElementNS('http://www.w3.org/2000/svg', tag);
		for (const [name, value] of Object.entries(attributes)) {
			shape.setAttribute(name, value);
		}
		svg.append(shape);
	}
	return svg;
}

/** The icons of the pane header and the places button. */
export const icons = {
	terminal: [['path', { d: 'M2 4l3 3-3 3' }], ['path', { d: 'M6.5 10.5h5.5' }]],
	chat: [['path', { d: 'M2 2.5h10v7H6L3.5 12V9.5H2z' }], ['path', { d: 'M4.5 6h5' }]],
	tools: [['rect', { x: '1.5', y: '2', width: '11', height: '10', rx: '1.5' }], ['path', { d: 'M9 2v10' }]],
	splitRight: [['rect', { x: '1.5', y: '2', width: '11', height: '10', rx: '1.5' }], ['path', { d: 'M7 2v10' }]],
	splitBelow: [['rect', { x: '1.5', y: '2', width: '11', height: '10', rx: '1.5' }], ['path', { d: 'M1.5 7h11' }]],
	zoom: [['path', { d: 'M8.5 2H12v3.5M5.5 12H2V8.5M12 2 8 6M2 12l4-4' }]],
	close: [['path', { d: 'm3 3 8 8M11 3l-8 8' }]],
	sidebar: [['rect', { x: '1.5', y: '2', width: '11', height: '10', rx: '1.5' }], ['path', { d: 'M5.5 2v10' }]],
} as const satisfies Record<string, readonly IconShape[]>;

/** Draws the icon of a program into `target` (replacing what it held). An SVG without a colour takes the text colour. */
export function paintProgramIcon(target: HTMLElement, shown: ProgramIcon): void {
	if (shown.kind === 'glyph') {
		target.className = `pico ${shown.font}`;
		target.replaceChildren(document.createTextNode(shown.code));
		return;
	}
	target.className = 'pico svg';
	const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
	svg.setAttribute('viewBox', shown.viewBox);
	svg.setAttribute('aria-hidden', 'true');
	const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
	path.setAttribute('d', shown.path);
	path.setAttribute('fill', shown.color ?? 'currentColor');
	if (shown.evenOdd === true) {
		path.setAttribute('fill-rule', 'evenodd');
	}
	svg.append(path);
	target.replaceChildren(svg);
}
