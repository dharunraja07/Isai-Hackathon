import mongoose from 'mongoose';

let cachedSupportsTransactions = null;

async function checkTransactionSupport() {
  if (cachedSupportsTransactions !== null) {
    return cachedSupportsTransactions;
  }

  try {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    cachedSupportsTransactions = Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    cachedSupportsTransactions = false;
  }

  return cachedSupportsTransactions;
}

export async function runWithTransaction(work) {
  const supportsTransactions = await checkTransactionSupport();

  if (!supportsTransactions) {
    return work(null);
  }

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
