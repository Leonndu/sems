function normalizeResetRequestId(value) {
  const text = typeof value === 'string' ? value.trim() : (typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : '');
  if (!/^\d+$/.test(text)) return null;
  return text.replace(/^0+(?=\d)/, '');
}

function nextResetRequestId(value) {
  const normalized = normalizeResetRequestId(value);
  if (normalized === null) throw new Error('reset_request_id tidak valid');
  const current = BigInt(normalized);
  const max = 18446744073709551615n;
  if (current >= max) throw new Error('reset_request_id mencapai batas BIGINT UNSIGNED');
  return (current + 1n).toString();
}

module.exports = { normalizeResetRequestId, nextResetRequestId };
