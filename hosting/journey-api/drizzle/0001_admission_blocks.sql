ALTER TABLE admission_workspaces ADD COLUMN block_count INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE admission_blocks (
  owner_key TEXT NOT NULL,
  generation INTEGER NOT NULL,
  command_id TEXT NOT NULL,
  ordinal INTEGER NOT NULL,
  body TEXT NOT NULL,
  PRIMARY KEY (owner_key,generation,command_id,ordinal),
  FOREIGN KEY (owner_key,generation,command_id) REFERENCES admission_workspaces(owner_key,generation,command_id) ON DELETE CASCADE
);
