import { matchesName, Skill } from './skills';

/** The first sentence of a description. The rest ("Use when…") is written for the model. */
function firstSentence(description: string): string {
	return description.split(/\.\s/)[0]!.replace(/\.$/, '');
}

/** The list of commands that opens above the input when the message starts with `/`. */
export class SlashMenu {
	private readonly el: HTMLElement;
	private matches: Skill[] = [];
	private selected = 0;

	/**
	 * @param parent - where the menu goes (above the input).
	 * @param input - the chat's text box.
	 * @param getSkills - lists the skills; called each time the menu updates, so new ones show up.
	 */
	constructor(
		parent: HTMLElement,
		private readonly input: HTMLTextAreaElement,
		private readonly getSkills: () => Skill[],
	) {
		this.el = parent.createDiv({ cls: 'baton-slash' });
		this.el.setAttr('role', 'listbox');
		this.el.setAttr('aria-label', 'Commands');
		this.close();
	}

	/** Opens, filters, or closes the menu to match what's typed. It's open while the message is only `/` and part of a name. */
	update(): void {
		const typed = /^\/(\S*)$/.exec(this.input.value)?.[1];
		this.matches =
			typed === undefined
				? []
				: this.getSkills().filter((s) => matchesName(s.name, typed));
		this.selected = 0;
		this.render();
	}

	/** Hides the menu until the input changes again. */
	close(): void {
		this.matches = [];
		this.render();
	}

	/**
	 * Handles a key press while the menu is open: arrows move, Enter or Tab picks, Esc closes.
	 * @param e - the key event.
	 * @returns true if the menu used the key, so the chat should ignore it.
	 */
	handleKey(e: KeyboardEvent): boolean {
		if (this.matches.length === 0 || e.isComposing) return false;
		const skill = this.matches[this.selected]!;
		switch (e.key) {
			case 'ArrowDown':
				this.move(1);
				break;
			case 'ArrowUp':
				this.move(-1);
				break;
			case 'Enter':
				// Shift+Enter is a new line, and a fully typed name is ready to send.
				if (e.shiftKey || this.isFullName()) {
					this.close();
					return false;
				}
				this.pick(skill);
				break;
			case 'Tab':
				this.pick(skill);
				break;
			case 'Escape':
				this.close();
				break;
			default:
				return false;
		}
		e.preventDefault();
		return true;
	}

	/** True if the message is exactly one of the listed commands. */
	private isFullName(): boolean {
		return this.matches.some((s) => this.input.value === `/${s.name}`);
	}

	/** Moves the selection, wrapping around at the ends. */
	private move(step: number): void {
		const count = this.matches.length;
		this.selected = (this.selected + step + count) % count;
		this.render();
	}

	/** Puts the command in the input, ready for the rest of the message. */
	private pick(skill: Skill): void {
		this.input.value = `/${skill.name} `;
		this.close();
		this.input.focus();
	}

	/** Draws the matching commands, or hides the menu if there are none. */
	private render(): void {
		this.el.empty();
		this.el.toggle(this.matches.length > 0);
		this.matches.forEach((skill, i) => {
			const item = this.el.createDiv({ cls: 'baton-slash-item' });
			const isSelected = i === this.selected;
			item.setAttr('role', 'option');
			item.setAttr('aria-selected', String(isSelected));
			item.toggleClass('is-selected', isSelected);
			item.createDiv({
				cls: 'baton-slash-name',
				text: `/${skill.name}`,
			});
			item.createDiv({
				cls: 'baton-slash-desc',
				text: firstSentence(skill.description),
			});
			// mousedown, not click: a click would blur the input first and close the menu.
			item.addEventListener('mousedown', (e) => {
				e.preventDefault();
				this.pick(skill);
			});
			if (isSelected) item.scrollIntoView({ block: 'nearest' });
		});
	}
}
