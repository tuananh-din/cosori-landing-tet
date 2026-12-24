/**
 * Login limits: where a request comes from (proxy header, IPv6 ranges, clients that hang up), the budget
 * shared by strangers, the own budget of remembered browsers and the reset after the time window.
 * The endpoint itself is covered in api-integration.test.mjs.
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { setTestEnv } from './support-test-env.mjs';

setTestEnv('/nonexistent-data-dir');
const { config } = await import('../server/config.mjs');
const { handleLogin } = await import('../server/auth-session.mjs');
const {
  countFailedLogin, countSuccessfulLogin, isLoginBlocked, loginBudgets, visitorAddress,
} = await import('../server/login-attempt-limiter.mjs');

const requestFrom = (remoteAddress, forwarded) => ({ socket: { remoteAddress }, headers: forwarded ? { 'x-forwarded-for': forwarded } : {} });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe('visitorAddress', () => {
  after(() => { config.trustProxy = false; });

  it('ignores X-Forwarded-For unless TRUST_PROXY is on', () => {
    config.trustProxy = false;
    assert.equal(visitorAddress(requestFrom('127.0.0.1', '8.8.8.8')), '127.0.0.1');
  });

  it('behind a proxy on a private network, uses the last entry (the one the proxy wrote)', () => {
    config.trustProxy = true;
    for (const proxy of ['127.0.0.1', '::ffff:10.0.0.3', '172.17.0.1', '::1']) {
      assert.equal(visitorAddress(requestFrom(proxy, '1.1.1.1, 8.8.8.8')), '8.8.8.8', proxy);
    }
    assert.equal(visitorAddress(requestFrom('10.0.0.3')), '10.0.0.3', 'no header: the proxy itself');
  });

  // Regression: with the Node port open to the internet, attackers wrote the header themselves and got unlimited guesses.
  it('ignores the header of clients that connect directly from the internet', () => {
    config.trustProxy = true;
    assert.equal(visitorAddress(requestFrom('9.9.9.9', '1.2.3.4')), '9.9.9.9');
    assert.equal(visitorAddress(requestFrom('2606:4700::1111', '1.2.3.4')), '2606:4700:0:0::/64');
  });

  // Regression: a closed socket has no address any more; that must not count as "our proxy".
  it('ignores the header of a client that has already hung up', () => {
    config.trustProxy = true;
    assert.equal(visitorAddress(requestFrom(undefined, '1.2.3.4')), '');
  });
});

describe('attempt budgets', () => {
  const original = { ...config.limits };
  let shift = 0;
  const stranger = (n) => loginBudgets(requestFrom(`10.${shift}.0.${n}`));
  const remembered = (n) => loginBudgets(requestFrom(`10.${shift}.0.1`), `browser-${shift}-${n}`);

  before(() => Object.assign(config.limits, { loginAttempts: 3, loginAttemptsTotal: 8, loginWindowMs: 60 }));
  after(() => { Object.assign(config.limits, original); config.trustProxy = false; });
  beforeEach(async () => { shift += 1; await wait(80); }); // the previous window is over

  it('blocks one visitor after a few wrong passwords, others may still try', () => {
    for (let i = 0; i < 3; i += 1) {
      assert.equal(isLoginBlocked(stranger(1)), false);
      countFailedLogin(stranger(1));
    }
    assert.equal(isLoginBlocked(stranger(1)), true);
    assert.equal(isLoginBlocked(stranger(2)), false);
  });

  it('changing address for every guess runs into the shared budget', () => {
    let allowed = 0;
    for (let i = 0; i < 50; i += 1) {
      if (isLoginBlocked(stranger(i))) continue;
      allowed += 1;
      countFailedLogin(stranger(i));
    }
    assert.equal(allowed, 8);
  });

  it('strangers cannot lock out a browser that logged in before, not even from its own address', () => {
    for (let i = 0; i < 8; i += 1) countFailedLogin(stranger(1));
    assert.equal(isLoginBlocked(stranger(1)), true);
    assert.equal(isLoginBlocked(stranger(99)), true);
    assert.equal(isLoginBlocked(remembered(1)), false);
  });

  it('a remembered browser keeps the own limit and leaves the shared budget alone', () => {
    for (let i = 0; i < 3; i += 1) countFailedLogin(remembered(1));
    assert.equal(isLoginBlocked(remembered(1)), true);
    assert.equal(isLoginBlocked(remembered(2)), false);
    for (let i = 0; i < 20; i += 1) countFailedLogin(remembered(2));
    assert.equal(isLoginBlocked(stranger(5)), false);
  });

  it('the right password frees the own budget, not the shared one', () => {
    for (let i = 0; i < 2; i += 1) countFailedLogin(stranger(1));
    countSuccessfulLogin(stranger(1));
    countFailedLogin(stranger(1));
    assert.equal(isLoginBlocked(stranger(1)), false);
    for (let i = 0; i < 5; i += 1) countFailedLogin(stranger(10 + i));
    assert.equal(isLoginBlocked(stranger(99)), true, '3 + 5 wrong passwords in total');
  });

  it('both budgets are free again after the time window', async () => {
    for (let i = 0; i < 8; i += 1) countFailedLogin(stranger(1));
    assert.equal(isLoginBlocked(stranger(1)), true);
    assert.equal(isLoginBlocked(stranger(2)), true);
    await wait(80);
    assert.equal(isLoginBlocked(stranger(1)), false);
    assert.equal(isLoginBlocked(stranger(2)), false);
  });

  // Regression: strangers used up the owner's attempts by forging the owner's address and hanging up at once.
  it('a client that hangs up while its guess is read counts under its real address', async () => {
    config.trustProxy = true;
    const hangUp = () => {
      const socket = { remoteAddress: '9.9.9.9' };
      function* body() { socket.remoteAddress = undefined; yield Buffer.from('{"password":"wrong"}'); }
      return Object.assign(Readable.from(body()), { socket, headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.77' } });
    };
    for (let i = 0; i < 3; i += 1) await assert.rejects(handleLogin(hangUp(), {}), { status: 401 });
    assert.equal(isLoginBlocked(loginBudgets(requestFrom('9.9.9.9'))), true);
    assert.equal(isLoginBlocked(loginBudgets(requestFrom('10.0.0.3', '198.51.100.77'))), false);
  });
});

describe('production limits', () => {
  it('are strict per visitor and leave room for a team in total', () => {
    assert.equal(config.limits.loginAttempts, 5);
    assert.equal(config.limits.loginAttemptsTotal, 50);
    assert.equal(config.limits.loginWindowMs, 10 * 60 * 1000);
  });
});
