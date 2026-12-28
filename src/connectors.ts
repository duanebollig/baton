import * as fs from 'fs';
import { Notice } from 'obsidian';

import { ConfigFolder } from './configFolder';

/** Shape of .connectors.json. Both CLIs read this file as is, so Baton only needs the names. */
interface ConnectorsFile {
	mcpServers?: Record<string, unknown>;
}

/**
 * Reads the connector names from _Baton-Config/.connectors.json (the keys of mcpServers).
 * A file that isn't valid JSON shows a Notice and counts as no connectors, so chat keeps working.
 * @param root - the core root.
 * @returns the names, or an empty list if there's no file.
 */
export function getConnectorNames(root: string): string[] {
	const { connectorsFile } = new ConfigFolder(root).paths;
	if (!fs.existsSync(connectorsFile)) return [];
	try {
		const data = JSON.parse(
			fs.readFileSync(connectorsFile, 'utf-8'),
		) as ConnectorsFile | null;
		return Object.keys(data?.mcpServers ?? {});
	} catch (error) {
		new Notice(`Couldn’t read ${connectorsFile}: ${String(error)}`);
		return [];
	}
}
