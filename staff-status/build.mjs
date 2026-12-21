import {mkdir, readFile, writeFile, copyFile} from "node:fs/promises";
import {join, resolve} from "node:path";

const source = resolve(import.meta.dirname);
const stage = resolve(process.argv[2] ?? join(source,"build"));
const publicFiles = {
  "index.html":"text/html; charset=utf-8",
  "login.html":"text/html; charset=utf-8",
  "style.css":"text/css; charset=utf-8",
  "app.mjs":"text/javascript; charset=utf-8",
  "model.mjs":"text/javascript; charset=utf-8"
};
const assets = await Promise.all(Object.entries(publicFiles).map(async ([file,type]) =>
  ["/"+file,[type,await readFile(join(source,file),"utf8")]]));
const model = await readFile(join(source,"model.mjs"),"utf8");
const worker = (await readFile(join(source,"worker.mjs"),"utf8")).replace(/^import \{employee\} from "\.\/model\.mjs";\n/,"");
const program = 'const assets = Object.assign(Object.create(null), ' + JSON.stringify(Object.fromEntries(assets)) + ');\n' + model + '\n' + worker;
await Promise.all([".openai","dist/server","drizzle"].map(dir=>mkdir(join(stage,dir),{recursive:true})));
await Promise.all([
  copyFile(join(source,".openai/hosting.json"),join(stage,".openai/hosting.json")),
  writeFile(join(stage,"dist/server/index.js"),program),
  copyFile(join(source,"drizzle/0000_employees.sql"),join(stage,"drizzle/0000_employees.sql"))
]);
