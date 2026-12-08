/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

/** One box in the graph: a statement of the function, or the function's parameters (id 0). */
export interface Box {
	id: number;          // order in the code: 0 = parameters, then 1, 2, 3... per statement
	label: string;
	start: number;       // character offset of the statement in the source
	end: number;
	inlets: string[];    // variable names this box reads, in first-seen order, no duplicates
	outlets: string[];   // variable names this box writes, in first-seen order, no duplicates
	kind?: 'control';    // set only on a control box: an if, loop, switch or try
	branches?: Branch[]; // the control box's branches, one inner graph each
}

/** One branch of a control box: its name and the graph of its statements. */
export interface Branch {
	name: string;
	graph: Graph;
}

/** A cord carries one variable from the box that last wrote it to a box that reads it. */
export interface Cord {
	from: number;
	to: number;
	name: string;
}

/** The graph of one function: its boxes and the cords between them. */
export interface Graph {
	name: string;        // the function's name
	boxes: Box[];
	cords: Cord[];
}
