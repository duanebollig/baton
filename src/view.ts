import { ItemView } from 'obsidian';

export const VIEW_ID = 'baton-view';

export class BatonView extends ItemView {
	getViewType(): string {
		return VIEW_ID;
	}
	getDisplayText(): string {
		return 'Baton';
	}
	protected async onOpen(): Promise<void> {
		this.contentEl.setText('Baton is open');
	}
}
