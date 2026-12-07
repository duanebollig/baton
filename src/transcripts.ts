import * as fs from 'fs';
import * as path from 'path';

import { getBrainRoot } from './instructions';
import { getNowTimestamp } from './utils';
import { PromptRecord } from './types';

function getTranscriptLocation(vaultPath: string): {
	folder: string;
	tag: string;
} {
    const root = getBrainRoot(vaultPath) ?? vaultPath;
    const folder = path.join(root, 'Transcripts');
    fs.mkdirSync(folder, { recursive: true });
    const tag = path.relative(root, vaultPath).replaceAll(path.sep, '__');
    return { folder, tag };
}

function transcriptSuffix(tag: string): string {
    return `_${tag}.jsonl`;
}

/**
 * Creates a path to a new transcript. Does not create the file.
 * @param vaultPath - path of the vault
 * @returns - transcript file name
 */
export function newTranscriptPath(vaultPath: string): string {
    const { folder, tag } = getTranscriptLocation(vaultPath);
    const { date, time } = getNowTimestamp();
    return path.join(
        folder,
        `${date}_${time}${transcriptSuffix(tag)}`,
    );
}

export function toTurn(record: PromptRecord) {
    return {
        model: record.model,
        status: record.output.status,
        prompt: record.prompt,
        response: record.output.response,
    }
}

export function getPreviousSessionTail(
	vaultPath: string,
	currentFile: string,
    turns: number,
): string {
    const { folder, tag } = getTranscriptLocation(vaultPath);
    const transcripts = fs.readdirSync(folder);
    const previousName = transcripts.filter(
        (t) =>
            t.endsWith(transcriptSuffix(tag)) &&
            t !== path.basename(currentFile),
    ).sort().at(-1);
    if (!previousName) return '';
    const previousFile = fs.readFileSync(path.join(folder, previousName), 'utf-8');
    const lines = previousFile.trim().split('\n').slice(-turns);
    const turnLines = lines.map((line) => toTurn(JSON.parse(line) as PromptRecord));
    return `Last ${turns} turns of the previous session in this vault, oldest first: ${JSON.stringify(turnLines)}`;
}
