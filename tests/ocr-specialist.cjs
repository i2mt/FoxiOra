const {test}=require('node:test'),assert=require('node:assert/strict'),{app,fixture}=require('./support.cjs');
test('table line repair retains a real name interval while removing a false half-cell boundary',()=>{const {run}=app();const lines=[0,...Array.from({length:16},(_,i)=>(i+1)*40),660,680,720,760,920];assert.deepEqual(Array.from(run(`removeSplitLines(${JSON.stringify(lines)})`)),lines.filter(x=>x!==660))});
test('table line repair preserves an irregular small layout without dominant date spacing',()=>{const {run}=app();const lines=[0,24,48,80,170];assert.deepEqual(Array.from(run(`removeSplitLines(${JSON.stringify(lines)})`)),lines)});
test('staff suggestions use confirmed identities, preserve homonym ambiguity and respect workplace scope',()=>{const {run}=app();run(`S.wps[0].staffNames=['علی محمدی','علی محمودی'];S.mates=[{wp:'w1',name:'رضا احمدی',rawName:'bad',nameConfirmed:true},{wp:'w1',name:'Unread OCR',rawName:'Unread OCR',img:'photo'},{wp:'w2',name:'Other ward',nameConfirmed:true}];`);assert.equal(run("knownStaffNames(S.wps[0]).includes('Unread OCR')"),false);assert.equal(run("knownStaffNames(S.wps[0]).includes('Other ward')"),false);assert.equal(run("staffNameSuggestion(S.wps[0],'علی محموی')"),null);assert.equal(run("staffNameSuggestion(S.wps[0],'رضا احمدی').label"),'رضا احمدی')});
test('diagnostic: printed glyphs remain visible to the cell classifier',()=>{const {run,context}=app();const sample=fixture('D');const before=Array.from(sample.getContext('2d').getImageData(0,0,120,80).data).filter((v,i)=>i%4===0&&v<250).length;context.cv=sample;run('sc.cv=cv');const dims=run('[sc.cv.width,sc.cv.height]');const data=run('Array.from(sc.cv.getContext("2d").getImageData(0,0,120,80).data)');const dark=[];for(let i=0;i<data.length;i+=4)if(data[i]<250)dark.push([i/4%120,Math.floor(i/4/120),data[i]]);const ink=run('ink(20,20,100,60)');const modern=run('glyph(20,20,100,60)');const legacy=run('legacyGlyph(20,20,100,60)');assert.ok(before>0&&dark.length>0,JSON.stringify({before,dims,dark:dark.slice(0,8)}));assert.equal(ink.blank,undefined,JSON.stringify({before,dims,dark:dark.slice(0,8),ink}));assert.equal(modern.blank,undefined,JSON.stringify(modern));assert.equal(legacy.blank,undefined,JSON.stringify(legacy));});
test('unsupported custom symbols retain the general recognizer',async()=>{const {run,context}=app();context.calls=0;context.Tesseract={createWorker:async()=>{context.calls++;throw Error('must not create expert')}};context.mock={setParameters:async()=>{},recognize:async()=>({data:{text:'A',confidence:99}})};context.cv=fixture('A');run("S.wps[0].codes.push({code:'A',label:'Custom shift',type:'work',start:'07:00',end:'12:00'});sc.cv=cv");const r=await run('recognizeShift(S.wps[0],mock,20,20,100,60)');assert.equal(r.text,'A');assert.equal(context.calls,0)});
test('specialist disagreement flags a previously clear reading instead of accepting a new guess',async()=>{const {run,context}=app();context.Tesseract={createWorker:async()=>({setParameters:async()=>{},recognize:async()=>({data:{text:'N',confidence:99}})})};context.mock={};context.cv=fixture('D');run("sc.cv=cv;recognizeBaseShift=async()=>({text:'D',c:99,uncertain:false})");const r=await run('recognizeShift(S.wps[0],mock,20,20,100,60)');assert.equal(r.text,'D');assert.equal(r.uncertain,true)});
test('a specialist off guess without a visible dash remains pending',async()=>{const {run,context}=app();context.Tesseract={createWorker:async()=>({setParameters:async()=>{},recognize:async()=>({data:{text:'-',confidence:99}})})};context.mock={};context.cv=fixture('M');run("sc.cv=cv;recognizeBaseShift=async()=>({text:'',c:0,uncertain:true})");const r=await run('recognizeShift(S.wps[0],mock,20,20,100,60)');assert.equal(r.text,'');assert.equal(r.uncertain,true)});
test('a matching independent specialist can resolve a pending valid symbol without learning its guess',async()=>{const {run,context}=app();context.Tesseract={createWorker:async()=>({setParameters:async()=>{},recognize:async()=>({data:{text:'D',confidence:99}})})};context.mock={};context.cv=fixture('D');run("sc.cv=cv;recognizeBaseShift=async()=>({text:'D',c:60,uncertain:true})");const r=await run('recognizeShift(S.wps[0],mock,20,20,100,60)');assert.equal(r.text,'D');assert.equal(r.uncertain,false);assert.equal(run('S.ocrMemory.glyphs.length'),0)});
test('specialist initialization failure preserves the general OCR result',async()=>{const {run,context}=app();context.Tesseract={createWorker:async()=>{throw Error('unavailable')}};context.mock={};context.cv=fixture('D');run("sc.cv=cv;recognizeBaseShift=async()=>({text:'D',c:96,uncertain:false})");const r=await run('recognizeShift(S.wps[0],mock,20,20,100,60)');assert.equal(r.text,'D');assert.equal(r.uncertain,false)});

test('an exact human-confirmed symbol is reused automatically and approximate matches remain pending',async()=>{const {run,context}=app();context.cv=fixture('D');context.mock={setParameters:async()=>{},recognize:async()=>({data:{text:'E',confidence:99}})};run("sc.cv=cv;var f=visualFeature(glyph(20,20,100,60).canvas);rememberExample('glyphs','w1',f,'X','D')");let r=await run('recognizeShift(S.wps[0],mock,20,20,100,60)');assert.equal(r.text,'D');assert.equal(r.uncertain,false);assert.equal(r.rememberedExact,true);run("S.ocrMemory.glyphs[0].feature.bits=S.ocrMemory.glyphs[0].feature.bits.replace(/[1-9a-f]/,x=>x==='a'?'b':'a')");r=await run('recognizeShift(S.wps[0],mock,20,20,100,60)');assert.equal(r.text,'D');assert.equal(r.uncertain,true)});

test('canceling while the specialist worker initializes rejects the scan and terminates the late worker',async()=>{
 const {run,context}=app();let resolveWorker,terminated=0;
 context.cv=fixture('D');
 context.Tesseract={createWorker:()=>new Promise(resolve=>{resolveWorker=resolve})};
 run("sc.cv=cv;recognizeBaseShift=async()=>({text:'D',c:96,uncertain:false,blank:false,rememberedExact:false})");
 const pending=run('recognizeOCRShift(S.wps[0],{},20,20,100,60)');
 await new Promise(resolve=>setImmediate(resolve));
 run('cancelPhotoScan()');
 resolveWorker({setParameters:async()=>{},recognize:async()=>({data:{text:'D',confidence:99}}),terminate:async()=>{terminated++}});
 await assert.rejects(pending,/Scan cancelled/);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(terminated,1);
});

test('canceling during specialist parameter setup prevents a recognition result from being published',async()=>{
 const {run,context}=app();let release,recognitions=0,terminated=0;
 context.cv=fixture('D');
 context.Tesseract={createWorker:async()=>({setParameters:()=>new Promise(resolve=>{release=resolve}),recognize:async()=>{recognitions++;return{data:{text:'D',confidence:99}}},terminate:async()=>{terminated++}})};
 run("sc.cv=cv;recognizeBaseShift=async()=>({text:'D',c:96,uncertain:false,blank:false,rememberedExact:false})");
 const pending=run('recognizeOCRShift(S.wps[0],{},20,20,100,60)');
 await new Promise(resolve=>setImmediate(resolve));
 run('cancelPhotoScan()');
 await assert.rejects(pending,/Scan cancelled/);
 release();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(recognitions,0);
});

test('general OCR returns per-pass evidence for offline accuracy benchmarking',async()=>{
 const {run,context}=app();context.cv=fixture('D');
 context.mock={setParameters:async()=>{},recognize:async()=>({data:{text:'D',confidence:97}})};
 run('sc.cv=cv');
 const result=await run('recognizeBaseShift(S.wps[0],mock,20,20,100,60)');
 assert.equal(result.text,'D');
 assert.equal(result.evidence.length,1);
 assert.deepEqual(JSON.parse(JSON.stringify(result.evidence[0])),{variant:'primary',psm:'7',text:'D',confidence:97,valid:true});
});
