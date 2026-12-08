import { Context } from './context';
/** The stored grant for a scope, if one is still valid. */
export declare function stepUpTokenFor(ctx: Context, scope: string): string | undefined;
/**
 * Run `attempt`, and if it is refused for want of a step-up, obtain one
 * interactively and run it again.
 *
 * `attempt` receives the token to send, so callers stay in charge of the actual
 * request. It is retried at most once: a second refusal means something other
 * than a missing grant, and looping would just resend SMS messages.
 *
 * The flow prompts part-way through, so a caller must not run a spinner across
 * the whole call - put it inside `attempt`, where withSpinner clears it before
 * the refusal reaches here.
 */
export declare function withStepUp<T>(ctx: Context, sessionToken: string, attempt: (stepUpToken: string | undefined) => Promise<T>, opts?: {
    scope?: string;
}): Promise<T>;
