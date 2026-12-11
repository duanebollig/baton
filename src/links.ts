import * as fs from 'fs';
import * as path from 'path';

export function getLinkedDirs(vaultPath: string): string[] {
	const files = fs.readdirSync(vaultPath, { withFileTypes: true });
    const symlinks: string[] = [];
    for (const file of files) {
        const symlinkPath: string = path.join(vaultPath, file.name);
        if (file.isSymbolicLink()) {
            try {
                symlinks.push(fs.realpathSync(symlinkPath));
            } catch {
                // Original folder was deleted, dangling link. Skip
            }
        }
    }
	return symlinks;
}
