import * as fs from 'fs';
import * as path from 'path';

import { ConfigFolder } from './configFolder';

interface Skill {
	name: string;
	description: string;
}

/**
 * Reads the `description` field from a skill file's YAML frontmatter.
 * v1 handles single-line `key: value` fields only, split on the first colon.
 * @param text - the full contents of a skill file.
 * @returns the description, trimmed, or null if the file has no frontmatter or no description field.
 */
export function parseDescription(text: string): string | null {
	const lines = text.split('\n');
	const topLine = lines[0];
	if (topLine === undefined) return null;
	if (topLine.trim() !== '---') return null;
	for (let i = 1; i < lines.length; i++) {
		const line = lines[i];
		if (line === undefined) continue;
		if (line.trim() === '---') break;
		const fieldSplitIndex = line.indexOf(':');
		if (fieldSplitIndex === -1) continue;
		const field = line.slice(0, fieldSplitIndex);
		if (field.trim() !== 'description') continue;
		const value = line.slice(fieldSplitIndex + 1).trim();
		return value;
	}
	return null;
}

export function listSkills(root: string): Skill[] {
	const skillsFolder = new ConfigFolder(root).paths.skillsFolder;
	if (!fs.existsSync(skillsFolder)) return [];
	const entries = fs.readdirSync(skillsFolder, 'utf-8');
	const skills = [];
	for (const e of entries) {
		if (e.endsWith('.md')) {
			const ePath = path.join(skillsFolder, e);
			const description = parseDescription(
				fs.readFileSync(ePath, 'utf-8'),
			);
			if (description === null) continue;
			skills.push({
				name: path.basename(e, '.md'),
				description,
			});
		}
	}
	return skills;
}
