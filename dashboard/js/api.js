/**
 * Ambil data dari API. Jika gagal, error dilempar ke pemanggil.
 */
async function fetchJSON(url, options = {}) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}
