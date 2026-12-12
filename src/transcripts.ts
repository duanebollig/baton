import * as fs from 'fs';
import * as path from 'path';

import { resolveRoot } from './relays';
import { getNowTimestamp } from './utils';
import { PromptRecord } from './types';
import { getRootConfigPaths } from './paths';

function getTranscriptLocation(vaultFolder: string): {
	folder: string;
	tag: string;
} {
	const root = resolveRoot(vaultFolder);
	const folder = getRootConfigPaths(root).transcriptsFolder;
	fs.mkdirSync(folder, { recursive: true });
	const tag = path.relative(root, vaultFolder).replaceAll(path.sep, '__');
	return { folder, tag };
}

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

export function toTurn(record: PromptRecord) {
	return {
		model: record.model,
		status: record.output.status,
		prompt: record.prompt,
		response: record.output.response,
	};
}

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
