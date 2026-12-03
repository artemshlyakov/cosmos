-- Расходы бизнеса (химия, аренда, налоги и т.д.): нужны, чтобы считать прибыль, а не только выручку
CREATE TABLE expenses (
  id INTEGER PRIMARY KEY,
  org_id INTEGER NOT NULL REFERENCES organizations(id),
  department_id INTEGER REFERENCES departments(id),   -- NULL = общий расход на всю организацию
  category TEXT NOT NULL,
  amount_kop INTEGER NOT NULL CHECK (amount_kop > 0),
  spent_at TEXT NOT NULL,
  note TEXT,
  created_by INTEGER REFERENCES profiles(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_expenses_date ON expenses(org_id, spent_at);
