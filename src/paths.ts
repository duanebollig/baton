import * as path from 'path';

interface ConfigLayoutPaths {
	brainFile: string;
	memoryFile: string;
	// connectorsFile: string;
	// skillsFolder: string;
	transcriptsFolder: string;
	// guideFile: string;
}

const CONFIG_FOLDER_NAME = 'Baton-Config';

export const INSTRUCTIONS_FILENAME = 'INSTRUCTIONS.md';

export function configPaths(root: string): ConfigLayoutPaths {
	const configPath = path.join(root, CONFIG_FOLDER_NAME);
	return {
		brainFile: path.join(configPath, 'BRAIN.md'),
		memoryFile: path.join(configPath, '.memory.jsonl'),
		transcriptsFolder: path.join(configPath, '.Transcripts'),
	};
}
