import * as os from 'os';
import * as path from 'path';
import { normalizePath, setIcon, setTooltip, Workspace } from 'obsidian';
import { findLinkedFolders } from './links';

const ICON_CLASS = 'baton-link-icon';

/**
 * The part of Obsidian's file list used here. It isn't in the public API, so
 * everything is optional: if Obsidian changes it, the icons just don't show.
 */
interface FileExplorerView {
	fileItems?: Record<string, { selfEl?: HTMLElement } | undefined>;
}

/** The rows of every open file list, by path in the vault. */
function getFileItems(
	workspace: Workspace,
): NonNullable<FileExplorerView['fileItems']>[] {
	return workspace
		.getLeavesOfType('file-explorer')
		.map((leaf) => (leaf.view as FileExplorerView).fileItems)
		.filter((items) => items !== undefined);
}

/** Shortens the home folder to ~. */
function shorten(folder: string): string {
	const home = os.homedir();
	return folder.startsWith(home + path.sep)
		? '~' + folder.slice(home.length)
		: folder;
}

/**
 * Puts a link icon next to every linked folder in the file list, with the real
 * location as its tooltip. Safe to call again whenever folders change.
 * @param vaultFolder - the vault's folder on disk.
 * @param obsidianConfigFolder - name of Obsidian's config folder, skipped.
 */
export function showLinkIcons(
	workspace: Workspace,
	vaultFolder: string,
	obsidianConfigFolder: string,
): void {
	const lists = getFileItems(workspace);
	if (lists.length === 0) return;
	const links = findLinkedFolders(vaultFolder, obsidianConfigFolder);
	removeLinkIcons(workspace);
	for (const { linkPath, realPath } of links) {
		const row = normalizePath(path.relative(vaultFolder, linkPath));
		for (const items of lists) {
			const icon = items[row]?.selfEl?.createDiv({ cls: ICON_CLASS });
			if (!icon) continue;
			setIcon(icon, 'link');
			setTooltip(icon, `Linked to ${shorten(realPath)}`);
		}
	}
}

/** Takes the icons off again. */
export function removeLinkIcons(workspace: Workspace): void {
	for (const items of getFileItems(workspace)) {
		for (const item of Object.values(items)) {
			item?.selfEl?.querySelector(`:scope > .${ICON_CLASS}`)?.remove();
		}
	}
}
