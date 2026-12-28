import * as fs from 'fs';
import * as path from 'path';

/** A folder in the vault that is really a link to a folder somewhere else. */
export interface LinkedFolder {
	/** Where the link is, on disk. */
	linkPath: string;
	/** The folder it points to. */
	realPath: string;
}

/**
 * Walks the vault and collects every symlinked folder.
 * Skips the Obsidian config folder and broken links, and doesn't look inside linked folders.
 * @param vaultFolder - folder to search, recursively.
 * @param obsidianConfigFolder - name of Obsidian's config folder (usually .obsidian), skipped.
 * @returns every link, including ones that point to the same folder.
 */
export function findLinkedFolders(
	vaultFolder: string,
	obsidianConfigFolder: string,
): LinkedFolder[] {
	const files = fs.readdirSync(vaultFolder, { withFileTypes: true });
	const links: LinkedFolder[] = [];
	for (const file of files) {
		const fullPath: string = path.join(vaultFolder, file.name);
		if (file.isSymbolicLink()) {
			try {
				const realPath = fs.realpathSync(fullPath);
				if (fs.statSync(realPath).isDirectory())
					links.push({ linkPath: fullPath, realPath });
			} catch {
				// Original folder was deleted, dangling link. Skip
			}
		}
		if (file.isDirectory() && file.name !== obsidianConfigFolder) {
			links.push(...findLinkedFolders(fullPath, obsidianConfigFolder));
		}
	}
	return links;
}

/**
 * The folders the vault's links point to. Session passes these to the CLIs as
 * --add-dir so the models can access them.
 * @param vaultFolder - folder to search, recursively.
 * @param obsidianConfigFolder - name of Obsidian's config folder, skipped.
 * @returns the real paths, without duplicates.
 */
export function getLinkedFolders(
	vaultFolder: string,
	obsidianConfigFolder: string,
): string[] {
	const links = findLinkedFolders(vaultFolder, obsidianConfigFolder);
	return [...new Set(links.map((link) => link.realPath))];
}
