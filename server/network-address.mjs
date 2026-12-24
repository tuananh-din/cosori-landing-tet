/** IP address helpers: which addresses are not on the public internet, and which belong to one visitor. */
import net from 'node:net';

// Loopback, private, link-local, carrier-grade NAT, documentation, tunnel, multicast and reserved ranges.
const IPV4_RANGES = '0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 169.254.0.0/16 172.16.0.0/12 192.0.0.0/24 '
  + '192.0.2.0/24 192.168.0.0/16 198.18.0.0/15 198.51.100.0/24 203.0.113.0/24 224.0.0.0/4 240.0.0.0/4';
const IPV6_RANGES = '::/96 64:ff9b:1::/48 100::/64 2001::/32 2001:db8::/32 2002::/16 fc00::/7 fe80::/10 fec0::/10 ff00::/8';

const nonPublicRanges = new net.BlockList();
for (const range of IPV4_RANGES.split(' ')) {
  const [address, prefix] = range.split('/');
  nonPublicRanges.addSubnet(address, Number(prefix), 'ipv4');
  // The same address as IPv6-only hosting networks write it (NAT64), e.g. 64:ff9b::10.0.0.5.
  nonPublicRanges.addSubnet(`64:ff9b::${address}`, 96 + Number(prefix), 'ipv6');
}
for (const range of IPV6_RANGES.split(' ')) {
  const [address, prefix] = range.split('/');
  nonPublicRanges.addSubnet(address, Number(prefix), 'ipv6');
}

/** True for addresses that are not on the public internet (IPv4-mapped IPv6 included). */
export function isNonPublicAddress(address) {
  const ip = String(address).replace(/%.*$/, ''); // drop an IPv6 zone id such as "fe80::1%en0"
  const family = net.isIP(ip);
  return family === 0 || nonPublicRanges.check(ip, family === 6 ? 'ipv6' : 'ipv4');
}

/**
 * Key for everything one visitor can connect from: the IPv4 address, or the first 64 bits of an
 * IPv6 address (a single home or server usually owns that whole range and can switch inside it).
 */
export function visitorNetwork(address) {
  const ip = String(address).trim()
    .replace(/^\[([^\]]*)\].*$/, '$1') // "[2001:db8::1]:443", some proxies add the port
    .replace(/^([\d.]+):\d+$/, '$1') // "203.0.113.7:51234"
    .replace(/%.*$/, '')
    .replace(/^::ffff:(?=[\d.]+$)/i, ''); // IPv4 client on an IPv6 socket
  if (net.isIP(ip) !== 6) return ip;
  const [head, tail] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array(8 - left.length - right.length).fill('0'), ...right];
  return `${groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(':')}::/64`;
}
