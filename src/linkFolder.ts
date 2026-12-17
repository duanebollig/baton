import * as fs from 'fs';
import * as path from 'path';
import { Notice } from 'obsidian';

interface OpenDialogResult {
	canceled: boolean;
	filePaths: string[];
}

interface ElectronDialog {
	showOpenDialog(options: {
		title: string;
		defaultPath?: string;
		buttonLabel?: string;
		properties: string[];
	}): Promise<OpenDialogResult>;
}

/** Obsidian exposes Electron's remote dialog; there are no bundled types for it. */
function getDialog(): ElectronDialog | null {
	const req = (window as unknown as { require?: (m: string) => unknown })
		.require;
	const electron = req?.('electron') as
		{ remote?: { dialog?: ElectronDialog } } | undefined;
	return electron?.remote?.dialog ?? null;
}

/**
 * Opens the system folder picker.
 * @param dialog - Electron's dialog.
 * @param title - window title.
 * @param buttonLabel - text on the confirm button.
 * @param defaultPath - folder the picker opens in.
 * @returns the picked folder, or null if cancelled.
 */
async function pickFolder(
	dialog: ElectronDialog,
	title: string,
	buttonLabel: string,
	defaultPath?: string,
): Promise<string | null> {
	const result = await dialog.showOpenDialog({
		title,
		buttonLabel,
		defaultPath,
		properties: ['openDirectory', 'createDirectory'],
	});
	return result.canceled ? null : (result.filePaths[0] ?? null);
}

/** True when `child` is `parent` or somewhere below it. */
function isInside(child: string, parent: string): boolean {
	const rel = path.relative(parent, child);
	return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/**
 * Link-folder flow: pick an outside folder, pick where in the vault the link
 * goes, then create `<destination>/<folder name>` as a symlink to it.
 */
export async function linkFolder(vaultFolder: string): Promise<void> {
	const dialog = getDialog();
	if (!dialog) {
		new Notice('Folder picker is unavailable in this Obsidian build.');
		return;
	}

	const source = await pickFolder(
		dialog,
		'Pick the folder to link into the vault',
		'Link this folder',
	);
	if (!source) return;

	const destination = await pickFolder(
		dialog,
		'Where should the link go? (a folder inside this vault)',
		'Put link here',
		vaultFolder,
	);
	if (!destination) return;

	const realVault = fs.realpathSync(vaultFolder);
	const realSource = fs.realpathSync(source);
	const realDestination = fs.realpathSync(destination);

	if (!isInside(realDestination, realVault)) {
		new Notice('The link has to go inside this vault.');
		return;
	}
	if (isInside(realSource, realVault)) {
		new Notice('That folder is already inside the vault.');
		return;
	}
	if (isInside(realVault, realSource)) {
		new Notice(
			'Can’t link a folder that contains the vault (it would loop).',
		);
		return;
	}

	const linkedFolder = path.join(destination, path.basename(realSource));
	if (fs.existsSync(linkedFolder) || isSymlink(linkedFolder)) {
		new Notice(
			`Something named “${path.basename(linkedFolder)}” is already there.`,
		);
		return;
	}

	try {
		fs.symlinkSync(realSource, linkedFolder, 'dir');
	} catch (error) {
		new Notice(`Couldn’t create the link: ${String(error)}`);
		return;
	}
	new Notice(
		`Linked ${path.relative(vaultFolder, linkedFolder)} → ${realSource}. Models can use it from the next message.`,
	);
}

/** existsSync follows links, so a dangling link reads as missing; lstat doesn't. */
function isSymlink(p: string): boolean {
	try {
		return fs.lstatSync(p).isSymbolicLink();
	} catch {
		return false;
	}
}
