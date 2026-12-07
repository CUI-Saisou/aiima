// One-off: build migrations/0003_seed.sql from the prototype's inline data.
import fs from "node:fs";
const src = fs.readFileSync(process.argv[2], "utf8");
const grab = (start, end) => { const a = src.indexOf(start); const b = src.indexOf(end, a); return src.slice(a, b); };
const code = [
  grab("const ITEMS=[", "const HOT=["),
  grab("const HOT=[", "const MODELS=["),
  grab("const MODELS=[", "const TOPICS=["),
  grab("const TOOLS=[", "const SCENES=["),
].join("\n") + "\nreturn {ITEMS,HOT,MODELS,TOOLS};";
const { ITEMS, HOT, MODELS, TOOLS } = new Function(code)();
const q = (v) => v === undefined || v === null ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
const out = ["-- Seed data (snapshot 2026-12-08). Replace via ingestion pipeline later."];
for (const i of ITEMS) out.push(`INSERT INTO articles (id,date,time,source,handle,category,score,first_party,also_count,url,tags,title,summary,why) VALUES (${[i.id,i.d,i.t||"",i.src,i.h,i.cat,i.sc,i.fp?1:0,i.also||0,i.url,JSON.stringify(i.tags),i.title,i.sum,i.why].map(q).join(",")});`);
HOT.forEach((h, k) => out.push(`INSERT INTO hot_stories (id,rank,heat,trend,badge,sources,participants,related,title,summary,updated_at) VALUES (${[h.id,k+1,h.h,h.tr,h.badge,h.src,h.ppl,JSON.stringify(h.rel),h.title,h.sum,"2026-12-07 05:40"].map(q).join(",")});`));
for (const m of MODELS) out.push(`INSERT INTO models (rank,name,org,released,coverage,score,open_weights) VALUES (${[m.r,m.name,m.org,m.date,m.cov,m.sc,m.open?1:0].map(q).join(",")});`);
TOOLS.forEach((t, k) => out.push(`INSERT INTO tools (id,sort,name,org,hq,made_in_japan,use_case,status,platforms,lang,price,how,news_date,news_text,news_source,news_url,amount_usd,amount_label,round) VALUES (${[t.id,k,t.name,t.org,t.hq,t.jp?1:0,t.use,t.st,t.plat,t.lang,t.price,t.how,t.nd,t.nt,t.ns,t.nu,t.amt,t.al,t.rd].map(q).join(",")});`));
fs.writeFileSync("migrations/0003_seed.sql", out.join("\n") + "\n");
console.log(`articles ${ITEMS.length}, hot ${HOT.length}, models ${MODELS.length}, tools ${TOOLS.length}`);
