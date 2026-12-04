import { Plugin, Notice, FileSystemAdapter } from 'obsidian';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Finds the root of the brain from any directory.
 * @param dir - directory
 * @returns the path or null if not found.
 */
function findBrainRoot(dir: string): string | null {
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
function getClaudePaths(dir: string, root: string): string[] {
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

export default class BatonPlugin extends Plugin {
	async onload() {
		this.addCommand({
			id: 'hello-world',
			name: 'Say Hello',
			callback: () => new Notice('Hello!'),
		});
		this.addCommand({
			id: 'show-instruction-files',
			name: 'Show Instruction Files',
			callback: () => {
				const adapter = this.app.vault.adapter;
				if (!(adapter instanceof FileSystemAdapter)) {
					new Notice(
						`Adapter is not a FileSystemAdapter instance.\nGot: ${adapter.constructor.name}`,
					);
					return;
				}
				const vaultPath = adapter.getBasePath();
				const brainRoot = findBrainRoot(vaultPath);
				if (brainRoot === null) {
					new Notice("No brain root found, using vault only.");
				}
				new Notice(getClaudePaths(vaultPath, brainRoot ?? vaultPath).join(', '));
			},
		});
	}
}
