export declare function isInteractive(): boolean;
/** Prompt for a line of visible text. */
export declare function promptText(question: string, opts?: {
    default?: string;
}): Promise<string>;
/**
 * Prompt for a secret without echoing it.
 *
 * Implemented by hand rather than with readline's output-muting trick, which on
 * some terminals still writes the character before the mute callback runs. Raw
 * mode gives an unambiguous guarantee: keystrokes are consumed here and never
 * echoed.
 */
export declare function promptSecret(question: string): Promise<string>;
/** Read all of stdin. Used by --password-stdin; a trailing newline is stripped. */
export declare function readStdin(): Promise<string>;
/**
 * Resolve a secret from either stdin or an interactive prompt.
 * `fromStdin` is the value of the command's --*-stdin flag.
 */
export declare function resolveSecret(fromStdin: boolean, question: string, nextIfImpossible?: string[]): Promise<string>;
/** Yes/no confirmation. Returns `defaultValue` when non-interactive. */
export declare function confirm(question: string, defaultValue?: boolean): Promise<boolean>;
export interface Choice<T extends string = string> {
    value: T;
    label: string;
    /** Muted text after the label - a price, a duration, what it is for. */
    hint?: string;
}
/**
 * Pick one option with the arrow keys (or j/k, or its number), Enter to accept.
 *
 * Falls back to a numbered text prompt when raw mode is unavailable, so it
 * works in every terminal promptText works in. Ctrl+C cancels, exactly as a
 * secret prompt does, rather than silently choosing the default.
 */
export declare function promptSelect<T extends string>(question: string, choices: Array<Choice<T>>, opts?: {
    default?: T;
}): Promise<T>;
