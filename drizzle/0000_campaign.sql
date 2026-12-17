CREATE TABLE revisions (
  rev INTEGER PRIMARY KEY,
  moment TEXT NOT NULL,
  kind TEXT NOT NULL,
  summary TEXT NOT NULL,
  world TEXT NOT NULL,
  request_id TEXT NOT NULL UNIQUE
);
--> statement-breakpoint
CREATE INDEX revisions_kind ON revisions(kind,rev);
--> statement-breakpoint
CREATE TABLE admins (username TEXT PRIMARY KEY COLLATE NOCASE, salt TEXT NOT NULL, verifier TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE sessions (token TEXT PRIMARY KEY, username TEXT NOT NULL REFERENCES admins(username), expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX sessions_expiry ON sessions(expires);
--> statement-breakpoint
CREATE TABLE attempts (bucket TEXT PRIMARY KEY, failures INTEGER NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE geography (id TEXT PRIMARY KEY, shape TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE archive_days (day TEXT PRIMARY KEY, rev INTEGER NOT NULL REFERENCES revisions(rev));
--> statement-breakpoint
CREATE TRIGGER automatic_backup AFTER INSERT ON revisions
BEGIN
 INSERT OR IGNORE INTO archive_days(day,rev) VALUES(substr(NEW.moment,1,10),COALESCE((SELECT MAX(rev) FROM revisions WHERE rev < NEW.rev),NEW.rev));
END;
--> statement-breakpoint
CREATE TABLE delegates (
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL UNIQUE COLLATE NOCASE,
 faction TEXT NOT NULL DEFAULT '',
 clan TEXT NOT NULL DEFAULT '',
 realm_id TEXT NOT NULL DEFAULT '',
 salt TEXT NOT NULL,
 verifier TEXT NOT NULL,
 money INTEGER NOT NULL DEFAULT 0,
 soldiers INTEGER NOT NULL DEFAULT 0,
 troops TEXT NOT NULL DEFAULT '[]',
 army_version INTEGER NOT NULL DEFAULT 0,
 army_request_id TEXT NOT NULL DEFAULT '',
 training_monthly_soldiers INTEGER NOT NULL DEFAULT 0,
 training_monthly_cost INTEGER NOT NULL DEFAULT 0,
 training_troop_type TEXT NOT NULL DEFAULT '',
 training_last_processed_month INTEGER NOT NULL DEFAULT 0,
 revenue INTEGER NOT NULL DEFAULT 0,
 expense INTEGER NOT NULL DEFAULT 0,
 cities TEXT NOT NULL DEFAULT '',
 castles TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE delegate_sessions (
 token TEXT PRIMARY KEY,
 delegate_id TEXT NOT NULL REFERENCES delegates(id) ON DELETE CASCADE,
 expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE village_training (
 village_id TEXT PRIMARY KEY,
 tier INTEGER NOT NULL DEFAULT 0,
 last_recruited_month INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE recruitment_events (
 id TEXT PRIMARY KEY,
 delegate_id TEXT NOT NULL REFERENCES delegates(id),
 village_id TEXT NOT NULL,
 village_name TEXT NOT NULL,
 relation TEXT NOT NULL,
 tier INTEGER NOT NULL,
 requested INTEGER NOT NULL,
 recruited INTEGER NOT NULL,
 unit_cost INTEGER NOT NULL,
 total_cost INTEGER NOT NULL,
 campaign_month INTEGER NOT NULL,
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX recruitment_events_delegate ON recruitment_events(delegate_id,created_at);
--> statement-breakpoint
CREATE TABLE finance_transactions (
 id TEXT PRIMARY KEY,
 kind TEXT NOT NULL,
 from_delegate_id TEXT,
 to_delegate_id TEXT,
 amount INTEGER NOT NULL,
 fee INTEGER NOT NULL DEFAULT 0,
 details TEXT NOT NULL DEFAULT '{}',
 campaign_month INTEGER,
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX finance_payroll_month ON finance_transactions(campaign_month) WHERE kind='payroll';
--> statement-breakpoint
CREATE TABLE finance_ledger (
 id TEXT PRIMARY KEY,
 transaction_id TEXT NOT NULL REFERENCES finance_transactions(id),
 delegate_id TEXT NOT NULL REFERENCES delegates(id),
 kind TEXT NOT NULL,
 counterparty_id TEXT,
 amount INTEGER NOT NULL,
 fee INTEGER NOT NULL DEFAULT 0,
 balance_after INTEGER NOT NULL,
 details TEXT NOT NULL DEFAULT '{}',
 created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX finance_ledger_delegate ON finance_ledger(delegate_id,created_at DESC);
