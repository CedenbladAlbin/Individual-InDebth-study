import bcrypt from 'bcryptjs';

/**
 * Error message for an unacceptable new password, or null when it is fine.
 * @param {unknown} password
 */
export function passwordProblem(password) {
  if (typeof password !== 'string' || !password) return 'Password is required.';
  if (password.length < 8) return 'Password must be at least 8 characters.';
  // bcrypt only uses the first 72 bytes
  if (password.length > 72) return 'Password must be at most 72 characters.';
  return null;
}

/** @param {string} password */
export const hashPassword = (password) => bcrypt.hash(password, 10);
