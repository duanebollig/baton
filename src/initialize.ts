import * as fs from 'fs';
import * as path from 'path';

import { ConfigFolder } from './configFolder';
import { MATERIALS_FOLDER } from './droppedFiles';
import { writeBuiltinSkills } from './skills';
import aboutTemplate from './templates/about.md';
import coreTemplate from './templates/core.md';

/**
 * Creates _Baton-Config/ with a starter CORE.md and ABOUT.md, a Skills folder, and the built-in skills,
 * plus a Materials folder next to it for the user's files.
 * Never overwrites a file that's already there. The caller checks that there's no core yet.
 * @param folder - the folder that becomes the core root (the vault).
 */
export function initializeConfig(folder: string): void {
	const { coreFile, aboutFile, skillsFolder } = new ConfigFolder(folder)
		.paths;
	fs.mkdirSync(path.dirname(coreFile), { recursive: true });
	fs.mkdirSync(skillsFolder, { recursive: true });
	fs.mkdirSync(path.join(folder, MATERIALS_FOLDER), { recursive: true });
	if (!fs.existsSync(aboutFile)) fs.writeFileSync(aboutFile, aboutTemplate);
	// CORE.md is what marks a folder as the core root, so it goes last.
	fs.writeFileSync(coreFile, coreTemplate, { flag: 'wx' });
	writeBuiltinSkills(folder);
}
