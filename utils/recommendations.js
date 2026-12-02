function buildRecommendations({ topLoads = [], comparison = null, spending = null }) {
  const candidates = [];
  if (comparison?.valid && comparison.increasePercent > 0) candidates.push({ type: 'comparison', priority: 100, title: 'Konsumsi meningkat', reason: `Naik ${comparison.increasePercent.toFixed(1)}% dibanding periode setara.`, period: comparison.period, assumption: 'Perbandingan memakai periode dengan data valid.', potentialSaving: null, confidence: comparison.confidence || 'medium' });
  const top = topLoads.find((load) => load.valid && load.hours > 0);
  if (top) candidates.push({ type: 'load', priority: 80, title: `${top.name} paling banyak digunakan`, reason: `Tercatat menyala sekitar ${top.hours.toFixed(1)} jam.`, period: top.period || 'hari ini', assumption: `Daya rata-rata ${top.powerW.toFixed(1)} W; pengurangan 2 jam/hari.`, potentialSaving: top.potentialSaving ?? null, confidence: top.confidence || 'medium' });
  if (spending?.risk) candidates.push({ type: 'budget', priority: 70, title: 'Risiko melewati batas pengeluaran', reason: 'Proyeksi akhir bulan melebihi batas yang ditetapkan.', period: spending.period || 'bulan berjalan', assumption: 'Proyeksi berbasis hari observasi yang tersedia.', potentialSaving: null, confidence: spending.confidence || 'medium' });
  return candidates.sort((a, b) => b.priority - a.priority).slice(0, 3);
}

module.exports = { buildRecommendations };
