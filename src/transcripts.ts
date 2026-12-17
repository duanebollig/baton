import * as fs from 'fs';
import * as path from 'path';

import { resolveRoot } from './relays';
import { getNowTimestamp } from './utils';
import { PromptRecord } from './types';
import { ConfigFolder } from './configFolder';

/**
 * Finds the transcripts folder (creating it if missing) and the vault's tag.
 * The tag is the vault's path relative to the root with / replaced by __,
 * so transcripts from different vaults can share one folder.
 * @param vaultFolder - the vault's folder on disk.
 * @returns the transcripts folder and the vault's tag.
 */
function getTranscriptLocation(vaultFolder: string): {
	folder: string;
	tag: string;
} {
	const root = resolveRoot(vaultFolder);
	const folder = new ConfigFolder(root).paths.transcriptsFolder;
	fs.mkdirSync(folder, { recursive: true });
	const tag = path.relative(root, vaultFolder).replaceAll(path.sep, '__');
	return { folder, tag };
}

/**
 * End of every transcript file name for a vault: _<tag>.jsonl.
 * @param tag - the vault's tag.
 * @returns the suffix.
 */
function transcriptSuffix(tag: string): string {
	return `_${tag}.jsonl`;
}

/**
 * Creates a path to a new transcript. Does not create the file.
 * @param vaultFolder - path of the vault
 * @returns - transcript file name
 */
export function newTranscriptFile(vaultFolder: string): string {
	const { folder, tag } = getTranscriptLocation(vaultFolder);
	const { date, time } = getNowTimestamp();
	return path.join(folder, `${date}_${time}${transcriptSuffix(tag)}`);
}

/**
 * Shrinks a PromptRecord to what a model needs to read: model, status, prompt, response.
 * @param record - a full turn record.
 * @returns the turn without timestamp or session ID.
 */
export function toTurn(record: PromptRecord) {
	return {
		model: record.model,
		status: record.output.status,
		prompt: record.prompt,
		response: record.output.response,
	};
}

/**
 * Finds this vault's most recent transcript (other than the current one) and returns its last turns.
 * @param vaultFolder - the vault's folder on disk.
 * @param currentFile - this session's transcript, skipped.
 * @param turns - how many turns to keep from the end.
 * @returns a text block for the base prompt, or '' if there's no previous session.
 */
export function getPreviousSessionTail(
	vaultFolder: string,
	currentFile: string,
	turns: number,
): string {
	const { folder, tag } = getTranscriptLocation(vaultFolder);
	const transcripts = fs.readdirSync(folder);
	const previousName = transcripts
		.filter(
			(t) =>
				t.endsWith(transcriptSuffix(tag)) &&
				t !== path.basename(currentFile),
		)
		.sort()
		.at(-1);
	if (!previousName) return '';
	const previousFile = fs.readFileSync(
		path.join(folder, previousName),
		'utf-8',
	);
	const lines = previousFile.trim().split('\n').slice(-turns);
	const turnLines = lines.map((line) =>
		toTurn(JSON.parse(line) as PromptRecord),
	);
	return `Last ${turns} turns of the previous session in this vault, oldest first:\n${JSON.stringify(turnLines)}`;
}
