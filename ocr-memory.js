/* Confirmed examples only. Stored in the existing local backup, never uploaded.
   This is conservative example matching, not retraining Tesseract. */
function memoryStore() {
  if (!S.ocrMemory || S.ocrMemory.version !== 1) S.ocrMemory = {version: 1, glyphs: [], names: []};
  return S.ocrMemory;
}

// Otsu's threshold works even when a faint dash occupies less than 5% of a cell.
function inkThreshold(gray) {
  const hist = new Uint32Array(256);
  let sum = 0, low = 255, high = 0;
  for (const v of gray) { hist[v]++; sum += v; low = Math.min(low, v); high = Math.max(high, v); }
  if (high - low < 12) return null;
  let count = 0, partial = 0, best = -1, threshold = low;
  for (let t = 0; t < 255; t++) {
    count += hist[t]; partial += t * hist[t];
    if (!count || count === gray.length) continue;
    const score = count * (gray.length - count) * (partial / count - (sum - partial) / (gray.length - count)) ** 2;
    if (score > best) { best = score; threshold = t; }
  }
  return threshold + 1;
}

function visualFeature(canvas, kind = 'glyphs') {
  if (!canvas || !canvas.width || !canvas.height || typeof canvas.getContext !== 'function') return null;
  const w = canvas.width, h = canvas.height;
  if (!w || !h) return null;
  const pixels = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const gray = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++) gray[i] = Math.round((pixels[i*4] + pixels[i*4+1] + pixels[i*4+2]) / 3);
  const threshold = inkThreshold(gray);
  if (threshold === null) return null;
  let left = w, right = -1, top = h, bottom = -1, count = 0;
  for (let y = 2; y < h-2; y++) for (let x = 2; x < w-2; x++) {
    if (gray[y*w+x] >= threshold) continue;
    left = Math.min(left,x); right = Math.max(right,x); top = Math.min(top,y); bottom = Math.max(bottom,y); count++;
  }
  if (count < 4 || right < left) return null;
  const bw = right-left+1, bh = bottom-top+1, cols = kind === 'names' ? 96 : 24, rows = 24;
  const cv = document.createElement('canvas'); cv.width = cols; cv.height = rows;
  const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0,0,cols,rows);
  const scale = Math.min((cols-2)/bw,(rows-2)/bh), dw=bw*scale, dh=bh*scale;
  const mask = document.createElement('canvas'); mask.width=bw; mask.height=bh;
  const mx=mask.getContext('2d'), image=mx.createImageData(bw,bh);
  for(let y=0;y<bh;y++)for(let x=0;x<bw;x++){
    const p=(y*bw+x)*4,v=gray[(top+y)*w+left+x]<threshold?0:255;
    image.data[p]=image.data[p+1]=image.data[p+2]=v;image.data[p+3]=255;
  }
  mx.putImageData(image,0,0);ctx.drawImage(mask,(cols-dw)/2,(rows-dh)/2,dw,dh);
  const data=ctx.getImageData(0,0,cols,rows).data;
  let bits='';for(let i=0;i<data.length;i+=4)bits+=Math.round((255-data[i])/17).toString(16);
  return {bits, aspect: bw/bh};
}

function featureDistance(a,b) {
  if(!a || !b || a.bits.length!==b.bits.length || !a.aspect || !b.aspect) return 1;
  let difference=0,ink=0;
  for(let i=0;i<a.bits.length;i++){
    const x=parseInt(a.bits[i],16),y=parseInt(b.bits[i],16);
    difference+=Math.abs(x-y);ink+=Math.max(x,y);
  }
  return difference/Math.max(1,ink)+Math.min(.5,Math.abs(Math.log(a.aspect/b.aspect))*.15);
}

function recallExample(kind, workplace, feature, raw='') {
  if(S.learnOCR===false) return null;
  const examples=memoryStore()[kind].filter(x=>x.wp===workplace);
  if(kind==='names' && nn(raw).length>=3){
    const aliases=examples.filter(x=>nn(x.raw)===nn(raw));
    const labels=[...new Set(aliases.map(x=>x.label))];
    if(labels.length===1) return {label:labels[0],source:'alias'};
  }
  if(!feature) return null;
  const ranked=examples.map(x=>({label:x.label,d:featureDistance(feature,x.feature)})).sort((a,b)=>a.d-b.d);
  const best=ranked[0],other=ranked.find(x=>x.label!==best?.label);
  if(!best || best.d>(kind==='names'?.16:.2) || (other && other.d-best.d<.09)) return null;
  return {label:best.label,source:'visual',distance:best.d};
}

function rememberExample(kind, workplace, feature, raw, label, image='') {
  if(S.learnOCR===false || !label || (!feature && (kind!=='names'||nn(raw).length<3))) return;
  const memory=memoryStore(),list=memory[kind],preview=typeof image==='string'&&image.length<=120000&&/^data:image\/(?:png|jpeg|webp);base64,/.test(image)?{image}:{};
  // A corrected identical example supersedes its old label. Distinct conflicting
  // examples remain distinct and therefore abstain during ambiguous matching.
  const same=list.find(x=>x.wp===workplace && ((feature && featureDistance(feature,x.feature)<.025) || (!feature&&!x.feature&&x.raw===raw)));
  if(same) Object.assign(same,{label,raw,feature,...preview,at:Date.now()});
  else list.push({id:'ocr-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),wp:workplace,feature,raw,label,...preview,at:Date.now()});
  memory[kind]=list.sort((a,b)=>b.at-a.at).slice(0,kind==='names'?200:300);
}

function memoryDialog() {
  const m=memoryStore();
  dlg(`<h3>${T2('Saved scan corrections','اصلاحات ذخیره‌شدهٔ اسکن')}</h3><p class="mu">${T2('Confirmed examples stay on this device and are included in your backup. Similar scans are suggested for review.','اصلاحات شما به خواندن اسکن بعدی کمک می‌کند. برای حذف هر مورد، × را بزنید.')}</p>`+
    ['names','glyphs'].map(kind=>`<h1>${kind==='names'?T2('Names','نام‌ها'):T2('Shift symbols','علامت‌های شیفت')}</h1>`+
      (m[kind].map((x,i)=>`<div class="pk"><span>${bidi(x.label)} <small class="mu">${esc(wp(x.wp).name)}</small></span><button class="x" aria-label="${T2('Forget example','حذف نمونه')}" onclick="forgetExample(${jsArg(kind)},${i})">×</button></div>`).join('')||`<p class="mu">${T2('No examples yet.','هنوز نمونه‌ای ذخیره نشده.')}</p>`)).join('')+
    `<button class="p s" onclick="exportGlyphCorrections()">${T2('Export confirmed symbols','خروجی علامت‌های تأییدشده')}</button><button class="p s" onclick="closeDialog()">${T2('Close','بستن')}</button>`);
}
async function forgetExample(kind,index){const change=beginChange('Scan correction removal','حذف اصلاح اسکن',['ocrMemory']);memoryStore()[kind].splice(index,1);if(!await commitChange(change))return;closeDialog();render();memoryDialog()}

function offCode(w){const cs=w?.codes||[],off=cs.find(c=>c.code==='-'&&c.type==='off')||cs.find(c=>c.type==='off');return off?cs.some(c=>c.code==='-'&&c.type!=='off')||!['OFF','*','-'].includes(off.code)?off.code:'-':''}
function normalizeOCR(w,text){
  text=cleanCode(nrm(text).replace(/\s/g,''));
  if(text==='ND'){const parts=parse(w,text);if(parts?.length===2&&parts[0].code==='N'&&parts[1].code==='D'&&!w.codes.some(c=>c.code==='DN'))text='DN'}
  if(text==='*'&&!w.codes.some(c=>c.code==='*'&&c.type!=='off'))return offCode(w)||'*';
  if(text&&!parse(w,text)&&parse(w,text.toUpperCase()))return text.toUpperCase();
  return text;
}
// Preserve the letter area at low resolution; a fixed 6 px margin erased it.
function cellBounds(x0,y0,x1,y1){const mx=Math.min(3,Math.max(1,Math.round((x1-x0)*.08))),my=Math.min(3,Math.max(1,Math.round((y1-y0)*.08)));return [x0+mx,y0+my,x1-mx,y1-my]}
const smoothedPages=new WeakMap();
function smoothPage(cv){if(!smoothedPages.has(cv)){const out=document.createElement('canvas');out.width=cv.width;out.height=cv.height;const ctx=out.getContext('2d');ctx.filter='blur(0.65px)';ctx.drawImage(cv,0,0);smoothedPages.set(cv,out)}return smoothedPages.get(cv)}
// Dense roster cells can be only ~23 px wide and ~24 px high. A 19% inset
// removed 4–5 px from every edge and clipped real D/E/N strokes in the reference
// photograph. Keep a small border exclusion while preserving the printed glyph.

async function recognizePersianLeave(w,canvas){
  if(!canvas||!w.codes.some(c=>c.code==='M')||typeof Tesseract==='undefined')return null;
  if(!sc.fasWk){const B=BASE();sc.fasWk=await Tesseract.createWorker('fas',1,{workerPath:B+'worker.min.js',corePath:B,langPath:B+'lang',gzip:true});}
  await sc.fasWk.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:''});
  const result=await sc.fasWk.recognize(canvas),raw=result.data.text.trim();
  if(!/^م$/.test(raw)||result.data.confidence<45)return null;
  await sc.fasWk.setParameters({tessedit_char_whitelist:'م'});
  const check=await sc.fasWk.recognize(canvas);
  return check.data.text.trim()==='م'?{text:'M',c:Math.min(65,result.data.confidence,check.data.confidence),raw}:null;
}
// Shared by the personal-row and colleague scans. Never globally map O/0 to D.
async function recognizeBaseShift(w,wk,x0,y0,x1,y1){
  const source=cropC(x0,y0,x1,y1,false,80),modern=glyph(x0,y0,x1,y1),legacy=legacyGlyph(x0,y0,x1,y1),rawInk=ink(x0,y0,x1,y1);
  const feature=visualFeature((!modern.blank&&modern.canvas)||legacy.canvas||source),preview=cropC(x0,y0,x1,y1,false,44).toDataURL('image/jpeg',.8);
  let text='',confidence=0,raw='',uncertain=false,persianEvidence=false,candidates=[];
  if(modern.dash){text=parse(w,'-')?canonicalShift(w,'-'):'';confidence=text?90:0}
  else if(rawInk.blank&&modern.blank&&legacy.blank){text=w.blankMeansOff?offCode(w):'';uncertain=!text;confidence=text?90:0}
  else{
    const read=async(canvas,psm,nc,variant)=>{
      await wk.setParameters({tessedit_pageseg_mode:psm});
      const result=await wk.recognize(canvas);let value=normalizeOCR(w,result.data.text);
      if(nc===1&&!w.codes.some(code=>code.code===value))value=value.replace(/(.)\1+/g,'$1');
      const parsed=value?parse(w,value):null,unsafeOff=parsed?.every(c=>c.type==='off')&&(value==='-'||value==='*')&&!modern.dash;
      const mixedOff=parsed&&parsed.length>1&&parsed.some(c=>c.type==='off')&&parsed.some(c=>c.type!=='off');
      const implausibleCombo=mixedOff||(parsed&&parsed.length>1&&modern.shape&&modern.shape.bw/modern.shape.bh<1.05);
      const candidate={variant,psm,text:value,c:result.data.confidence||0,raw:result.data.text,valid:!!parsed&&!unsafeOff&&!implausibleCombo};
      candidates.push(candidate);return candidate;
    };
    const primaryCanvas=legacy.canvas||(!modern.blank&&modern.canvas)||source,first=await read(primaryCanvas,'7',legacy.canvas?legacy.nc:modern.nc,'primary');
    if(!first.valid||first.c<85){
      if(legacy.canvas)await read(legacy.canvas,'3',legacy.nc,'legacy-block');
      if(!candidates.some(x=>x.valid&&x.c>=85)&&legacy.canvas)await read(legacy.canvas,'8',legacy.nc,'legacy-single');
      if(!candidates.some(x=>x.valid&&x.c>=85)&&modern.canvas)await read(modern.canvas,'7',modern.nc,'modern-single');
      if(!candidates.some(x=>x.valid&&x.c>=85))await read(source,'8',modern.nc,'source-single');
      if(!candidates.some(x=>x.valid&&x.c>=85)){const soft=legacyGlyph(x0,y0,x1,y1,80,smoothPage(sc.cv));if(soft.canvas)await read(soft.canvas,'7',soft.nc,'legacy-smoothed')}
    }
    // Prefer valid, well-supported readings. A disagreement always needs review.
    const valid=candidates.filter(x=>x.valid).sort((a,b)=>b.c-a.c),best=valid[0]||first;
    text=best.valid?best.text:'';confidence=best.valid?best.c:0;raw=first.raw;
    uncertain=!best.valid||candidates.some(x=>x.valid&&x.text!==best.text);
    if(uncertain)confidence=Math.min(72,confidence);
    await wk.setParameters({tessedit_pageseg_mode:'7'});
  }
  if((!text||(uncertain||confidence<80)&&confidence<60)&&modern.canvas&&!sc.fallbackError&&!(rawInk.blank&&modern.blank&&legacy.blank)){try{const persian=await recognizePersianLeave(w,modern.canvas);if(persian){text=persian.text;confidence=persian.c;raw=persian.raw;uncertain=true;persianEvidence=true;}}catch(e){sc.fallbackError=e.message;uncertain=true;confidence=0}}
  if(y1-y0<10||(!modern.dash&&modern.shape&&modern.shape.bh<8)){uncertain=true;confidence=Math.min(65,confidence)}
  const remembered=recallExample('glyphs',w.id,feature);
  const suggestion=remembered&&parse(w,remembered.label)?remembered.label:'';
  if(suggestion&&suggestion!==text){text=suggestion;confidence=70;uncertain=true}
  if(suggestion&&remembered.distance===0){text=suggestion;confidence=100;uncertain=false}
  return {text,c:confidence,raw,persianEvidence,feature,img:preview,suggestion,rememberedExact:!!(suggestion&&remembered.distance===0),uncertain,blank:!!(rawInk.blank&&modern.blank&&legacy.blank),confirmed:false,evidence:candidates.map(({variant,psm,text,c,valid})=>({variant,psm,text,confidence:c,valid}))};
}

function knownStaffNames(w){const corrected=(S.mates||[]).filter(m=>m.wp===w.id&&(m.nameConfirmed||!m.rawName&&!m.img)).map(m=>m.name),remembered=memoryStore().names.filter(x=>x.wp===w.id).map(x=>x.label);return [...new Set([...(w.staffNames||[]),...corrected,...remembered].map(x=>x.trim()).filter(Boolean))]}
function staffNameSuggestion(w,raw){if(S.learnOCR===false)return null;const key=nn(raw);if(key.length<6)return null;const ranks=knownStaffNames(w).map(name=>({name,key:nn(name)})).filter(x=>x.key.length>=6).map(x=>({...x,d:lev(key,x.key)/Math.max(key.length,x.key.length)})).sort((a,b)=>a.d-b.d),best=ranks[0],other=ranks.find(x=>x.key!==best?.key);if(!best||best.d>.22||(other&&other.d-best.d<.12))return null;return {label:best.name,distance:best.d}}

// The ward-symbol model reads the original grayscale crop. The general model
// retains dates/custom codes; its mask-based readings provide an independent
// check. Expert guesses are never remembered as confirmed training labels.
function specialistSupports(w){return (w.codes||[]).filter(c=>c.type!=='off').every(c=>/^[DENnMS]+$/.test(c.code)&&(c.aliases||[]).every(a=>/^[DENnMS]+$/.test(a)))}
async function recognizeOCRShift(w,wk,x0,y0,x1,y1){
 const run=scanGeneration,base=await recognizeBaseShift(w,wk,x0,y0,x1,y1);scanCheck(run);
 if(base.rememberedExact||base.blank||!specialistSupports(w)||typeof Tesseract==='undefined'||sc.expertError)return base;
 try{
  const expertEvidence=[];
  if(!sc.expertWk){
   const B=BASE(),pending=Tesseract.createWorker('ora',1,{workerPath:B+'worker.min.js',corePath:B,langPath:B+'lang',gzip:true});
   pending.then(worker=>{if(run!==scanGeneration)worker.terminate().catch(()=>{})},()=>{});
   const expert=await scanAwait(pending,run);scanCheck(run);
   if(run!==scanGeneration){await expert.terminate().catch(()=>{});scanCheck(run)}
   sc.expertWk=expert;
  }
  const expert=sc.expertWk,cv=document.createElement('canvas');cv.width=84;cv.height=84;cv.getContext('2d').drawImage(sc.cv,x0,y0,Math.max(1,x1-x0),Math.max(1,y1-y0),0,0,84,84);
  await scanAwait(expert.setParameters({tessedit_pageseg_mode:'13',tessedit_char_whitelist:codeTokens(w)}),run);
  const read=await scanAwait(expert.recognize(cv),run);scanCheck(run);const value=normalizeOCR(w,read.data.text),cs=value&&parse(w,value),confidence=read.data.confidence||0;
  expertEvidence.push({variant:'expert-raw',psm:'13',text:value,confidence,valid:!!cs});
  if(!cs||confidence<85)return {...base,expertEvidence};
  if(base.text===value&&!base.uncertain&&base.c>=80)return {...base,expert:value,expertEvidence};
  if(confidence<90)return {...base,expertEvidence};
  const modern=glyph(x0,y0,x1,y1),legacy=legacyGlyph(x0,y0,x1,y1),off=cs.every(c=>c.type==='off');
  if(off&&!modern.dash&&!legacy.dash)return {...base,expert:value,expertEvidence};
  if(cs.some(c=>c.type==='off')&&cs.some(c=>c.type!=='off'))return {...base,expertEvidence};
  if(cs.length>1&&modern.shape&&modern.shape.bw/modern.shape.bh<1.05)return {...base,expertEvidence};
  // The raw square can fail line segmentation even when its symbol reading is
  // correct. Check the independently cleaned ink before discarding that result.
  let agreement=base.persianEvidence&&value==='M';
  const cleaned=modern.canvas||legacy.canvas,canvases=[cv,...(cleaned?[cleaned]:[])];
  for(const candidate of canvases){
   if(agreement)break;
   await scanAwait(expert.setParameters({tessedit_pageseg_mode:'7'}),run);const check=await scanAwait(expert.recognize(candidate),run);scanCheck(run);
   const checkText=normalizeOCR(w,check.data.text),checkConfidence=check.data.confidence||0;
   expertEvidence.push({variant:candidate===cv?'expert-raw-check':'expert-clean-check',psm:'7',text:checkText,confidence:checkConfidence,valid:!!parse(w,checkText)});
   agreement=checkText===value&&checkConfidence>=85;
  }
  if(!agreement){
   // A proposed label is still reviewable, never silently confirmed or learned.
   if(!base.text||base.c<20)return {...base,text:value,c:Math.min(70,confidence),uncertain:true,expert:value,expertEvidence};
   return {...base,expert:value,expertEvidence};
  }
  if(base.text&&parse(w,base.text)&&base.text!==value&&base.c>=30)return {...base,c:Math.min(72,base.c),uncertain:true,expert:value,expertEvidence};
  if(base.suggestion&&base.suggestion!==value)return {...base,expert:value,expertEvidence};
  return {...base,text:value,c:Math.min(90,confidence),uncertain:false,expert:value,expertEvidence};
 }catch(e){if(run!==scanGeneration||e.message==='Scan cancelled')throw e;sc.expertError=e.message;return base}
}
