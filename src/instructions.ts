import * as path from 'path';
import * as fs from 'fs';
import { configPaths, INSTRUCTIONS_FILENAME } from './paths';

/**
 * Finds the root of the brain from any directory.
 * @param dir - directory
 * @returns the path or null if not found.
 */
export function getBrainRoot(dir: string): string | null {
	while (true) {
		const brainFile = configPaths(dir).brainFile;
		if (fs.existsSync(brainFile)) {
			return dir;
		}
		dir = path.dirname(dir);
		if (path.dirname(dir) === dir) {
			return null;
		}
	}
}

/**
 * Finds all INSTRUCTIONS.md instances in a walk from a directory to the brain root.
 * @param dir - starting directory
 * @returns - list of paths to each INSTRUCTIONS.md, seniority-first.
 */
export function getInstructionPaths(dir: string): string[] {
	const paths: string[] = [];
	const root = resolveRoot(dir);
	while (true) {
		const possibleInstructions = path.join(dir, INSTRUCTIONS_FILENAME);
		fs.existsSync(possibleInstructions) && paths.push(possibleInstructions);
		if (dir === root || path.dirname(dir) === dir) {
			const possibleBrain = configPaths(dir).brainFile;
			fs.existsSync(possibleBrain) && paths.push(possibleBrain);
			return paths.reverse();
		}
		dir = path.dirname(dir);
	}
}

/**
 * Takes INSTRUCTIONS.md files and returns text-instructions of each one.
 * @param paths - list of seniority-first INSTRUCTIONS.md instances
 * @returns - a string of all text instructions from different paths.
 */
export function buildInstructions(paths: string[]): string | undefined {
	if (paths.length === 0) return undefined;
	return paths
		.map((p) => `# From: ${p}\n${fs.readFileSync(p, 'utf-8')}`)
		.join(`\n\n`);
}

export function resolveRoot(dir: string): string {
	return getBrainRoot(dir) ?? dir;
}
