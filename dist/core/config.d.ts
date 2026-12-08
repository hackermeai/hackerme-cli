export declare const DEFAULT_PROFILE = "default";
export interface ProfileConfig {
    apiUrl: string;
    /**
     * Origin of the web app, which is NOT always the API origin - locally the API
     * answers on :3000 while nginx serves the SPA on :80. Used to build the links
     * handed to the user for anything that takes a payment.
     */
    webUrl?: string;
    /** IANA zone sent as X-Timezone; the API converts schedule times with it. */
    timezone?: string;
    /** Recorded by `init` from GET /api/sysinfo — diagnostic only, never a gate. */
    serverVersion?: string;
}
export interface CliConfig {
    version: 1;
    defaultProfile: string;
    profiles: Record<string, ProfileConfig>;
}
export declare const KNOWN_ENVIRONMENTS: Record<string, string>;
export declare function loadConfig(): CliConfig;
export declare function saveConfig(config: CliConfig): void;
/** Normalise a base URL: absolute http(s), no trailing slash, no path of its own. */
export declare function normalizeApiUrl(raw: string): string;
/** System IANA timezone, or UTC when the runtime cannot say. */
export declare function systemTimezone(): string;
