import * as fs from 'fs';
import * as path from 'path';

/**
 * Walks the vault and collects every symlinked folder (a folder that points outside the vault).
 * Session passes these to the CLIs as --add-dir so the models can access them.
 * Skips the Obsidian config folder and broken links.
 * @param vaultFolder - folder to search, recursively.
 * @param obsidianConfigFolder - name of Obsidian's config folder (usually .obsidian), skipped.
 * @returns the real paths the links point to, without duplicates.
 */
export function getLinkedFolders(
	vaultFolder: string,
	obsidianConfigFolder: string,
): string[] {
	const files = fs.readdirSync(vaultFolder, { withFileTypes: true });
	const symlinks: string[] = [];
	for (const file of files) {
		const fullPath: string = path.join(vaultFolder, file.name);
		if (file.isSymbolicLink()) {
			try {
				const realPath = fs.realpathSync(fullPath);
				if (fs.statSync(realPath).isDirectory())
					symlinks.push(realPath);
			} catch {
				// Original folder was deleted, dangling link. Skip
			}
		}
		if (file.isDirectory() && file.name !== obsidianConfigFolder) {
			symlinks.push(...getLinkedFolders(fullPath, obsidianConfigFolder));
		}
	}
	return [...new Set(symlinks)];
}
