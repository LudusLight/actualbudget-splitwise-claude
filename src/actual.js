const api = require('@actual-app/api');
const config = require('./config');

let lastSyncTime = null;

async function initActual() {
  const fs = require('fs');
  const dataDir = config.dataDir + '/actual';
  fs.mkdirSync(dataDir, { recursive: true });

  await api.init({
    serverURL: config.actualServerURL,
    password: config.actualPassword,
    dataDir,
  });
  await api.downloadBudget(config.actualSyncId);
  await api.sync();
  lastSyncTime = new Date().toISOString();
  console.log('Actual Budget connected and synced');
}

async function shutdown() {
  await api.shutdown();
}

async function getCategories() {
  await api.sync();
  lastSyncTime = new Date().toISOString();

  const groups = await api.getCategoryGroups();
  const categories = await api.getCategories();

  const groupMap = {};
  for (const g of groups) {
    groupMap[g.id] = g.name;
  }

  return categories
    .filter((c) => !c.is_income && !c.hidden)
    .map((c) => ({
      id: c.id,
      name: c.name,
      group: groupMap[c.group_id] || 'Other',
    }));
}

async function findMatchingTransaction(accountId, amount, date) {
  const transactions = await api.getTransactions(accountId, date, date);
  return transactions.find(
    (t) => t.amount === amount && !t.subtransactions?.length
  );
}

async function createSplitTransaction(accountId, { date, payee, total, subtransactions, importedId }) {
  const transaction = {
    date,
    amount: -total,
    payee_name: payee,
    imported_id: importedId,
    cleared: false,
    subtransactions: subtransactions.map((sub) => ({
      amount: -sub.amount,
      category: sub.categoryId,
      notes: sub.notes,
    })),
  };

  const result = await api.importTransactions(accountId, [transaction]);
  await api.sync();
  lastSyncTime = new Date().toISOString();
  return result;
}

async function deleteTransaction(id) {
  await api.deleteTransaction(id);
}

function getLastSyncTime() {
  return lastSyncTime;
}

module.exports = {
  initActual,
  shutdown,
  getCategories,
  findMatchingTransaction,
  createSplitTransaction,
  deleteTransaction,
  getLastSyncTime,
};
