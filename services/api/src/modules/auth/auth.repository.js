/**
 * Data access for users. Each function takes an `executor` (pool or
 * transaction client) so callers decide the transactional boundary.
 */

const USER_COLUMNS = 'id, email, full_name, password_hash, role, created_at';

function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    passwordHash: row.password_hash,
    role: row.role,
    createdAt: row.created_at,
  };
}

export const authRepository = {
  async findUserByEmail(executor, email) {
    const { rows } = await executor.query(
      `SELECT ${USER_COLUMNS} FROM users WHERE lower(email) = lower($1)`,
      [email],
    );
    return mapUser(rows[0]);
  },

  async findUserById(executor, id) {
    const { rows } = await executor.query(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [id]);
    return mapUser(rows[0]);
  },

  async insertUser(executor, { email, fullName, passwordHash }) {
    const { rows } = await executor.query(
      `INSERT INTO users (email, full_name, password_hash)
       VALUES ($1, $2, $3) RETURNING ${USER_COLUMNS}`,
      [email, fullName, passwordHash],
    );
    return mapUser(rows[0]);
  },

  async insertAccountWithOpeningCredit(executor, { userId, accountNumber, openingMinor }) {
    const { rows } = await executor.query(
      `INSERT INTO accounts (user_id, account_number, type, currency, balance_minor)
       VALUES ($1, $2, 'current', 'AED', $3) RETURNING id`,
      [userId, accountNumber, openingMinor],
    );
    await executor.query(
      `INSERT INTO transactions (account_id, direction, amount_minor, balance_after_minor,
                                 category, description, counterparty)
       VALUES ($1, 'credit', $2, $2, 'opening', 'Welcome bonus', 'FinSight Bank')`,
      [rows[0].id, openingMinor],
    );
    return rows[0].id;
  },
};
