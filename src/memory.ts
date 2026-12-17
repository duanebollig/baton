import * as fs from 'fs';
import { ConfigFolder } from './configFolder';

/** One line of .memory.jsonl. */
export interface MemoryEntry {
	name: string;
	desc: string;
	date: string;
}

/**
 * Reads the long-term memory file, drops bad lines, keeps only the latest entry per name,
 * and writes the cleaned list back to the file.
 * @param root - the core root.
 * @returns the memory block for the base prompt: a header with the file's path, then one JSON entry per line.
 */
export function loadMemory(root: string): string {
	const memoryFile = new ConfigFolder(root).paths.memoryFile;
	const header = `Long term memory at ${memoryFile}`;
	const emptyHeader = `${header} (empty).`;
	if (!fs.existsSync(memoryFile)) return emptyHeader;
	const text = fs.readFileSync(memoryFile, 'utf-8');
	const trimmed = text.trim();
	if (trimmed.length === 0) return emptyHeader;
	const entries = trimmed
		.split('\n')
		.map((line) => {
			try {
				const obj = JSON.parse(line) as Partial<MemoryEntry> | null;
				if (
					typeof obj?.name !== 'string' ||
					typeof obj?.desc !== 'string' ||
					typeof obj?.date !== 'string'
				)
					return null;
				return obj as MemoryEntry;
			} catch {
				return null;
			}
		})
		.filter((e) => e !== null);
	const latestByName = new Map<string, MemoryEntry>();
	for (const entry of entries) {
		latestByName.set(entry.name, entry);
	}
	const deduped = [...latestByName.values()];
	if (deduped.length === 0) return emptyHeader;
	const lines = deduped.map((entry) => JSON.stringify(entry));
	const joined = lines.join('\n');
	fs.writeFileSync(memoryFile, joined + '\n');
	return `${header}. One JSON entry per line (name, desc, date of last change):\n${joined}`;
}
