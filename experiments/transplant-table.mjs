/** Tabulates what transplant.ts printed. Usage: transplant-table.mjs <results.jsonl> */
import fs from 'node:fs'
const r=fs.readFileSync(process.argv[2],'utf8').trim().split('\n').map(JSON.parse),W=['warm','cold','shoals','reef']
const first=Math.min(...r.map(x=>Number(x.to.split('-')[1])))
const med=v=>{v=[...v].sort((a,b)=>a-b);return (v[(v.length-1)>>1]+v[v.length>>1])/2}
console.log('median share of newcomers after 600 s / runs they died out (start share)')
for(const to of W){let line='in '+to.padEnd(7);for(const from of W){const q=r.filter(x=>x.from.startsWith(from)&&x.to.startsWith(to)&&x.n);line+=` | from ${from} ${(100*med(q.map(x=>x.share))).toFixed(0)}% ${q.filter(x=>!x.share).length}/${q.length}`};const q=r.filter(x=>x.to.startsWith(to)&&x.n);line+=`  (${(100*med(q.map(x=>x.start))).toFixed(0)}%)`;console.log(line)}
let win=0,tie=0,n=0;for(const to of W)for(let i=0;i<8;i++){const host=`${to}-${first+i}`,home=r.find(x=>x.to===host&&x.from.startsWith(to)&&x.n);if(!home)continue;for(const from of W)if(from!==to){const o=r.find(x=>x.to===host&&x.from.startsWith(from));if(!o||!o.n)continue;n++;if(home.share>o.share)win++;else if(home.share===o.share)tie++}}
console.log(`same-water newcomers did better than outsiders in ${win} of ${n} comparisons, level in ${tie}`)
