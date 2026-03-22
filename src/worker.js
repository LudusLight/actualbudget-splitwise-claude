const db = require('./db');
const actual = require('./actual');
const { extractReceipt } = require('./extract');
const config = require('./config');

let running = false;
let intervalId = null;

function buildSubtransactions(items, tax, categoryMap) {
  // Group items by category
  const groups = {};
  for (const item of items) {
    const key = item.category;
    if (!groups[key]) groups[key] = { items: [], total: 0 };
    groups[key].items.push(item);
    groups[key].total += item.amount;
  }

  const subtransactions = [];

  for (const [categoryName, group] of Object.entries(groups)) {
    const categoryId = categoryMap[categoryName] || null;
    const notes = group.items.map((i) => i.name).join(', ');
    subtransactions.push({
      amount: group.total,
      categoryId,
      notes,
    });
  }

  // Add tax as its own subtransaction
  if (tax > 0) {
    const taxCategoryId = categoryMap['Tax'] || categoryMap['Taxes'] || null;
    subtransactions.push({
      amount: tax,
      categoryId: taxCategoryId,
      notes: 'Tax',
    });
  }

  return subtransactions;
}

async function processJob(job) {
  const categories = await actual.getCategories();
  const categoryMap = {};
  for (const c of categories) {
    categoryMap[c.name] = c.id;
  }

  const result = await extractReceipt(job.image, job.media_type, categories);

  const subtransactions = buildSubtransactions(result.items, result.tax, categoryMap);
  const importedId = `receipt-${job.image_hash}`;

  // Check for existing unsplit transaction to replace
  const existing = await actual.findMatchingTransaction(
    config.actualAccountId,
    -result.total,
    result.date
  );
  if (existing) {
    console.log(`Deleting matching transaction ${existing.id} for $${(result.total / 100).toFixed(2)}`);
    await actual.deleteTransaction(existing.id);
  }

  await actual.createSplitTransaction(config.actualAccountId, {
    date: result.date,
    payee: result.store_name,
    total: result.total,
    subtransactions,
    importedId,
  });

  return result;
}

async function tick() {
  if (running) return;
  running = true;

  try {
    const job = db.claimJob();
    if (!job) {
      running = false;
      return;
    }

    console.log(`Processing job ${job.id} (attempt ${job.attempts + 1})`);

    try {
      const result = await processJob(job);
      db.completeJob(job.id, result);
      console.log(`Job ${job.id} completed`);
    } catch (err) {
      console.error(`Job ${job.id} failed:`, err.message);
      db.failJob(job.id, err.message);
    }
  } catch (err) {
    console.error('Worker tick error:', err.message);
  } finally {
    running = false;
  }
}

function startWorker() {
  console.log('Worker started (polling every 2s)');
  intervalId = setInterval(tick, 2000);
}

function stopWorker() {
  if (intervalId) clearInterval(intervalId);
}

function isWorkerRunning() {
  return running;
}

module.exports = { startWorker, stopWorker, isWorkerRunning, processJob, buildSubtransactions };
