const required = [
  'ACTUAL_SERVER_URL',
  'ACTUAL_PASSWORD',
  'ACTUAL_SYNC_ID',
  'ACTUAL_ACCOUNT_ID',
  'ANTHROPIC_API_KEY',
  'SHARED_SECRET',
];

for (const key of required) {
  if (!process.env[key]) {
    console.error(`Missing required env var: ${key}`);
    process.exit(1);
  }
}

module.exports = {
  actualServerURL: process.env.ACTUAL_SERVER_URL,
  actualPassword: process.env.ACTUAL_PASSWORD,
  actualSyncId: process.env.ACTUAL_SYNC_ID,
  actualAccountId: process.env.ACTUAL_ACCOUNT_ID,
  anthropicApiKey: process.env.ANTHROPIC_API_KEY,
  sharedSecret: process.env.SHARED_SECRET,
  port: parseInt(process.env.PORT || '3000', 10),
  dataDir: process.env.DATA_DIR || './data',
};
