"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerLogout = registerLogout;
const credentials_1 = require("../core/credentials");
const config_1 = require("../core/config");
const output_1 = require("../core/output");
const ui_1 = require("../core/ui");
/*
 * `hackerme logout` - clears the LOCAL credential only.
 *
 * The API issues a stateless 7-day JWT with no session table and no revocation
 * list, so there is no endpoint that can invalidate the token server-side.
 * Deleting the local copy is the entire, honest extent of what this does, and
 * the command says so rather than implying the token is dead. That changes when
 * the api_keys/session work lands; until then, overstating it would be the kind
 * of false assurance a security product cannot afford.
 */
function registerLogout(program) {
    program
        .command('logout')
        .description("Sign out: remove this profile's stored credentials")
        .option('--all', 'remove stored sessions for every profile')
        .action(async (flags, cmd) => {
        const globals = cmd.optsWithGlobals();
        if (flags.all) {
            // Bypasses buildContext deliberately: clearing everything must work even
            // when no profile is configured or the API URL is unusable.
            const removed = (0, credentials_1.clearAllSessions)();
            (0, output_1.ok)({ scope: 'all', removed }, () => {
                if (!removed)
                    return nothing('No stored credentials on any profile.');
                (0, ui_1.success)('Signed out of every profile');
                noteNoServerRevocation();
            });
            return;
        }
        const profile = globals.profile || process.env.HACKERME_PROFILE || config_1.DEFAULT_PROFILE;
        // Read before clearing, only to say accurately what was removed: a key and
        // a session outlive their local copy in different ways.
        const had = (0, credentials_1.getProfileCredentials)(profile);
        const removed = (0, credentials_1.clearSession)(profile);
        (0, output_1.ok)({ profile, removed }, () => {
            if (!removed)
                return nothing(`Not signed in on profile ${profile}. Nothing to remove.`);
            (0, ui_1.success)(`Signed out of profile ${ui_1.c.bold(profile)}`);
            if (had.apiKey) {
                (0, output_1.warn)('local only: the API key itself still works until it is revoked.');
                chatter(ui_1.c.muted(`  If it may have leaked, sign in and run ${ui_1.c.brand('hackerme apikey revoke <id>')}.`));
            }
            else if (had.session) {
                noteNoServerRevocation();
            }
        });
    });
}
function noteNoServerRevocation() {
    (0, output_1.warn)('local only: the API has no session revocation, so the token stays valid until it expires.');
    chatter(ui_1.c.muted('  If you believe it was exposed, change your password to force re-authentication.'));
}
/** `● Not signed in…` - a neutral outcome, not a success and not a failure. */
function nothing(message) {
    chatter(`${ui_1.c.muted(ui_1.sym.info)} ${message}`);
}
/** Human chatter on stderr; silent under --json and --quiet. */
function chatter(text) {
    const o = (0, output_1.outputOptions)();
    if (o.json || o.quiet)
        return;
    process.stderr.write(`${text}\n`);
}
//# sourceMappingURL=logout.js.map