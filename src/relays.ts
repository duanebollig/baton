import * as path from 'path';
import * as fs from 'fs';
import { getRootConfigPaths, RELAY_FILENAME } from './paths';

export function getCoreRoot(dir: string): string | null {
	while (true) {
		const coreFile = getRootConfigPaths(dir).coreFile;
		if (fs.existsSync(coreFile)) {
			return dir;
		}
		dir = path.dirname(dir);
		if (path.dirname(dir) === dir) {
			return null;
		}
	}
}

export function getRelayFiles(dir: string): string[] {
	const paths: string[] = [];
	const root = resolveRoot(dir);
	while (true) {
		const relayFile = path.join(dir, RELAY_FILENAME);
		fs.existsSync(relayFile) && paths.push(relayFile);
		if (dir === root || path.dirname(dir) === dir) {
			const coreFile = getRootConfigPaths(dir).coreFile;
			fs.existsSync(coreFile) && paths.push(coreFile);
			return paths.reverse();
		}
		dir = path.dirname(dir);
	}
}

/**
 * Takes RELAY.md files and returns the instructions of each one.
 * @param paths - list of seniority-first RELAY.md instances
 * @returns - a string of all text instructions from different paths.
 */
export function buildRelays(paths: string[]): string | undefined {
	if (paths.length === 0) return undefined;
	return paths
		.map((p) => `# From: ${p}\n${fs.readFileSync(p, 'utf-8')}`)
		.join(`\n\n`);
}

export function resolveRoot(dir: string): string {
	return getCoreRoot(dir) ?? dir;
}
