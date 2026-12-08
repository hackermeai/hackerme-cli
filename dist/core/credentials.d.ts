export interface StoredUser {
    id: number;
    email: string;
    name?: string;
    plans?: string[];
    isAdmin?: boolean;
    phone?: string | null;
    phone_verified?: boolean;
    twofa_enabled?: boolean;
    otp_protected_reports?: boolean;
}
export interface Session {
    token: string;
    /** Unix ms, read from the JWT `exp` claim. Absent when the token had none. */
    expiresAt?: number;
    user?: StoredUser;
    /** Unix ms this session was stored. */
    createdAt: number;
}
export interface Pending2fa {
    challengeToken: string;
    email: string;
    /** Where the code went: 'sms' or 'email'. Absent on a pending login saved by an older CLI. */
    method?: string;
    /** Unix ms. The API's challenge token lives 10 minutes. */
    expiresAt: number;
}
/**
 * A step-up grant: proof, valid for a few minutes, that the user re-confirmed by
 * SMS for exactly ONE scope.
 *
 * Stored so the grant and the action that needs it can be separate commands -
 * `hackerme stepup verify --scope generate_api_key` then `hackerme apikey
 * generate`. Without this the caller would have to carry the token by hand,
 * which for an agent means carrying it in its context.
 *
 * Storing it is a smaller exposure than the session token already sitting in
 * this file: it lasts minutes rather than days and unlocks one named action.
 */
export interface StepUpGrant {
    token: string;
    scope: string;
    /** Unix ms, from the API's stated lifetime. */
    expiresAt: number;
}
/**
 * A stored API key.
 *
 * Longer-lived than the 7-day session token — by default it never expires — so
 * it is the more dangerous of the two things this file holds. Stored for the
 * same reason the session is: the alternative is the user pasting it into every
 * command, where it would land in shell history and, when an agent is driving,
 * in the transcript.
 */
export interface StoredApiKey {
    key: string;
    prefix: string;
    last4: string;
    /** Unix ms it was stored locally. */
    setAt: number;
}
export interface ProfileCredentials {
    session?: Session;
    apiKey?: StoredApiKey;
    pending2fa?: Pending2fa;
    /** Keyed by the exact scope string, e.g. `generate_api_key`, `view_report:42`. */
    stepUp?: Record<string, StepUpGrant>;
}
export interface CredentialsFile {
    version: 1;
    profiles: Record<string, ProfileCredentials>;
}
/**
 * Load the credentials file.
 *
 * A too-permissive file is a loud warning rather than a refusal — see the note
 * on checkPermissions in paths.ts. The warning goes to stderr so it can never
 * corrupt `--json` output on stdout.
 */
export declare function loadCredentials(): CredentialsFile;
export declare function saveCredentials(creds: CredentialsFile): void;
export declare function getProfileCredentials(profile: string): ProfileCredentials;
/**
 * Store an API key, replacing any session.
 *
 * A profile holds ONE identity. Leaving a session behind would mean two
 * credentials for the same profile with no rule about which wins, and the answer
 * would differ per command — so signing in with a key signs you out of the
 * password session, and vice versa.
 */
export declare function saveApiKey(profile: string, apiKey: StoredApiKey): void;
export declare function clearApiKey(profile: string): boolean;
export declare function saveSession(profile: string, session: Session): void;
/**
 * Replace the stored token while keeping everything else about the session.
 *
 * Several API calls (setting a phone, verifying it) re-issue the JWT because
 * claims such as `phone_verified` changed. Failing to store the new one leaves
 * the CLI holding a token that asserts the OLD claims - the user verifies a
 * phone and the CLI still believes they have not.
 */
export declare function updateSessionToken(profile: string, token: string, user?: StoredUser): void;
export declare function saveStepUpGrant(profile: string, grant: StepUpGrant): void;
/**
 * A usable grant for `scope`, or undefined.
 *
 * Expiry is judged locally against the deadline the API stated. A grant within
 * a couple of seconds of expiring is treated as already gone: it would lose the
 * race to the server anyway, and reporting "expired, here is how to renew" beats
 * a confusing 403 from the far end.
 */
export declare function getStepUpGrant(profile: string, scope: string, now?: number): StepUpGrant | undefined;
/** Every unexpired grant for a profile. */
export declare function listStepUpGrants(profile: string, now?: number): StepUpGrant[];
/**
 * Delete anything on disk that has expired.
 *
 * Reads used to filter expired grants in memory while leaving them in the file,
 * so a dead step-up token could sit there for hours after it stopped working -
 * invisible to `stepup list`, but plainly there to anyone who opened the file.
 * A credential that can never be used again has no reason to be stored, and
 * "the CLI says it is gone but the file still holds it" is exactly the kind of
 * mismatch that erodes trust in the rest of the model.
 *
 * The expired SESSION token is deliberately left alone: unlike a grant, its
 * presence is information the user wants - it is what lets `status` say "your
 * session expired, sign in again" instead of the much less useful "not signed
 * in". It is equally worthless to an attacker, since the server rejects it.
 *
 * Writes only when something was actually removed, so the common case is a
 * single small read.
 */
export declare function pruneExpiredCredentials(profile: string, now?: number): number;
/** Forget one scope's grant, or all of them. */
export declare function clearStepUpGrants(profile: string, scope?: string): void;
export declare function savePending2fa(profile: string, pending: Pending2fa): void;
export declare function clearPending2fa(profile: string): void;
/** Remove one profile's credentials. Returns false when there was nothing to clear. */
export declare function clearSession(profile: string): boolean;
/** Remove every profile's credentials by deleting the file outright. */
export declare function clearAllSessions(): boolean;
export declare function decodeJwtExpiry(token: string): number | undefined;
/** True when the stored session is absent or past its `exp`. */
export declare function isSessionExpired(session: Session | undefined, now?: number): boolean;
