#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
function evaluate(rows){
 if(!Array.isArray(rows)||!rows.length)throw Error('Dataset must be a non-empty JSON array.');
 const clean=rows.map((r,i)=>{
  if(!r||typeof r.expected!=='string'||!r.expected.trim())throw Error('Row '+i+': expected must be a non-empty shift code.');
  if(r.predicted!==null&&r.predicted!==undefined&&typeof r.predicted!=='string')throw Error('Row '+i+': predicted must be a string or null.');
  const confidence=Number(r.confidence??0);
  if(!Number.isFinite(confidence)||confidence<0||confidence>100)throw Error('Row '+i+': confidence must be between 0 and 100.');
  return {...r,expected:r.expected.trim(),predicted:(r.predicted||'').trim(),confidence,uncertain:r.uncertain===true,evidence:Array.isArray(r.evidence)?r.evidence:[]};
 });
 const attempted=clean.filter(r=>r.predicted),accepted=clean.filter(r=>r.predicted&&!r.uncertain);
 const correct=clean.filter(r=>r.predicted===r.expected),confusion={};
 for(const r of clean){const p=r.predicted||'<abstain>';confusion[r.expected]??={};confusion[r.expected][p]=(confusion[r.expected][p]||0)+1}
 const bins=Array.from({length:10},(_,i)=>({range:String(i*10)+'-'+(i===9?100:i*10+9),count:0,meanConfidence:0,accuracy:0}));
 for(const r of attempted){const i=Math.min(9,Math.floor(r.confidence/10)),b=bins[i];b.count++;b.meanConfidence+=r.confidence;b.accuracy+=r.predicted===r.expected?1:0}
 for(const b of bins)if(b.count){b.meanConfidence=Number((b.meanConfidence/b.count).toFixed(2));b.accuracy=Number((b.accuracy/b.count*100).toFixed(2))}
 const variants={};
 for(const r of clean)for(const e of r.evidence){
  if(!e||typeof e.variant!=='string')continue;
  const v=variants[e.variant]??(variants[e.variant]={attempts:0,correct:0,eligible:0});
  v.eligible++;
  if(e.valid&&typeof e.text==='string'&&e.text){v.attempts++;if(e.text===r.expected)v.correct++}
 }
 for(const v of Object.values(variants)){v.coverage=Number((v.attempts/clean.length*100).toFixed(2));v.selectiveAccuracy=v.attempts?Number((v.correct/v.attempts*100).toFixed(2)):null}
 const n=clean.length,confident=accepted.length,attemptedN=attempted.length;
 const expectedCalibrationError=attemptedN?bins.filter(b=>b.count).reduce((sum,b)=>sum+Math.abs(b.meanConfidence/100-b.accuracy/100)*b.count/attemptedN,0):null;
 const brierScore=attemptedN?Number((attempted.reduce((sum,r)=>sum+(r.confidence/100-(r.predicted===r.expected?1:0))**2,0)/attemptedN).toFixed(4)):null;
 return {
  cells:n,exactAccuracy:Number((correct.length/n*100).toFixed(2)),
  coverage:Number((confident/n*100).toFixed(2)),
  selectiveAccuracy:confident?Number((accepted.filter(r=>r.predicted===r.expected).length/confident*100).toFixed(2)):null,
  attemptedAccuracy:attemptedN?Number((attempted.filter(r=>r.predicted===r.expected).length/attemptedN*100).toFixed(2)):null,
  falseCertaintyRate:confident?Number((accepted.filter(r=>r.predicted!==r.expected).length/confident*100).toFixed(2)):null,
  expectedCalibrationError:attemptedN?Number((expectedCalibrationError*100).toFixed(2)):null,brierScore,
  confidenceBins:bins.filter(b=>b.count),confusionMatrix:confusion,perVariant:variants
 };
}
if(require.main===module){
 try{const file=process.argv[2];if(!file)throw Error('Usage: node tools/ocr-benchmark.cjs results.json');process.stdout.write(JSON.stringify(evaluate(JSON.parse(fs.readFileSync(file,'utf8'))),null,2)+'\n')}
 catch(error){process.stderr.write(error.message+'\n');process.exitCode=1}
}
module.exports={evaluate};
