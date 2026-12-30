const {test}=require('node:test'),assert=require('node:assert/strict'),{evaluate}=require('../tools/ocr-benchmark.cjs'),{app}=require('./support.cjs');
test('benchmark reports exact, selective and abstention-aware metrics',()=>{
 const r=evaluate([
  {expected:'D',predicted:'D',confidence:95,uncertain:false,evidence:[{variant:'primary',text:'D',valid:true}]},
  {expected:'N',predicted:'D',confidence:91,uncertain:true,evidence:[{variant:'primary',text:'D',valid:true}]},
  {expected:'E',predicted:'',confidence:0,uncertain:true,evidence:[{variant:'primary',text:'',valid:false}]}
 ]);
 assert.equal(r.cells,3);assert.equal(r.exactAccuracy,33.33);assert.equal(r.coverage,33.33);
 assert.equal(r.selectiveAccuracy,100);assert.equal(r.attemptedAccuracy,50);
 assert.equal(r.falseCertaintyRate,0);assert.equal(r.expectedCalibrationError,43);assert.equal(r.brierScore,0.4153);assert.equal(r.confusionMatrix.N.D,1);
 assert.equal(r.confusionMatrix.E['<abstain>'],1);assert.equal(r.perVariant.primary.coverage,66.67);
 assert.equal(r.perVariant.primary.selectiveAccuracy,50);
});
test('benchmark rejects malformed confidence and missing ground truth',()=>{
 assert.throws(()=>evaluate([{expected:'D',confidence:101}]),/confidence/);
 assert.throws(()=>evaluate([{predicted:'D'}]),/expected/);
});

test('scan export contains only anonymous shift labels and numeric OCR evidence',()=>{
 const {run}=app();
 run("sc.cells=[{text:'D',c:91,uncertain:false,date:'2026-10-01',name:'Private name',img:'data:image/jpeg;base64,private',evidence:[{variant:'primary',psm:'7',text:'D',confidence:91,valid:true}],expertEvidence:[{variant:'expert-raw',psm:'13',text:'D',confidence:95,valid:true}]}]");
 const rows=JSON.parse(run('JSON.stringify(scanBenchmarkRows())'));
 assert.deepEqual(rows,[{photoGroup:'',pageIndex:1,rowIndex:null,cellIndex:null,expected:'',predicted:'D',confidence:91,uncertain:false,evidence:[
  {variant:'primary',psm:'7',text:'D',confidence:91,valid:true},
  {variant:'expert-raw',psm:'13',text:'D',confidence:95,valid:true}
 ]}]);
});

test('coordinate merge aligns verified cells, preserves abstentions and reports unmatched predictions',()=>{
 const {merge}=require('../tools/merge-ocr-benchmark.cjs');
 const gt=[{photoGroup:'photo-a',rowIndex:1,cellIndex:0,expected:'D'},{photoGroup:'photo-a',rowIndex:1,cellIndex:1,expected:'N'}];
 const predictions=[{rowIndex:1,cellIndex:0,predicted:'D',confidence:93,uncertain:false,evidence:[]}];
 const r=merge(gt,predictions);
 assert.equal(r.metrics.cells,2);assert.equal(r.metrics.exactAccuracy,50);
 assert.equal(r.missing,1);assert.equal(r.unmatchedPredictions,0);
 assert.equal(r.rows[1].predicted,'');assert.equal(r.rows[1].uncertain,true);
});
test('coordinate merge rejects ambiguous photo groups and duplicate coordinates',()=>{
 const {merge}=require('../tools/merge-ocr-benchmark.cjs');
 assert.throws(()=>merge([{photoGroup:'a',rowIndex:1,cellIndex:0,expected:'D'},{photoGroup:'b',rowIndex:1,cellIndex:0,expected:'N'}],[{rowIndex:1,cellIndex:0,predicted:'D'}]),/photoGroup is required/);
 assert.throws(()=>merge([{photoGroup:'a',rowIndex:1,cellIndex:0,expected:'D'}],[{rowIndex:1,cellIndex:0,predicted:'D'},{rowIndex:1,cellIndex:0,predicted:'N'}]),/Duplicate prediction/);
});
