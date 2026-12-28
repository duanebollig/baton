let commandsAllowed = false;

/**
 * Sets whether the models may run commands like git, python3, and make without asking.
 * Called on load and whenever the setting changes. Off by default, since python3 and make can run anything.
 * @param allowed - true to let them.
 */
export function setCommandsAllowed(allowed: boolean): void {
	commandsAllowed = allowed;
}

/** True if the user turned commands on in the settings. */
export function areCommandsAllowed(): boolean {
	return commandsAllowed;
}
