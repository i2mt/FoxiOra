const {test}=require('node:test'),assert=require('node:assert/strict'),{evaluate}=require('../tools/ocr-benchmark.cjs');
test('benchmark reports exact, selective and abstention-aware metrics',()=>{
 const r=evaluate([
  {expected:'D',predicted:'D',confidence:95,uncertain:false,evidence:[{variant:'primary',text:'D',valid:true}]},
  {expected:'N',predicted:'D',confidence:91,uncertain:true,evidence:[{variant:'primary',text:'D',valid:true}]},
  {expected:'E',predicted:'',confidence:0,uncertain:true,evidence:[{variant:'primary',text:'',valid:false}]}
 ]);
 assert.equal(r.cells,3);assert.equal(r.exactAccuracy,33.33);assert.equal(r.coverage,33.33);
 assert.equal(r.selectiveAccuracy,100);assert.equal(r.attemptedAccuracy,50);
 assert.equal(r.falseCertaintyRate,0);assert.equal(r.confusionMatrix.N.D,1);
 assert.equal(r.confusionMatrix.E['<abstain>'],1);assert.equal(r.perVariant.primary.coverage,66.67);
 assert.equal(r.perVariant.primary.selectiveAccuracy,50);
});
test('benchmark rejects malformed confidence and missing ground truth',()=>{
 assert.throws(()=>evaluate([{expected:'D',confidence:101}]),/confidence/);
 assert.throws(()=>evaluate([{predicted:'D'}]),/expected/);
});
