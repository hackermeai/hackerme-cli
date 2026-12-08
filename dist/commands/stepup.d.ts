import { Command } from 'commander';
export declare function registerStepUp(program: Command): void;
export { stepUpTokenFor } from '../core/step-up';
/** Reminder that an action needs a grant, for human output. */
export declare function hintStepUp(scope: string): void;
