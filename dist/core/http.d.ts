import { HackerMeError } from './errors';
export interface RequestOptions {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    path: string;
    body?: unknown;
    /** Bearer session token. */
    token?: string;
    /** HackerMe API key, sent as X-Api-Key. Mutually exclusive with `token`. */
    apiKey?: string;
    /** Short-lived scoped token for a sensitive route (X-Step-Up-Token). */
    stepUpToken?: string;
    query?: Record<string, string | number | boolean | undefined>;
    headers?: Record<string, string>;
}
export interface ClientOptions {
    apiUrl: string;
    timezone: string;
    timeoutMs: number;
    verbose: boolean;
}
export declare function redactHeaders(headers: Record<string, string>): Record<string, string>;
export declare function redactBody(body: unknown): unknown;
export declare class ApiClient {
    private readonly opts;
    constructor(opts: ClientOptions);
    get apiUrl(): string;
    request<T = any>(req: RequestOptions): Promise<T>;
}
export type { HackerMeError };
