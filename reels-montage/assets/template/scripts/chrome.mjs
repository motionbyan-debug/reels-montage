// Uses an installed Chrome when CHROME_PATH is set; otherwise Remotion fetches its own.
export const browserExecutable = process.env.CHROME_PATH || null;
