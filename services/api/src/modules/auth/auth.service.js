import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { ConflictError, NotFoundError, UnauthorizedError } from '../../lib/errors.js';
import { generateAccountNumber } from '../../lib/accountNumber.js';

const BCRYPT_ROUNDS = 12;
const WELCOME_BONUS_MINOR = 100_000; // 1,000.00 AED so new users can try transfers

// Compared against when the email does not exist, so response time does not
// reveal which emails are registered (user-enumeration protection).
const DUMMY_HASH = '$2a$10$rwSQlKAgVoRPSXh5hfzohuM2urIGxh.8DsA88J4y9p61KBPV7E63m';

/** Shape returned to clients: never includes the password hash. */
export function toPublicUser(user) {
  return { id: user.id, email: user.email, fullName: user.fullName, role: user.role };
}

/**
 * @param {{ db: object, repo: typeof import('./auth.repository.js').authRepository,
 *           config: import('../../config.js').AppConfig }} deps
 */
export function createAuthService({ db, repo, config }) {
  function issueToken(user) {
    return jwt.sign(
      { email: user.email, name: user.fullName, role: user.role },
      config.jwt.secret,
      { subject: user.id, expiresIn: config.jwt.expiresIn, algorithm: 'HS256' },
    );
  }

  return {
    async login({ email, password }) {
      const user = await repo.findUserByEmail(db, email);
      const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
      if (!user || !valid) {
        throw new UnauthorizedError('Invalid email or password');
      }
      return { token: issueToken(user), user: toPublicUser(user) };
    },

    async register({ email, password, fullName }) {
      const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
      try {
        const user = await db.transaction(async (client) => {
          const created = await repo.insertUser(client, { email, fullName, passwordHash });
          await repo.insertAccountWithOpeningCredit(client, {
            userId: created.id,
            accountNumber: generateAccountNumber(),
            openingMinor: WELCOME_BONUS_MINOR,
          });
          return created;
        });
        return { token: issueToken(user), user: toPublicUser(user) };
      } catch (err) {
        if (err.code === '23505' && err.constraint === 'users_email_lower_uq') {
          throw new ConflictError('An account with this email already exists', 'EMAIL_TAKEN');
        }
        throw err;
      }
    },

    async getProfile(userId) {
      const user = await repo.findUserById(db, userId);
      if (!user) throw new NotFoundError('User not found');
      return toPublicUser(user);
    },
  };
}
