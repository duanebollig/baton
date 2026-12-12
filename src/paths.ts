import * as path from 'path';

interface ConfigLayoutPaths {
	coreFile: string;
	memoryFile: string;
	// connectorsFile: string;
	// skillsFolder: string;
	transcriptsFolder: string;
	// guideFile: string;
}

const CONFIG_FOLDER_NAME = '_Baton-Config';

export const RELAY_FILENAME = 'RELAY.md';

export function getRootConfigPaths(root: string): ConfigLayoutPaths {
	const configFolder = path.join(root, CONFIG_FOLDER_NAME);
	return {
		coreFile: path.join(configFolder, 'CORE.md'),
		memoryFile: path.join(configFolder, '.memory.jsonl'),
		transcriptsFolder: path.join(configFolder, '.Transcripts'),
	};
}
