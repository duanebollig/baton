import { App, PluginSettingTab, Setting } from 'obsidian';

import { CustomCliPaths, findCli } from './cliPaths';
import type BatonPlugin from './main';
import { ModelName } from './types';

/** Saved in the plugin's data.json. */
export interface BatonSettings {
	cliPaths: CustomCliPaths;
	allowCommands: boolean;
}

export const DEFAULT_SETTINGS: BatonSettings = {
	cliPaths: { claude: '', gemini: '' },
	allowCommands: false,
};

const CLI_SETTINGS: [ModelName, string][] = [
	['claude', 'Claude Code path'],
	['gemini', 'Antigravity (agy) path'],
];

/** Baton's page in Obsidian's settings. */
export class BatonSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private readonly plugin: BatonPlugin,
	) {
		super(app, plugin);
	}

	display(): void {
		this.containerEl.empty();
		for (const [model, name] of CLI_SETTINGS) this.addCliPath(model, name);
		this.addCommandsToggle();
	}

	/** Lets the models run commands without asking. Off unless the user turns it on. */
	private addCommandsToggle(): void {
		const { settings } = this.plugin;
		new Setting(this.containerEl)
			.setName('Let models run commands')
			.setDesc(
				'Lets Claude and Gemini run any command on your computer without asking, like Git, npm or python. Commands can change anything on your computer, including outside this vault. When this is off, both can still read and edit your files.',
			)
			.addToggle((toggle) =>
				toggle
					.setValue(settings.allowCommands)
					.onChange(async (value) => {
						settings.allowCommands = value;
						await this.plugin.saveSettings();
					}),
			);
	}

	/** A path field whose description says which program Baton will run, or why it can't. */
	private addCliPath(model: ModelName, name: string): void {
		const { cliPaths } = this.plugin.settings;
		const setting = new Setting(this.containerEl).setName(name);
		const showStatus = async () => {
			let status: string;
			try {
				status = `Using ${(await findCli(model)).path}`;
			} catch (error) {
				status = (error as Error).message;
			}
			setting.setDesc(status);
		};
		setting.addText((text) =>
			text
				.setPlaceholder('Find automatically')
				.setValue(cliPaths[model])
				.onChange(async (value) => {
					cliPaths[model] = value.trim();
					await this.plugin.saveSettings();
					await showStatus();
				}),
		);
		void showStatus();
	}
}
