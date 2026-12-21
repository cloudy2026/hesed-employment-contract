ALTER TABLE employees ADD COLUMN contract_type TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE employees ADD COLUMN insured_on TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE staff_store_directory (
  id INTEGER PRIMARY KEY CHECK (id=1),
  revision INTEGER NOT NULL,
  payload TEXT NOT NULL
);
--> statement-breakpoint
INSERT INTO staff_store_directory (id,revision,payload)
WITH defaults(name,brand,position) AS (
  VALUES ('카츠헤세드 옥정점','hesed',1),('카츠헤세드 민락점','hesed',2),
  ('카츠헤세드 송리단길점','hesed',3),('카츠헤세드 어린이대공원점','hesed',4),
  ('카츠헤세드 혜화대학로점','hesed',5),('카츠헤세드 동대문점','hesed',6),('카리스 성수점','karis',7)
), stores AS (
  SELECT name,brand,position FROM defaults
  UNION ALL
  SELECT DISTINCT store,CASE WHEN store LIKE '카리스%' THEN 'karis' ELSE 'hesed' END,8
    FROM employees WHERE store NOT IN (SELECT name FROM defaults)
)
SELECT 1,1,json_group_array(json_object('name',name,'brand',brand,'archived',json('false')))
FROM (SELECT name,brand FROM stores ORDER BY position,name);
