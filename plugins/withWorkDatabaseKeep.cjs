const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('node:fs/promises');
const path = require('node:path');

// WorkManager creates Room's generated database reflectively before React starts.
const rules = [
  '-keep class androidx.work.impl.WorkDatabase { *; }',
  '-keep class androidx.work.impl.WorkDatabase_Impl { public <init>(); *; }',
];

module.exports = config => withDangerousMod(config, ['android', async mod => {
  const file = path.join(mod.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
  const existing = await fs.readFile(file, 'utf8');
  const missing = rules.filter(rule => !existing.includes(rule));
  if (missing.length) await fs.appendFile(file, '\n' + missing.join('\n') + '\n');
  return mod;
}]);
