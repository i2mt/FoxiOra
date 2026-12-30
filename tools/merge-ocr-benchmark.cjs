#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const {evaluate}=require('./ocr-benchmark.cjs');

function merge(groundTruth,predictions,groupOverride=''){
 if(!Array.isArray(groundTruth)||!groundTruth.length)throw Error('Ground truth must be a non-empty JSON array.');
 if(!Array.isArray(predictions))throw Error('Predictions must be a JSON array.');
 const groups=[...new Set(groundTruth.map(r=>r.photoGroup).filter(Boolean))];
 if(!groups.length)throw Error('Ground truth rows need photoGroup values.');
 const resolveGroup=r=>r.photoGroup||groupOverride||(groups.length===1?groups[0]:'');
 const key=(group,row,cell)=>[group,row,cell].join(':');
 const expected=new Map();
 for(const r of groundTruth){
  if(!Number.isInteger(r.rowIndex)||!Number.isInteger(r.cellIndex)||typeof r.expected!=='string'||!r.expected.trim())throw Error('Every ground-truth row needs rowIndex, cellIndex and expected.');
  const k=key(r.photoGroup,r.rowIndex,r.cellIndex);if(expected.has(k))throw Error('Duplicate ground-truth coordinate: '+k);expected.set(k,r);
 }
 const actual=new Map();
 for(const r of predictions){
  const group=resolveGroup(r);
  if(!group)throw Error('Prediction photoGroup is required when ground truth contains multiple groups.');
  if(!Number.isInteger(r.rowIndex)||!Number.isInteger(r.cellIndex))throw Error('Prediction rows need rowIndex and cellIndex; export them from FoxiOra after scanning each staff row.');
  const k=key(group,r.rowIndex,r.cellIndex);if(actual.has(k))throw Error('Duplicate prediction coordinate: '+k);
  actual.set(k,r);
 }
 const rows=[...expected.entries()].map(([k,r])=>{const p=actual.get(k)||{};return{
  expected:r.expected.trim(),predicted:p.predicted||'',confidence:Number(p.confidence)||0,
  uncertain:p.uncertain!==false,evidence:Array.isArray(p.evidence)?p.evidence:[]
 }});
 const extras=[...actual.keys()].filter(k=>!expected.has(k));
 return{rows,metrics:evaluate(rows),missing:rows.filter(r=>!r.predicted).length,unmatchedPredictions:extras.length,extraCoordinates:extras};
}
if(require.main===module){
 try{
  const args=process.argv.slice(2),groupAt=args.indexOf('--group'),group=groupAt>=0?args[groupAt+1]||'':'';
  if(groupAt>=0)args.splice(groupAt,2);
  if(args.length<2)throw Error('Usage: node tools/merge-ocr-benchmark.cjs ground-truth.json predictions-1.json [predictions-2.json ...] [--group photo-a]');
  const gt=JSON.parse(fs.readFileSync(args[0],'utf8')),pred=args.slice(1).flatMap(f=>JSON.parse(fs.readFileSync(f,'utf8')));
  const result=merge(gt,pred,group);process.stdout.write(JSON.stringify(result,null,2)+'\\n');
 }catch(error){process.stderr.write(error.message+'\\n');process.exitCode=1}
}
module.exports={merge};
