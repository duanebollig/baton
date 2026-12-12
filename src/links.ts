import * as fs from 'fs';
import * as path from 'path';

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
