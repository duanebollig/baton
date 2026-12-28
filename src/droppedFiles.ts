import * as fs from 'fs';
import * as path from 'path';

/** Where a vault or project keeps the user's own files. */
export const MATERIALS_FOLDER = 'Materials';
/** Hidden, so dropped files don't clutter the vault. */
const DROPPED_FOLDER = '.Dropped Files';

/** Formats both CLIs can read from a path. */
const READABLE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.pdf'];

/** A file waiting to be sent. Nothing is written to disk until then. */
export interface DroppedFile {
	name: string;
	data: ArrayBuffer;
	/** Folder it will be saved in, picked when it was dropped. */
	folder: string;
}

/**
 * Checks a file's extension against what both models can read.
 * @param name - file name.
 * @returns true if it can be attached.
 */
export function isReadable(name: string): boolean {
	return READABLE_EXTENSIONS.includes(path.extname(name).toLowerCase());
}

/**
 * Finds where dropped files go: the closest Materials/ at or above the open note,
 * or the vault's own Materials/ if there isn't one. Only builds the path; nothing is created.
 * @param vaultFolder - the vault's folder on disk.
 * @param openNote - vault-relative path of the open note, if there is one.
 * @returns the .Dropped Files folder.
 */
export function getDroppedFolder(
	vaultFolder: string,
	openNote?: string,
): string {
	let folder = openNote
		? path.dirname(path.join(vaultFolder, openNote))
		: vaultFolder;
	while (
		folder.length > vaultFolder.length &&
		!fs.existsSync(path.join(folder, MATERIALS_FOLDER))
	) {
		folder = path.dirname(folder);
	}
	return path.join(folder, MATERIALS_FOLDER, DROPPED_FOLDER);
}

/**
 * Writes a dropped file to its folder, creating the folder if missing.
 * Never overwrites: a taken name becomes "name 1.png", "name 2.png", and so on.
 * @param file - the file to save.
 * @returns the path it was saved to.
 */
export function saveDroppedFile(file: DroppedFile): string {
	fs.mkdirSync(file.folder, { recursive: true });
	const { name, ext } = path.parse(file.name);
	for (let i = 0; ; i++) {
		const fileName = i === 0 ? `${name}${ext}` : `${name} ${i}${ext}`;
		const target = path.join(file.folder, fileName);
		try {
			fs.writeFileSync(target, new Uint8Array(file.data), { flag: 'wx' });
			return target;
		} catch (error) {
			if ((error as { code?: string }).code !== 'EEXIST') throw error;
		}
	}
}

/**
 * Adds the saved paths to the end of a prompt, so they're also in the transcript and any handoff.
 * @param prompt - what the user typed (may be empty).
 * @param files - paths from saveDroppedFile.
 * @returns the prompt with the paths listed, or unchanged if there are none.
 */
export function addFilesToPrompt(prompt: string, files: string[]): string {
	if (files.length === 0) return prompt;
	const list = files.map((file) => `- ${file}`).join('\n');
	return `${prompt}\n\nAttached files (read them before answering):\n${list}`.trim();
}
