import * as path from 'path';
import * as fs from 'fs';
import { ConfigFolder } from './configFolder';

/** Name of the instruction file any vault folder can have. */
const RELAY_FILENAME = 'RELAY.md';

/**
 * Climbs up from a folder until it finds one that holds _Baton-Config/CORE.md.
 * @param folder - folder to start from (usually the vault).
 * @returns the core root, or null if there isn't one.
 */
export function getCoreRoot(folder: string): string | null {
	while (true) {
		const coreFile = new ConfigFolder(folder).paths.coreFile;
		if (fs.existsSync(coreFile)) {
			return folder;
		}
		folder = path.dirname(folder);
		if (path.dirname(folder) === folder) {
			return null;
		}
	}
}

/**
 * Climbs from a folder up to the root, collecting every RELAY.md on the way, plus CORE.md at the root.
 * Only finds the paths; nothing is read.
 * @param folder - folder to start from (the vault).
 * @returns file paths, general to specific: CORE.md first, the vault's RELAY.md last.
 */
export function getRelayFiles(folder: string): string[] {
	const files: string[] = [];
	const root = resolveRoot(folder);
	const config = new ConfigFolder(root);
	while (true) {
		const relayFile = path.join(folder, RELAY_FILENAME);
		fs.existsSync(relayFile) && files.push(relayFile);
		if (folder === root || path.dirname(folder) === folder) {
			const coreFile = config.paths.coreFile;
			fs.existsSync(coreFile) && files.push(coreFile);
			return files.reverse();
		}
		folder = path.dirname(folder);
	}
}

/**
 * Reads the instruction files and joins them into one block, each under a "# From: <file>" header.
 * @param files - paths from getRelayFiles, in order.
 * @returns the joined text, or undefined if there are no files.
 */
export function buildRelays(files: string[]): string | undefined {
	if (files.length === 0) return undefined;
	return files
		.map((file) => `# From: ${file}\n${fs.readFileSync(file, 'utf-8')}`)
		.join(`\n\n`);
}

/**
 * The folder Baton treats as root: the core root if there is one, otherwise the folder itself (vault-only mode).
 * @param folder - folder to start from (the vault).
 * @returns the root folder.
 */
export function resolveRoot(folder: string): string {
	return getCoreRoot(folder) ?? folder;
}
