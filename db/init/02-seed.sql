-- =============================================================================
-- Demo data: two users, three accounts and ~90 days of realistic transactions.
-- Passwords for both users: Password123!
-- =============================================================================

INSERT INTO users (id, email, full_name, password_hash, role) VALUES
  ('11111111-1111-4111-8111-111111111111', 'alice@finsight.dev', 'Alice Rahman',
   crypt('Password123!', gen_salt('bf', 10)), 'admin'),
  ('22222222-2222-4222-8222-222222222222', 'bob@finsight.dev', 'Bob Mathews',
   crypt('Password123!', gen_salt('bf', 10)), 'customer');

INSERT INTO accounts (id, user_id, account_number, type, currency) VALUES
  ('aaaaaaaa-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111',
   'AE070331234567890123456', 'current', 'AED'),
  ('aaaaaaaa-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111',
   'AE070331234567890654321', 'savings', 'AED'),
  ('bbbbbbbb-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222',
   'AE460260001015333443301', 'current', 'AED');

-- Generate a running ledger per account so balance_after is always consistent.
DO $$
DECLARE
  acc        RECORD;
  days_ago   INT;
  i          INT;
  bal        BIGINT;
  amt        BIGINT;
  cat        TEXT;
  merchant   TEXT;
  ts         TIMESTAMPTZ;
  categories TEXT[] := ARRAY['groceries', 'dining', 'transport', 'utilities',
                             'shopping', 'entertainment', 'health'];
  merchants  JSONB := '{
    "groceries":     ["Carrefour", "Spinneys", "Lulu Hypermarket", "Waitrose"],
    "dining":        ["Talabat", "Deliveroo", "Operation Falafel", "Starbucks"],
    "transport":     ["RTA Nol Top-up", "Careem", "Uber", "ENOC"],
    "utilities":     ["DEWA", "du Telecom", "Etisalat by e&", "Empower"],
    "shopping":      ["Amazon.ae", "Noon", "Dubai Mall - Zara", "IKEA"],
    "entertainment": ["VOX Cinemas", "Netflix", "Spotify", "Dubai Parks"],
    "health":        ["Aster Pharmacy", "Life Pharmacy", "Fitness First", "Mediclinic"]
  }';
  -- typical spend range per category in AED (min, max)
  ranges     JSONB := '{
    "groceries": [80, 650], "dining": [25, 240], "transport": [15, 180],
    "utilities": [150, 900], "shopping": [60, 1500], "entertainment": [30, 400],
    "health": [40, 500]
  }';
BEGIN
  PERFORM setseed(0.42);  -- deterministic demo data

  FOR acc IN SELECT id, type FROM accounts ORDER BY account_number LOOP
    bal := 0;

    -- Opening balance 91 days ago
    amt := CASE WHEN acc.type = 'savings' THEN 8500000 ELSE 1200000 END;
    bal := bal + amt;
    INSERT INTO transactions (account_id, direction, amount_minor, balance_after_minor,
                              category, description, counterparty, created_at)
    VALUES (acc.id, 'credit', amt, bal, 'opening', 'Opening balance', NULL,
            date_trunc('day', now()) - interval '91 days' + interval '9 hours');

    FOR days_ago IN REVERSE 90..1 LOOP
      ts := date_trunc('day', now()) - make_interval(days => days_ago);

      IF acc.type = 'current' THEN
        -- Salary on the 1st-ish of each 30-day cycle
        IF days_ago % 30 = 0 THEN
          amt := 2850000;
          bal := bal + amt;
          INSERT INTO transactions (account_id, direction, amount_minor, balance_after_minor,
                                    category, description, counterparty, created_at)
          VALUES (acc.id, 'credit', amt, bal, 'salary', 'Monthly salary',
                  'Emirates Tech LLC', ts + interval '8 hours');
        END IF;

        -- Rent on the same cycle
        IF days_ago % 30 = 29 THEN
          amt := 850000;
          IF bal >= amt THEN
            bal := bal - amt;
            INSERT INTO transactions (account_id, direction, amount_minor, balance_after_minor,
                                      category, description, counterparty, created_at)
            VALUES (acc.id, 'debit', amt, bal, 'rent', 'Monthly rent',
                    'Marina Heights Properties', ts + interval '10 hours');
          END IF;
        END IF;

        -- 0-3 card payments per day
        FOR i IN 1..floor(random() * 4)::INT LOOP
          cat := categories[1 + floor(random() * array_length(categories, 1))::INT];
          merchant := (merchants -> cat) ->> floor(random() * 4)::INT;
          amt := (((ranges -> cat ->> 0)::INT
                  + random() * ((ranges -> cat ->> 1)::INT - (ranges -> cat ->> 0)::INT))
                  * 100)::BIGINT;
          IF bal >= amt THEN
            bal := bal - amt;
            INSERT INTO transactions (account_id, direction, amount_minor, balance_after_minor,
                                      category, description, counterparty, created_at)
            VALUES (acc.id, 'debit', amt, bal, cat, 'Card payment - ' || merchant, merchant,
                    ts + make_interval(hours => 9 + i * 3, mins => floor(random() * 59)::INT));
          END IF;
        END LOOP;

      ELSE
        -- Savings: monthly profit credit
        IF days_ago % 30 = 15 THEN
          amt := (bal * 0.0035)::BIGINT;  -- ~4.2% p.a. paid monthly
          bal := bal + amt;
          INSERT INTO transactions (account_id, direction, amount_minor, balance_after_minor,
                                    category, description, counterparty, created_at)
          VALUES (acc.id, 'credit', amt, bal, 'interest', 'Monthly savings profit', 'FinSight Bank',
                  ts + interval '6 hours');
        END IF;
      END IF;
    END LOOP;

    UPDATE accounts SET balance_minor = bal WHERE id = acc.id;
  END LOOP;
END $$;
