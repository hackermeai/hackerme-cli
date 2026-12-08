import { Command } from 'commander';
import { Context } from '../core/context';
import { StoredUser } from '../core/credentials';
interface VerifyResponse {
    verified: boolean;
    token: string;
    applied?: {
        login_otp: boolean;
        otp_protected_reports: boolean;
    };
    user?: StoredUser;
}
export declare function registerPhone(program: Command): void;
export type { VerifyResponse as PhoneVerifyResponse };
export type { Context as PhoneContext };
