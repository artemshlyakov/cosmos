-- COSMOS CRM: начальная схема (SQLite).
-- Деньги хранятся целыми копейками, проценты — в базисных пунктах (1500 = 15,00 %).
-- Время хранится в UTC (ISO 8601); часовой пояс отображения лежит в settings.

CREATE TABLE organizations (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE settings (
  org_id INTEGER NOT NULL REFERENCES organizations(id),
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (org_id, key)
);

CREATE TABLE departments (
  id INTEGER PRIMARY KEY,
  org_id INTEGER NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  UNIQUE (org_id, name)
);

-- profiles: учётные записи для входа
CREATE TABLE profiles (
  id INTEGER PRIMARY KEY,
  org_id INTEGER NOT NULL REFERENCES organizations(id),
  department_id INTEGER REFERENCES departments(id),
  login TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','admin','worker')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (role = 'owner' OR department_id IS NOT NULL)
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  profile_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE employees (
  id INTEGER PRIMARY KEY,
  org_id INTEGER NOT NULL REFERENCES organizations(id),
  department_id INTEGER NOT NULL REFERENCES departments(id),
  profile_id INTEGER UNIQUE REFERENCES profiles(id),
  full_name TEXT NOT NULL,
  phone TEXT,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_employees_dept ON employees(department_id);

CREATE TABLE bays (
  id INTEGER PRIMARY KEY,
  org_id INTEGER NOT NULL REFERENCES organizations(id),
  department_id INTEGER NOT NULL REFERENCES departments(id),
  name TEXT NOT NULL,
  maintenance INTEGER NOT NULL DEFAULT 0 CHECK (maintenance IN (0,1)),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  UNIQUE (department_id, name)
);

CREATE TABLE services (
  id INTEGER PRIMARY KEY,
  org_id INTEGER NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'Мойка',
  price_kop INTEGER NOT NULL CHECK (price_kop >= 0),
  norm_minutes INTEGER NOT NULL DEFAULT 30 CHECK (norm_minutes > 0),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  UNIQUE (org_id, name)
);

CREATE TABLE customers (
  id INTEGER PRIMARY KEY,
  org_id INTEGER NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  phone TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_customers_phone ON customers(phone);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  org_id INTEGER NOT NULL REFERENCES organizations(id),
  department_id INTEGER NOT NULL REFERENCES departments(id),
  number INTEGER NOT NULL,
  plate TEXT NOT NULL,
  brand TEXT NOT NULL,
  model TEXT NOT NULL,
  color TEXT,
  customer_id INTEGER REFERENCES customers(id),
  bay_id INTEGER REFERENCES bays(id),
  employee_id INTEGER REFERENCES employees(id),
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','in_progress','done','cancelled')),
  received_at TEXT NOT NULL,
  started_at TEXT,
  finished_at TEXT,
  total_kop INTEGER NOT NULL DEFAULT 0 CHECK (total_kop >= 0),
  comment TEXT,
  created_by INTEGER REFERENCES profiles(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (org_id, number)
);
CREATE INDEX idx_orders_dept_status ON orders(department_id, status);
CREATE INDEX idx_orders_finished ON orders(finished_at);
CREATE INDEX idx_orders_plate ON orders(plate);
CREATE INDEX idx_orders_employee ON orders(employee_id);
-- Один бокс — не более одного активного заказа
CREATE UNIQUE INDEX uq_orders_active_bay ON orders(bay_id)
  WHERE bay_id IS NOT NULL AND status IN ('waiting','in_progress');

CREATE TABLE order_items (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  service_id INTEGER REFERENCES services(id),
  name TEXT NOT NULL,            -- название и цена фиксируются на момент продажи
  price_kop INTEGER NOT NULL CHECK (price_kop >= 0),
  qty INTEGER NOT NULL DEFAULT 1 CHECK (qty > 0),
  norm_minutes INTEGER NOT NULL DEFAULT 30
);
CREATE INDEX idx_items_order ON order_items(order_id);

CREATE TABLE order_photos (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('intake','after','extra')),
  file_name TEXT NOT NULL UNIQUE,
  original_name TEXT,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  created_by INTEGER REFERENCES profiles(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_photos_order ON order_photos(order_id);

CREATE TABLE order_events (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  profile_id INTEGER REFERENCES profiles(id),
  kind TEXT NOT NULL,
  detail TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_events_order ON order_events(order_id);

CREATE TABLE shifts (
  id INTEGER PRIMARY KEY,
  org_id INTEGER NOT NULL REFERENCES organizations(id),
  department_id INTEGER NOT NULL REFERENCES departments(id),
  employee_id INTEGER NOT NULL REFERENCES employees(id),
  bay_id INTEGER REFERENCES bays(id),
  started_at TEXT NOT NULL,
  ended_at TEXT,
  orders_count INTEGER,
  earned_kop INTEGER,
  CHECK (ended_at IS NULL OR ended_at >= started_at)
);
CREATE INDEX idx_shifts_employee ON shifts(employee_id, started_at);
-- Нельзя открыть вторую смену, пока первая не закрыта
CREATE UNIQUE INDEX uq_shifts_open ON shifts(employee_id) WHERE ended_at IS NULL;

-- Версионируемые правила оплаты. Новая ставка закрывает предыдущую (valid_to),
-- уже созданные начисления не пересчитываются.
CREATE TABLE payroll_rules (
  id INTEGER PRIMARY KEY,
  org_id INTEGER NOT NULL REFERENCES organizations(id),
  employee_id INTEGER NOT NULL REFERENCES employees(id),
  service_id INTEGER REFERENCES services(id),   -- NULL = базовое правило сотрудника
  fixed_per_shift_kop INTEGER NOT NULL DEFAULT 0 CHECK (fixed_per_shift_kop >= 0),
  percent_bp INTEGER NOT NULL DEFAULT 0 CHECK (percent_bp BETWEEN 0 AND 10000),
  valid_from TEXT NOT NULL,
  valid_to TEXT,
  created_by INTEGER REFERENCES profiles(id)
);
CREATE INDEX idx_rules_employee ON payroll_rules(employee_id, service_id);

-- Начисления: записи со снимком ставки и основанием
CREATE TABLE payroll_entries (
  id INTEGER PRIMARY KEY,
  org_id INTEGER NOT NULL REFERENCES organizations(id),
  employee_id INTEGER NOT NULL REFERENCES employees(id),
  shift_id INTEGER REFERENCES shifts(id),
  order_id INTEGER REFERENCES orders(id),
  kind TEXT NOT NULL CHECK (kind IN ('percent','shift_fixed','adjustment')),
  amount_kop INTEGER NOT NULL,
  basis TEXT NOT NULL,
  rate_bp INTEGER,
  work_at TEXT NOT NULL,
  created_by INTEGER REFERENCES profiles(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (kind = 'adjustment' OR amount_kop >= 0)
);
CREATE INDEX idx_entries_employee ON payroll_entries(employee_id, work_at);
CREATE UNIQUE INDEX uq_entries_order ON payroll_entries(order_id, employee_id) WHERE kind = 'percent';
CREATE UNIQUE INDEX uq_entries_shift ON payroll_entries(shift_id) WHERE kind = 'shift_fixed';

-- Фактические выплаты — отдельно от начислений
CREATE TABLE payments (
  id INTEGER PRIMARY KEY,
  org_id INTEGER NOT NULL REFERENCES organizations(id),
  employee_id INTEGER NOT NULL REFERENCES employees(id),
  amount_kop INTEGER NOT NULL CHECK (amount_kop > 0),
  paid_at TEXT NOT NULL,
  note TEXT NOT NULL,
  created_by INTEGER REFERENCES profiles(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_payments_employee ON payments(employee_id, paid_at);

CREATE TABLE audit_logs (
  id INTEGER PRIMARY KEY,
  org_id INTEGER NOT NULL,
  department_id INTEGER,
  profile_id INTEGER,
  action TEXT NOT NULL,
  entity TEXT,
  entity_id INTEGER,
  detail TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_audit_created ON audit_logs(created_at);
