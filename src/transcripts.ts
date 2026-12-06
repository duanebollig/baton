import * as fs from 'fs';
import * as path from 'path';

import { getBrainRoot } from './instructions';
import { getNowTimestamp } from './utils';

export function ensureTranscriptsFolder(root: string): string {
	const transcriptsPath = path.join(
		root,
		'Transcripts',
	);
	fs.mkdirSync(transcriptsPath, { recursive: true });
	return transcriptsPath;
}
/**
 * Creates a path to a new transcript. Does not create the file. 
 * @param vaultPath - path of the vault
 * @returns - transcript file name
 */
export function newTranscriptPath(vaultPath: string): string {
    const root = getBrainRoot(vaultPath) ?? vaultPath;
    const folder = ensureTranscriptsFolder(root);
    const vaultTag = path.relative(root, vaultPath).replace(/\//g, '__');
    const { date, time } = getNowTimestamp();
    return path.join(folder, `${date}_${time}_${vaultTag}.jsonl`);
}

