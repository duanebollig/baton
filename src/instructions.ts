import * as path from 'path';
import * as fs from 'fs';

/**
 * Finds the root of the brain from any directory.
 * @param dir - directory
 * @returns the path or null if not found.
 */
export function findBrainRoot(dir: string): string | null {
	while (true) {
		if (fs.existsSync(path.join(dir, '.brain'))) {
			return dir;
		}
		dir = path.dirname(dir);
		if (path.dirname(dir) === dir) {
			return null;
		}
	}
}

/**
 * Finds all CLAUDE.md instances in a walk from a directory to its root.
 * @param dir - starting directory
 * @param root - root directory
 * @returns - list of paths to each CLAUDE.md, seniority-first.
 */
export function getClaudePaths(dir: string, root: string): string[] {
	const paths: string[] = [];
	while (true) {
		const possibleClaude = path.join(dir, 'CLAUDE.md');
		if (fs.existsSync(possibleClaude)) {
			paths.push(possibleClaude);
		}
		if (dir === root || path.dirname(dir) === dir) {
			return paths.reverse();
		}
		dir = path.dirname(dir);
	}
}

/**
 * Takes CLAUDE.md file paths and returns text-instructions of each one.
 * @param paths - list of seniority-first claude.md instances
 * @returns - a string of all text instructions from different paths.
 */
export function produceInstructions(paths: string[]): string {
	return paths
		.map((p) => `# From: ${p}\n${fs.readFileSync(p, 'utf-8')}`)
		.join(`\n\n`);
}
