import * as path from 'path';

/** What a model is doing right now, like "Running" + "npm run build". */
export interface Activity {
	action: string;
	/** The file, command, or search it's about. */
	detail?: string;
}

export const THINKING: Activity = { action: 'Thinking' };
export const REPLYING: Activity = { action: 'Writing the reply' };

/** What to show for each tool. Claude's names come first, then AGY's. */
const TOOL_ACTIONS: Record<string, string> = {
	Read: 'Reading',
	read_file: 'Reading',
	view_file: 'Reading',
	Edit: 'Editing',
	NotebookEdit: 'Editing',
	edit_file: 'Editing',
	multi_replace_file_content: 'Editing',
	notebook_edit: 'Editing',
	replace_file_content: 'Editing',
	sed_file: 'Editing',
	Write: 'Writing',
	write_file: 'Writing',
	write_to_file: 'Writing',
	Bash: 'Running',
	run_command: 'Running',
	Glob: 'Finding files',
	find_by_name: 'Finding files',
	list_dir: 'Listing',
	Grep: 'Searching files',
	grep_search: 'Searching files',
	WebSearch: 'Searching the web',
	search_web: 'Searching the web',
	WebFetch: 'Reading',
	read_url_content: 'Reading',
	Agent: 'Running a helper agent',
	invoke_subagent: 'Running a helper agent',
	call_mcp_tool: 'Using a connector',
	ToolSearch: 'Thinking',
};

/** Input fields that hold a path (shown as the file's name), lowercase. */
const PATH_FIELDS = [
	'file_path',
	'notebook_path',
	'path',
	'absolutepath',
	'targetfile',
	'directorypath',
];
/** Input fields shown as they are, lowercase. */
const TEXT_FIELDS = ['command', 'commandline', 'url', 'description'];
/** The same, for searches, which can also have a path. */
const SEARCH_FIELDS = ['pattern', 'query'];

/** The first of `fields` that has text in `input`, ignoring case. */
function findField(
	input: Record<string, unknown>,
	fields: string[],
): string | undefined {
	for (const field of fields) {
		const match = Object.entries(input).find(
			([key, value]) =>
				key.toLowerCase() === field &&
				typeof value === 'string' &&
				value.trim() !== '',
		);
		if (match) return (match[1] as string).trim();
	}
	return undefined;
}

/**
 * Describes a tool call for the status line.
 * @param tool - the tool's name in the CLI.
 * @param input - what the model passed to it. Empty while the model is still writing it.
 * @returns what to show.
 */
export function describeTool(
	tool: string,
	input: Record<string, unknown> = {},
): Activity {
	if (tool === 'ToolSearch') return THINKING;
	const connector = /^mcp__(.+?)__/.exec(tool)?.[1];
	if (connector) return { action: 'Using', detail: connector };

	const action = TOOL_ACTIONS[tool];
	if (!action) return { action: 'Using', detail: tool.replace(/_/g, ' ') };

	const search = findField(input, SEARCH_FIELDS);
	if (search) return { action, detail: search };
	const file = findField(input, PATH_FIELDS);
	if (file) return { action, detail: path.basename(file) };
	const detail = findField(input, TEXT_FIELDS);
	if (detail) return { action, detail };
	// "Reading" alone sounds unfinished.
	return { action: action.includes(' ') ? action : `${action}…` };
}

/** Follows the tools a model has running, and reports what to show whenever that changes. */
export class ActivityTracker {
	/** Running tools by ID, oldest first. */
	private running = new Map<string, Activity>();

	constructor(private readonly onChange: (activity: Activity) => void) {}

	/** A tool started. */
	start(id: string, activity: Activity): void {
		this.running.set(id, activity);
		this.onChange(activity);
	}

	/** A tool finished: back to the newest one still running, or to thinking. */
	finish(id: string): void {
		if (!this.running.delete(id)) return;
		this.onChange([...this.running.values()].pop() ?? THINKING);
	}

	/** Something other than a tool. Doesn't hide a tool that's still running. */
	show(activity: Activity): void {
		if (this.running.size === 0) this.onChange(activity);
	}
}
