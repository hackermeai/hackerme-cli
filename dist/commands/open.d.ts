import { Command } from 'commander';
import { localError, ExitCode } from '../core/errors';
export declare function registerOpen(program: Command): void;
/** Shared by other commands that need to point at a purchase page. */
export declare function purchaseHint(ctx: {
    webUrl: string;
}, page: string, domain?: string): string;
export { localError, ExitCode };
