/** Address classification used by the URL import (SSRF guard) and by the login limits. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isNonPublicAddress, visitorNetwork } from '../server/network-address.mjs';

describe('isNonPublicAddress', () => {
  it('flags loopback, private, link-local, CGNAT, multicast, reserved and tunnel ranges', () => {
    for (const ip of [
      '127.0.0.1', '0.0.0.0', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254',
      '100.64.0.1', '224.0.0.1', '255.255.255.255', '::1', '::', '::7f00:1', 'fe80::1%en0', 'fd12::1', '2002:7f00:1::',
    ]) assert.equal(isNonPublicAddress(ip), true, ip);
  });

  it('flags IPv4-mapped IPv6 forms of private addresses', () => {
    for (const ip of ['::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:a9fe:a9fe']) assert.equal(isNonPublicAddress(ip), true, ip);
  });

  // Regression: on IPv6-only hosts, 64:ff9b::10.0.0.5 is translated to the private address 10.0.0.5.
  it('flags NAT64 forms of private addresses but accepts those of public ones', () => {
    for (const ip of ['64:ff9b::a00:5', '64:ff9b::7f00:1', '64:ff9b::169.254.169.254', 'fec0::1']) assert.equal(isNonPublicAddress(ip), true, ip);
    assert.equal(isNonPublicAddress('64:ff9b::8.8.8.8'), false);
  });

  it('accepts public addresses and treats anything that is not an IP as unsafe', () => {
    for (const ip of ['8.8.8.8', '172.15.0.1', '172.32.0.1', '100.128.0.1', '2606:4700:4700::1111', '::ffff:8.8.8.8']) {
      assert.equal(isNonPublicAddress(ip), false, ip);
    }
    assert.equal(isNonPublicAddress('example.com'), true);
  });
});

describe('visitorNetwork', () => {
  it('keeps IPv4 addresses, also when mapped to IPv6 or sent with a port', () => {
    for (const form of ['8.8.8.8', ' 8.8.8.8 ', '8.8.8.8:51234', '::ffff:8.8.8.8', '::FFFF:8.8.8.8']) {
      assert.equal(visitorNetwork(form), '8.8.8.8', form);
    }
  });

  it('groups IPv6 addresses by their first 64 bits, whatever the notation', () => {
    for (const form of [
      '2001:4860:12:3::1', '2001:4860:0012:0003:aaaa:bbbb:cccc:dddd', '2001:4860:12:3:ffff::', '[2001:4860:12:3::9]:443', '2001:4860:12:3::1%eth0',
    ]) assert.equal(visitorNetwork(form), '2001:4860:12:3::/64', form);
    assert.equal(visitorNetwork('2001:4860:12:4::1'), '2001:4860:12:4::/64');
    assert.equal(visitorNetwork('::1'), '0:0:0:0::/64');
  });

  it('returns anything else unchanged', () => {
    assert.equal(visitorNetwork('unknown'), 'unknown');
    assert.equal(visitorNetwork(''), '');
  });
});
