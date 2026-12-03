CREATE TABLE journey_config (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE admission_fences (
  owner_key TEXT PRIMARY KEY NOT NULL,
  generation INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE admission_workspaces (
  owner_key TEXT NOT NULL,
  generation INTEGER NOT NULL,
  command_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  fingerprint TEXT NOT NULL,
  records TEXT NOT NULL,
  PRIMARY KEY (owner_key,generation,command_id)
);
