'use strict';
const mongoose = require('mongoose');
const ApiError = require('./ApiError');
const codes = require('./codes');

/** True for MongoDB errors caused by two transactions touching the same document. */
function isTransientConflict(err) {
  if (!err) return false;
  const labels = err.errorLabels || (err.errorLabelSet ? [...err.errorLabelSet] : []);
  return (
    err.code === 112 || // WriteConflict
    err.codeName === 'WriteConflict' ||
    (Array.isArray(labels) && labels.includes('TransientTransactionError')) ||
    (typeof err.hasErrorLabel === 'function' && err.hasErrorLabel('TransientTransactionError'))
  );
}

/**
 * Runs `work(session)` inside a transaction. Events/notifications must be
 * emitted by the caller AFTER this resolves (i.e. after commit), never inside.
 * Write conflicts are not retried: they become 409 so concurrent requests get
 * a clear "someone else got there first" answer instead of a 500.
 */
async function withTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    session.startTransaction();
    try {
      result = await work(session);
      await session.commitTransaction();
    } catch (err) {
      if (session.inTransaction()) await session.abortTransaction();
      throw err;
    }
    return result;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (isTransientConflict(err)) {
      throw new ApiError(409, codes.CONCURRENT_MODIFICATION, 'Another request changed this data at the same time. Refresh and try again.');
    }
    throw err;
  } finally {
    await session.endSession();
  }
}

module.exports = { withTransaction, isTransientConflict };
