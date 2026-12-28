let commandsAllowed = false;

/**
 * Sets whether the models may run any command (git, npm, python3...) without asking.
 * Called on load and whenever the setting changes. Off by default, since commands can change anything on the computer.
 * @param allowed - true to let them.
 */
export function setCommandsAllowed(allowed: boolean): void {
	commandsAllowed = allowed;
}

/** True if the user turned commands on in the settings. */
export function areCommandsAllowed(): boolean {
	return commandsAllowed;
}
