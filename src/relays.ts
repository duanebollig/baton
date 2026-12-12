import * as path from 'path';
import * as fs from 'fs';
import { getRootConfigPaths, RELAY_FILENAME } from './paths';

/**
 * Climbs from a folder until one holds Baton-Config/CORE.md.
 * @param folder - starting folder (usually the vault)
 * @returns the core root (the folder that contains Baton-Config/), or null if none is found.
 */
export function getCoreRoot(folder: string): string | null {
	while (true) {
		const coreFile = getRootConfigPaths(folder).coreFile;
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
 * Collects every RELAY.md from a folder up to the core root, plus CORE.md at the root.
 * @param folder - starting folder
 * @returns RELAY.md and CORE.md files, seniority-first (CORE.md first, deepest RELAY.md last).
 */
export function getRelayFiles(folder: string): string[] {
	const files: string[] = [];
	const root = resolveRoot(folder);
	while (true) {
		const relayFile = path.join(folder, RELAY_FILENAME);
		fs.existsSync(relayFile) && files.push(relayFile);
		if (folder === root || path.dirname(folder) === folder) {
			const coreFile = getRootConfigPaths(folder).coreFile;
			fs.existsSync(coreFile) && files.push(coreFile);
			return files.reverse();
		}
		folder = path.dirname(folder);
	}
}

/**
 * Reads relay files and joins their text, each under a "# From: <file>" header.
 * @param files - seniority-first RELAY.md / CORE.md files
 * @returns the combined instructions, or undefined if there are no files.
 */
export function buildRelays(files: string[]): string | undefined {
	if (files.length === 0) return undefined;
	return files
		.map((file) => `# From: ${file}\n${fs.readFileSync(file, 'utf-8')}`)
		.join(`\n\n`);
}

/**
 * The core root if one exists; otherwise the folder itself (vault-only mode).
 * @param folder - starting folder
 * @returns the folder Baton treats as root.
 */
export function resolveRoot(folder: string): string {
	return getCoreRoot(folder) ?? folder;
}
