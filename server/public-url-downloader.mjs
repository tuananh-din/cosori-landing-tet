/**
 * Opens a file on a PUBLIC http(s) URL for the "import media from URL" feature.
 * SSRF guard: every address is checked at the moment the socket connects (custom DNS lookup), so
 * DNS names and redirects that lead to this machine or the local network are refused as well.
 */
import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { HttpError } from './http-helpers.mjs';
import { isNonPublicAddress } from './network-address.mjs';

const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 180_000;
const REQUEST_HEADERS = { accept: 'image/*,video/*,*/*;q=0.5', 'accept-encoding': 'identity', 'user-agent': 'Mozilla/5.0 (compatible; landing-cms)' };

function request(url, { isBlocked, signal }) {
  const refusal = () => new HttpError(400, 'Không thể tải từ địa chỉ nội bộ.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  // IP literals never go through DNS, so they are checked here; names are checked in lookup().
  if (net.isIP(host) && isBlocked(host)) throw refusal();
  const lookup = (hostname, options, callback) => dns.lookup(hostname, options, (err, result, family) => {
    if (err) return callback(err);
    const addresses = Array.isArray(result) ? result.map((entry) => entry.address) : [result];
    return addresses.some(isBlocked) ? callback(refusal()) : callback(null, result, family);
  });
  return new Promise((resolve, reject) => {
    const client = url.protocol === 'https:' ? https : http;
    client.get(url, { agent: false, lookup, signal, headers: REQUEST_HEADERS }, resolve).on('error', reject);
  });
}

/**
 * Follow redirects and return `{ stream, type, length }` of the first 200 response.
 * The caller must consume or destroy `stream`. Options exist for tests (local fixture servers).
 */
export async function openPublicUrl(startUrl, { isBlocked = isNonPublicAddress, timeoutMs = TIMEOUT_MS } = {}) {
  const signal = AbortSignal.timeout(timeoutMs);
  let url = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (!['http:', 'https:'].includes(url.protocol)) throw new HttpError(400, 'Chỉ hỗ trợ đường dẫn http(s).');
    let response;
    try {
      response = await request(url, { isBlocked, signal });
    } catch (err) {
      throw err instanceof HttpError ? err : new HttpError(502, 'Không tải được file từ URL này.');
    }
    const { statusCode, headers } = response;
    const encoding = headers['content-encoding'] || 'identity';
    if (statusCode === 200 && encoding === 'identity') {
      return { stream: response, type: String(headers['content-type'] || '').toLowerCase(), length: Number(headers['content-length'] || 0) };
    }
    response.destroy();
    if (statusCode === 200) throw new HttpError(502, 'Máy chủ nguồn gửi file ở dạng nén không hỗ trợ.');
    if (statusCode < 300 || statusCode > 399 || !headers.location) throw new HttpError(502, `Máy chủ nguồn trả về lỗi ${statusCode}.`);
    try { url = new URL(headers.location, url); } catch { throw new HttpError(502, 'Máy chủ nguồn chuyển hướng tới địa chỉ không hợp lệ.'); }
  }
  throw new HttpError(502, 'Đường dẫn chuyển hướng quá nhiều lần.');
}
