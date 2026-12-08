import { Command } from 'commander';
/**
 * The Cloudflare token for `domain verify`, or null for the plain check. Never an
 * argument: --cloudflare reads $CLOUDFLARE_API_TOKEN, --cloudflare-token-stdin reads stdin.
 */
export declare function resolveCloudflareToken(flags: {
    cloudflare?: boolean;
    cloudflareTokenStdin?: boolean;
}, env?: NodeJS.ProcessEnv): Promise<string | null>;
export declare function registerDomain(program: Command): void;
export interface SubdomainHost {
    host: string;
    url: string;
    ip: string | null;
    http_status: number;
    title: string;
    tech: string[];
    active: boolean;
}
export declare function subdomainHosts(res: any): SubdomainHost[];
