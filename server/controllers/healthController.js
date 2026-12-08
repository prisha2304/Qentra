import mongoose from 'mongoose';

const DB_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/**
 * Health check handler confirming API and database status.
 */
export const getHealth = (req, res) => {
  const readyState = mongoose.connection.readyState;

  res.status(200).json({
    status: 'ok',
    message: 'Qentra API is running',
    environment: process.env.NODE_ENV || 'development',
    database: DB_STATES[readyState] || 'unknown',
    timestamp: new Date().toISOString(),
  });
};
