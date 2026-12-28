import { Workspace } from 'obsidian';

const SIDES = ['left', 'right'] as const;

/**
 * Marks the sidebar that holds Baton, so styles.css can keep it wide enough and
 * let it fill a narrow window. Safe to call again whenever the layout changes.
 * @param viewId the chat view's type.
 */
export function markSidebars(workspace: Workspace, viewId: string): void {
	const leaves = workspace.getLeavesOfType(viewId);
	for (const side of SIDES) {
		const split = workspace[`${side}Split`];
		workspace.containerEl.toggleClass(
			`baton-on-${side}`,
			leaves.some((leaf) => leaf.getRoot() === split),
		);
	}
}

/** Takes the marks off again. */
export function unmarkSidebars(workspace: Workspace): void {
	for (const side of SIDES) {
		workspace.containerEl.removeClass(`baton-on-${side}`);
	}
}
