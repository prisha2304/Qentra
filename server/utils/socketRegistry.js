let ioInstance = null;

/**
 * Register the active Socket.IO server instance.
 */
export const setIO = (io) => {
  ioInstance = io;
};

/**
 * Get the active Socket.IO server instance (or null if not initialized).
 */
export const getIO = () => ioInstance;
