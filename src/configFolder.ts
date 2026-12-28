import * as path from 'path';

/** Paths of the files and folders inside _Baton-Config/. */
interface ConfigPaths {
	coreFile: string;
	aboutFile: string;
	memoryFile: string;
	connectorsFile: string;
	skillsFolder: string;
	builtinSkillsFolder: string;
	transcriptsFolder: string;
	// guideFile: string;
}

export class ConfigFolder {
	static readonly NAME = '_Baton-Config';
	public readonly paths: ConfigPaths;

	constructor(root: string) {
		this.paths = this.getRootConfigPaths(root);
	}

	private getRootConfigPaths(root: string): ConfigPaths {
		const folder = path.join(root, ConfigFolder.NAME);
		return {
			coreFile: path.join(folder, 'CORE.md'),
			aboutFile: path.join(folder, 'ABOUT.md'),
			memoryFile: path.join(folder, '.memory.jsonl'),
			connectorsFile: path.join(folder, '.connectors.json'),
			transcriptsFolder: path.join(folder, '.Transcripts'),
			skillsFolder: path.join(folder, 'Skills'),
			builtinSkillsFolder: path.join(folder, '.Skills'),
		};
	}
}
