const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const roots = ['controllers', 'routes', 'utils', 'dashboard/js', 'server.js', 'server.local.js'];
const files = [];
function collect(entry) {
  if (!fs.existsSync(entry)) return;
  const stat = fs.statSync(entry);
  if (stat.isFile() && entry.endsWith('.js')) files.push(entry);
  else if (stat.isDirectory()) for (const child of fs.readdirSync(entry)) collect(path.join(entry, child));
}
roots.forEach(collect);
let failed = false;
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  if (result.status !== 0) failed = true;
}
if (failed) process.exit(1);
console.log(`JavaScript syntax check passed: ${files.length} files`);
