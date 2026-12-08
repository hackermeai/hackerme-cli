import { ApiClient } from './http';
import { ProfileConfig } from './config';
import { Session, StoredApiKey } from './credentials';
import { OutputOptions } from './output';
export interface GlobalFlags {
    json?: boolean;
    human?: boolean;
    webUrl?: string;
    profile?: string;
    apiUrl?: string;
    timezone?: string;
    timeout?: string;
    color?: boolean;
    verbose?: boolean;
    quiet?: boolean;
}
export interface Context {
    profile: string;
    apiUrl: string;
    /** Origin of the web app, for links the user opens in a browser. */
    webUrl: string;
    timezone: string;
    timeoutMs: number;
    json: boolean;
    verbose: boolean;
    quiet: boolean;
    client: ApiClient;
    /** Resolved profile config, or null when this profile was never `init`ed. */
    profileConfig: ProfileConfig | null;
}
/**
 * Output settings for a set of parsed global flags. Shared by the root
 * preAction hook and buildContext so both can never disagree.
 *
 * --json is forced on when stdout is not a TTY: an agent piping output should
 * never have to remember the flag, and human text in a pipe is unparseable.
 * --human is the escape hatch for the other direction (piping into `less`, or
 * capturing a readable transcript), so the auto-detection is never a trap.
 */
export declare function resolveOutputOptions(flags: GlobalFlags): OutputOptions;
export declare function buildContext(flags: GlobalFlags): Context;
/** Whichever credential this profile holds. */
export type Credential = {
    kind: 'session';
    token: string;
    session: Session;
} | {
    kind: 'apiKey';
    token: string;
    apiKey: StoredApiKey;
};
/**
 * The credential for this profile — a password session or an API key.
 *
 * Every command goes through here, so teaching this one function about keys is
 * what makes the whole CLI key-capable. The key is checked first: a profile
 * holds one identity, and storing a key clears the session, so if a key is
 * present it is definitively the one to use.
 */
export declare function requireCredential(ctx: Context): Credential;
/**
 * Turn a credential into the request fields that carry it.
 *
 * Spread into an ApiClient request so callers never have to remember which
 * header a key uses versus a session: `...credHeaders(cred)`.
 */
export declare function credHeaders(cred: Credential): {
    token?: string;
    apiKey?: string;
};
/**
 * The stored session for this profile, or a typed failure telling the caller to
 * log in. Expiry is checked locally from the JWT `exp` so an expired session
 * reports the right thing instead of a bare 401 round trip.
 */
export declare function requireSession(ctx: Context): Session;
