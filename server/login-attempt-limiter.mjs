/**
 * Slows down password guessing without letting strangers lock the owner out ("device cookies"):
 * - a browser that logged in before is recognised by its signed cookie and has a budget of its own;
 * - everybody else gets a few wrong passwords per address, and all of them together share one larger
 *   budget, because an attacker can change address every time.
 * The counters live in memory: restarting the server clears them.
 */
import { config } from './config.mjs';
import { isNonPublicAddress, visitorNetwork } from './network-address.mjs';

const STRANGERS = 'strangers';
const failures = new Map(); // budget name -> { count, resetAt }

/**
 * Where a request comes from. X-Forwarded-For counts only when the connection comes from a private
 * network, i.e. from our reverse proxy. Its LAST entry is the one that proxy wrote; earlier ones can
 * be forged. The address is empty when the client has already hung up: that is not our proxy either.
 */
export function visitorAddress(req) {
  const peer = req.socket?.remoteAddress || '';
  const viaProxy = config.trustProxy && peer !== '' && isNonPublicAddress(peer);
  const forwarded = viaProxy ? String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() : '';
  return visitorNetwork(forwarded || peer);
}

/** The budgets one login attempt uses up; the visitor's own budget comes first. */
export const loginBudgets = (req, deviceId) => (deviceId ? [`device ${deviceId}`] : [`address ${visitorAddress(req)}`, STRANGERS]);

function currentEntry(budget) {
  const entry = failures.get(budget);
  return entry && entry.resetAt > Date.now() ? entry : { count: 0, resetAt: Date.now() + config.limits.loginWindowMs };
}

export function isLoginBlocked(budgets) {
  const { loginAttempts, loginAttemptsTotal } = config.limits;
  return budgets.some((budget) => currentEntry(budget).count >= (budget === STRANGERS ? loginAttemptsTotal : loginAttempts));
}

export function countFailedLogin(budgets) {
  for (const [budget, entry] of failures) if (entry.resetAt <= Date.now()) failures.delete(budget);
  for (const budget of budgets) {
    const entry = currentEntry(budget);
    entry.count += 1;
    failures.set(budget, entry);
  }
}

/** After the right password only the visitor's own budget is free again, not the shared one. */
export const countSuccessfulLogin = ([ownBudget]) => failures.delete(ownBudget);
