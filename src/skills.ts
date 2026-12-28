import * as fs from 'fs';
import * as path from 'path';

import { ConfigFolder } from './configFolder';
import createSkill from './builtinSkills/create-skill.md';
import createRelay from './builtinSkills/create-relay.md';
import setup from './builtinSkills/setup.md';

/** Skills that ship with Baton, keyed by filename. Written to .Skills/ on load. */
const BUILTIN_SKILLS: Record<string, string> = {
	'create-skill.md': createSkill,
	'create-relay.md': createRelay,
	'setup.md': setup,
};

/** One skill in the index: its name (the filename without `.md`), its frontmatter description, and its file. */
export interface Skill {
	name: string;
	description: string;
	file: string;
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
 * Reads one skills folder. Skips files that aren't `.md` and files with no description.
 * @param folder - a Skills folder (the user's or the built-in one).
 * @returns one entry per skill, or an empty list if the folder doesn't exist.
 */
function readSkillsFolder(folder: string): Skill[] {
	if (!fs.existsSync(folder)) return [];
	const entries = fs.readdirSync(folder, 'utf-8');
	const skills: Skill[] = [];
	for (const e of entries) {
		if (e.endsWith('.md')) {
			const ePath = path.join(folder, e);
			const description = parseDescription(
				fs.readFileSync(ePath, 'utf-8'),
			);
			if (description === null) continue;
			skills.push({
				name: path.basename(e, '.md'),
				description,
				file: ePath,
			});
		}
	}
	return skills;
}

/**
 * Lists every skill the core has: built-ins from .Skills/, then the user's from Skills/.
 * A user skill with the same name as a built-in replaces it.
 * @param root - the core root.
 * @returns one entry per skill name.
 */
export function listSkills(root: string): Skill[] {
	const paths = new ConfigFolder(root).paths;
	const byName = new Map<string, Skill>();
	for (const s of readSkillsFolder(paths.builtinSkillsFolder)) {
		byName.set(s.name, s);
	}
	for (const s of readSkillsFolder(paths.skillsFolder)) {
		byName.set(s.name, s);
	}
	return [...byName.values()];
}

/**
 * Builds the skills index for the base prompt: a header, then one `name: description (file)` line per skill.
 * Only the index goes in the prompt; the model reads a skill's body from its file when it uses one.
 * @param root - the core root.
 * @returns the skills block, or '' if there are no skills.
 */
export function loadSkills(root: string): string {
	const skills = listSkills(root);
	if (skills.length === 0) return '';
	const blockSkills = skills
		.map((s) => `${s.name}: ${s.description} (${s.file})`)
		.join('\n');
	const headerInstructions = `Baton skills (separate from your CLI's built-in skills). Before using one, read its file. User skills go in ${new ConfigFolder(root).paths.skillsFolder}.`;
	return `${headerInstructions}\n${blockSkills}`;
}

/**
 * Returns a skill file's body: everything after the closing `---` of its frontmatter.
 * @param text - the full contents of a skill file.
 * @returns the body, trimmed, or the whole text if there's no frontmatter.
 */
export function stripFrontmatter(text: string): string {
	const lines = text.split('\n');
	if (lines[0]?.trim() !== '---') return text.trim();
	for (let i = 1; i < lines.length; i++) {
		if (lines[i]?.trim() === '---') {
			return lines
				.slice(i + 1)
				.join('\n')
				.trim();
		}
	}
	return text.trim();
}

/**
 * Lowercases a skill name and drops `-`, `_`, and spaces, so `/dutaframework` finds `duta-framework`.
 * @param name - a skill name or what the user typed after `/`.
 * @returns the name in comparable form.
 */
function normalizeName(name: string): string {
	return name.toLowerCase().replace(/[-_\s]/g, '');
}

/**
 * Checks if a skill's name contains what the user has typed so far.
 * @param name - the skill's name.
 * @param typed - what comes after `/` (may be empty, which matches everything).
 * @returns true if it matches.
 */
export function matchesName(name: string, typed: string): boolean {
	return normalizeName(name).includes(normalizeName(typed));
}

/**
 * Expands `/name rest` into the skill's instructions plus what the user asked for.
 * `$ARGUMENTS` in the body is replaced with `rest`; if the body has no `$ARGUMENTS`, `rest` is added at the end.
 * The user's words always set the direction: the skill says how, the request says what.
 * @param root - the core root.
 * @param prompt - what the user typed.
 * @returns the expanded prompt, or the prompt unchanged if it isn't `/name` or no skill has that name.
 */
export function expandSkill(root: string, prompt: string): string {
	const trimmed = prompt.trimStart();
	if (!trimmed.startsWith('/')) return prompt;
	const spaceIndex = trimmed.search(/\s/);
	const typedName =
		spaceIndex === -1 ? trimmed.slice(1) : trimmed.slice(1, spaceIndex);
	const request = spaceIndex === -1 ? '' : trimmed.slice(spaceIndex).trim();
	const skill = listSkills(root).find(
		(s) => normalizeName(s.name) === normalizeName(typedName),
	);
	if (skill === undefined) return prompt;

	const body = stripFrontmatter(fs.readFileSync(skill.file, 'utf-8'));
	const target =
		request || 'what we were just working on in this conversation';
	const instructions = body.includes('$ARGUMENTS')
		? body.split('$ARGUMENTS').join(target)
		: body;
	return [
		`The user ran the skill "${skill.name}" (${skill.file}). Follow its instructions below, applied to what they asked for. Their request decides the material and the scope; the skill decides the format and method.`,
		instructions,
		`What the user asked for: ${target}`,
	].join('\n\n');
}

/**
 * Writes Baton's built-in skills into _Baton-Config/.Skills/, overwriting old copies so they match this build.
 * Does nothing if the core has no _Baton-Config/CORE.md (never creates the config folder itself).
 * @param root - the core root.
 */
export function writeBuiltinSkills(root: string): void {
	const paths = new ConfigFolder(root).paths;
	if (!fs.existsSync(paths.coreFile)) return;
	fs.mkdirSync(paths.builtinSkillsFolder, { recursive: true });
	for (const [file, text] of Object.entries(BUILTIN_SKILLS)) {
		fs.writeFileSync(path.join(paths.builtinSkillsFolder, file), text);
	}
}
