import * as fs from 'fs';
import * as path from 'path';

export function getLinkedDirs(vaultPath: string, configDir: string): string[] {
	const files = fs.readdirSync(vaultPath, { withFileTypes: true });
	const symlinks: string[] = [];
	for (const file of files) {
		const fullPath: string = path.join(vaultPath, file.name);
		if (file.isSymbolicLink()) {
			try {
				const realPath = fs.realpathSync(fullPath);
				if (fs.statSync(realPath).isDirectory())
					symlinks.push(realPath);
			} catch {
				// Original folder was deleted, dangling link. Skip
			}
		}
		if (file.isDirectory() && file.name !== configDir) {
			symlinks.push(...getLinkedDirs(fullPath, configDir));
		}
	}
	return [...new Set(symlinks)];
}
