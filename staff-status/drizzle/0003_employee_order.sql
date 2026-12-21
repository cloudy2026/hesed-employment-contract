CREATE TABLE staff_order (
  id INTEGER PRIMARY KEY CHECK (id=1),
  revision INTEGER NOT NULL,
  ids TEXT NOT NULL
);
--> statement-breakpoint
INSERT INTO staff_order VALUES(1,1,'[]');
