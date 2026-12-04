const fs=require("fs"),vm=require("vm"),path=require("path");
const root=process.argv[2];
const win={addEventListener(){},localStorage:{getItem(){return null},setItem(){}}};
const doc={addEventListener(){},querySelectorAll(){return []},documentElement:{setAttribute(){},lang:""},readyState:"loading",getElementById(){return null}};
win.window=win;win.document=doc;
for(const df of ["js/i18n.js","js/i18n-admin.js"]){if(fs.existsSync(path.join(root,df)))vm.runInNewContext(fs.readFileSync(path.join(root,df),"utf8"),{window:win,document:doc,localStorage:win.localStorage,navigator:{language:"zh-HK"},console,Object});}
const D=win.I18N_DICT;
// find usages + fallbacks in other files
const files=["index.html","js/app-core.js","js/app-features.js","js/admin-panel.js","js/site-config.js","js/room-video.js","js/stream.js","js/tutor-panel.js"];
const used={},fallback={};
for(const f of files){const s=fs.readFileSync(path.join(root,f),"utf8");
 for(const m of s.matchAll(/\b(?:t|tt|tr)\(\s*['"]([\w.\-]+)['"]\s*(?:,\s*(['"`])((?:\\.|(?!\2).)*)\2)?/g)){(used[m[1]]=used[m[1]]||new Set()).add(f);if(m[3]&&!fallback[m[1]])fallback[m[1]]=m[3];}
 for(const m of s.matchAll(/\[\s*'([a-z][\w]*\.[\w.]+)'\s*,\s*'((?:\\.|[^'])*[一-鿿](?:\\.|[^'])*)'/g)){(used[m[1]]=used[m[1]]||new Set()).add(f);if(!fallback[m[1]])fallback[m[1]]=m[2];}
 for(const m of s.matchAll(/data-i18n(?:-placeholder|-title|-aria-label|-alt)?=["']([\w.\-]+)["']/g)){(used[m[1]]=used[m[1]]||new Set()).add(f);}
}
const out=[];
for(const k of Object.keys(D)){out.push({key:k,zh:D[k]["zh-Hant"]||"",en:D[k].en||"",yue:D[k].yue||"",files:[...(used[k]||[])].join(" "),inDict:true});}
const IGNORE=new Set(['cal.dow']);
for(const k of Object.keys(used)) if(!D[k]&&!IGNORE.has(k)) out.push({key:k,zh:fallback[k]||"",en:"",yue:"",files:[...used[k]].join(" "),inDict:false});
// 伺服器推送通知文字（functions/index.js 的 PUSH_TEXT）
try{const fsrc=fs.readFileSync([path.join(root,"functions/index.js"),path.join(root,"../functions/index.js")].find(p=>fs.existsSync(p)),"utf8");const a=fsrc.indexOf("const PUSH_TEXT = {");if(a>=0){const b=fsrc.indexOf("\n};",a);const PT=vm.runInNewContext("("+fsrc.slice(a+"const PUSH_TEXT = ".length,b+2)+")");
for(const [k,v] of Object.entries(PT)){for(const [i,part] of [[0,"title"],[1,"body"]].map(x=>x)){out.push({key:`push.server.${k}.${part}`,zh:v["zh-Hant"][i],en:v.en[i],yue:v.yue[i],files:"functions/index.js",inDict:true});}}}}catch(e){console.error("PUSH_TEXT",e.message)}
fs.writeFileSync(process.argv[3],JSON.stringify(out));
const s={total:out.length,inDict:out.filter(o=>o.inDict).length,missing:out.filter(o=>!o.inDict).length,noEn:out.filter(o=>!o.en).length,noYue:out.filter(o=>!o.yue).length,unused:out.filter(o=>o.inDict&&!o.files).length};
console.log(JSON.stringify(s));
