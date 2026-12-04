import { Plugin, Notice } from 'obsidian';

export default class BatonPlugin extends Plugin {
	async onload() {
		this.addCommand({
			id: 'hello-world',
			name: 'Say Hello',
			callback: () => new Notice('Hello!'),
		});
	}
}
