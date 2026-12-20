import * as fs from 'fs';
import * as path from 'path';

import { ConfigFolder } from './configFolder';

/** One skill in the index: its name (the filename without `.md`) and its frontmatter description. */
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

/**
 * Lists the skills in the core's Skills folder. Skips files that aren't `.md` and files with no description.
 * @param root - the core root.
 * @returns one entry per skill, or an empty list if the Skills folder doesn't exist.
 */
export function listSkills(root: string): Skill[] {
	const skillsFolder = new ConfigFolder(root).paths.skillsFolder;
	if (!fs.existsSync(skillsFolder)) return [];
	const entries = fs.readdirSync(skillsFolder, 'utf-8');
	const skills: Skill[] = [];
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

/**
 * Builds the skills index for the base prompt: a header with the Skills folder's path, then one `name: description` line per skill.
 * Only the index goes in the prompt; the model reads a skill's body from its file when it uses one.
 * @param root - the core root.
 * @returns the skills block, or '' if there are no skills.
 */
export function loadSkills(root: string): string {
	const skillsFolder = new ConfigFolder(root).paths.skillsFolder;
	const skills = listSkills(root);
	if (skills.length === 0) return '';
	const blockSkills = skills
		.map((s) => `${s.name}: ${s.description}`)
		.join('\n');
	const headerInstructions = `Custom user skills located at ${skillsFolder}. Before using one, read <name>.md in that folder.`;
	return `${headerInstructions}\n${blockSkills}`;
}
