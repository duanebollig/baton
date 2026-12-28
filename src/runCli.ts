import { spawn } from 'child_process';
import { Cli } from './cliPaths';

/** Most of a CLI's stderr worth keeping for an error message. */
const MAX_STDERR_CHARS = 10_000;

/** A CLI that stopped with an error. */
export class CliError extends Error {}

/**
 * Runs a CLI that prints one JSON event per line, and hands over each event as it arrives.
 * There's no time limit: it runs until it finishes or `signal` aborts it.
 * @param cli - which CLI, and its environment.
 * @param args - its arguments.
 * @param cwd - folder to run it in.
 * @param onEvent - gets each event. Lines that aren't JSON objects are skipped.
 * @param signal - stops the CLI when aborted.
 * Rejects if the CLI can't start, is stopped, or exits with an error.
 */
export function runCli(
	cli: Cli,
	args: string[],
	cwd: string,
	onEvent: (event: unknown) => void,
	signal?: AbortSignal,
): Promise<void> {
	return new Promise((resolve, reject) => {
		const child = spawn(cli.path, args, {
			cwd,
			env: cli.env,
			signal,
			stdio: ['ignore', 'pipe', 'pipe'],
		});

		const readLine = (line: string) => {
			let event: unknown;
			try {
				event = JSON.parse(line);
			} catch {
				return;
			}
			if (typeof event === 'object' && event !== null) onEvent(event);
		};
		let unfinishedLine = '';
		child.stdout.setEncoding('utf8');
		child.stdout.on('data', (chunk: string) => {
			const lines = (unfinishedLine + chunk).split('\n');
			unfinishedLine = lines.pop() ?? '';
			lines.forEach(readLine);
		});

		let stderr = '';
		child.stderr.setEncoding('utf8');
		child.stderr.on('data', (chunk: string) => {
			stderr = (stderr + chunk).slice(-MAX_STDERR_CHARS);
		});

		child.on('error', reject);
		child.on('close', (code, killedBy) => {
			readLine(unfinishedLine);
			if (code === 0) resolve();
			else {
				reject(
					new CliError(
						stderr.trim() ||
							`CLI exited with code ${code ?? killedBy ?? 'unknown'}`,
					),
				);
			}
		});
	});
}
