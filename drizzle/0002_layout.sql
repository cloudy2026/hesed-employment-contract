CREATE TABLE cost_layout (id INTEGER PRIMARY KEY CHECK(id=1), rev INTEGER NOT NULL, body TEXT NOT NULL);
--> statement-breakpoint
INSERT INTO cost_layout VALUES(1,0,'{}');
