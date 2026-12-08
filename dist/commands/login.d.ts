import { Command } from 'commander';
import { StoredUser } from '../core/credentials';
import { HackerMeError } from '../core/errors';
/** The API returns a session, a 2FA challenge, or (2FA mandatory) a 2FA setup demand. */
interface LoginResponse {
    token?: string;
    user?: StoredUser;
    twofa_required?: boolean;
    challenge_token?: string;
    /** Where the challenge code went: 'sms' or 'email'. */
    method?: string;
    twofa_setup_required?: boolean;
    methods?: string[];
    message?: string;
}
export declare function registerLogin(program: Command): void;
export type { LoginResponse };
export { HackerMeError };
