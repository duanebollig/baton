import * as path from 'path';

/** Paths of the files and folders inside _Baton-Config/. */
interface ConfigLayoutPaths {
	coreFile: string;
	memoryFile: string;
	// connectorsFile: string;
	// skillsFolder: string;
	transcriptsFolder: string;
	// guideFile: string;
}

const CONFIG_FOLDER_NAME = '_Baton-Config';

/** Name of the instruction file any vault folder can have. */
export const RELAY_FILENAME = 'RELAY.md';

/**
 * Builds the paths of everything inside the root's _Baton-Config/ folder.
 * Only computes paths; nothing is created or checked.
 * @param root - the core root.
 * @returns the config paths.
 */
export function getRootConfigPaths(root: string): ConfigLayoutPaths {
	const configFolder = path.join(root, CONFIG_FOLDER_NAME);
	return {
		coreFile: path.join(configFolder, 'CORE.md'),
		memoryFile: path.join(configFolder, '.memory.jsonl'),
		transcriptsFolder: path.join(configFolder, '.Transcripts'),
	};
}
