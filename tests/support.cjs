const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const {parseHTML}=require('linkedom');
const {createCanvas}=require('@napi-rs/canvas');
const root=path.resolve(__dirname,'..');
function app(options={}){
 const {document}=parseHTML(fs.readFileSync(path.join(root,'index.html'),'utf8'));
 const create=document.createElement.bind(document);
 document.createElement=(tag)=>tag==='canvas'?createCanvas(1,1):create(tag);
 const dlg=document.querySelector('#dlg');dlg.open=false;dlg.showModal=()=>dlg.open=true;dlg.close=()=>dlg.open=false;
 const ClockDate=options.now===undefined?Date:class extends Date{constructor(...args){super(...(args.length?args:[options.now]))}static now(){return options.now}};
 const context=vm.createContext({document,NodeFilter:{SHOW_TEXT:4},Intl,Date:ClockDate,console,setTimeout,clearTimeout,URL,Uint8Array,Uint32Array,Int32Array,Float64Array,Math,Map,Set,indexedDB:options.indexedDB,navigator:{},location:{href:'http://localhost/'},window:{},alert:()=>{},confirm:()=>true,prompt:()=>null});
 for(const file of ['calendar-data.js','ocr-memory.js','app.js']){
  let source=fs.readFileSync(file==='app.js'&&options.source?options.source:path.join(root,file),'utf8');
  if(file==='app.js')source=source.slice(0,source.indexOf('(async()=>{try{loadingProgress(12,'));
  vm.runInContext(source,context,{filename:file});
 }
 const run=code=>vm.runInContext(code,context);
 run(`S.wps=[{id:'w1',name:'مرکز درمانی A',color:'#3b82f6',codes:decCodes(DEF.map(d=>d.join('|')).join('\\n'))}];sel='2026-10-04';cm=new Date(sel+'T00:00');`);
 if(!options.indexedDB)run('save=async()=>{}');
 const runAsync=code=>vm.runInContext('(async()=>{'+code+'})()',context);return {run,runAsync,document,context};
}
function fixture(text,{faint=false,dash=false,blank=false,grid=false}={}){
 const cv=createCanvas(120,80),ctx=cv.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,120,80);
 if(grid){ctx.strokeStyle='#111';ctx.lineWidth=2;ctx.strokeRect(10,10,100,60)}
 ctx.fillStyle=faint?'#c8c8c8':'#111';
 if(dash)ctx.fillRect(48,40,22,2);
 else if(!blank){
  // Use deterministic bitmap glyphs: CI runners may not have system fonts,
  // so Canvas fillText can silently produce an empty fixture.
  const font={
   A:['01110','10001','10001','11111','10001','10001','10001'],
   D:['11110','10001','10001','10001','10001','10001','11110'],
   E:['11111','10000','10000','11110','10000','10000','11111'],
   F:['11111','10000','10000','11110','10000','10000','10000'],
   M:['10001','11011','10101','10101','10001','10001','10001'],
   N:['10001','11001','10101','10011','10001','10001','10001'],
   O:['01110','10001','10001','10001','10001','10001','01110'],
   '*':['00100','10101','01110','11111','01110','10101','00100'],
   '-':['00000','00000','00000','11111','00000','00000','00000']
  };
  const scale=4;let ox=47;
  for(const ch of String(text).toUpperCase()){
   const rows=font[ch];if(rows){for(let y=0;y<7;y++)for(let x=0;x<5;x++)if(rows[y][x]==='1')ctx.fillRect(ox+x*scale,24+y*scale,scale,scale)}
   ox+=6*scale;
  }
 }
 return cv;
}
module.exports={app,fixture};
