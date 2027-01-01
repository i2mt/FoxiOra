/* ===== v3: Jalali helpers + roster scanner ===== */
const JF=new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn',{year:'numeric',month:'numeric',day:'numeric'});
const jp=d=>{const o={};JF.formatToParts(new Date(d)).forEach(p=>o[p.type]=p.value);return{y:+o.year,m:+o.month,d:+o.day}};
const fromJ=(y,m,d)=>{let t=new Date(y+621,2,10);for(let i=0;i<420;i++){const j=jp(t);if(j.y===y&&j.m===m&&j.d===d)return t;t=new Date(t.getFullYear(),t.getMonth(),t.getDate()+1)}return null};
const PDg=x=>String(x).replace(/\d/g,d=>PD[d]);
const jstr=v=>{const j=jp(new Date(v+'T00:00'));return j.y+'/'+String(j.m).padStart(2,'0')+'/'+String(j.d).padStart(2,'0')};
const dField=(id,v)=>S.cal==='j'?`<input id="${esc(id)}" inputmode="numeric" dir="ltr" value="${PDg(jstr(v))}">`:`<input id="${esc(id)}" type=date value="${esc(v)}">`;
const dGet=id=>{const v=document.getElementById(id).value;if(S.cal!=='j')return v;const p=nrm(v).split(/[\/\-.]/).map(Number);if(p.length!==3||p.some(isNaN))return'';const t=fromJ(...p);return t?iso(t):''};
const JM=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];

// Scanner pipeline: table/date layout -> photographed name rows -> shift recognition -> review.
let sc={wp:'',name:'',y:0,m:0,words:null,cells:null,msg:'',busy:false,img:'',cv:null};
const OCR_CACHE='foxiora-ocr-v2';
const OCR_ASSETS=[{"file":"tesseract.min.js","bytes":66695,"sha256":"a8e29918d098b2b06e1012bdaeffb4aec0445c5d5654709023e0bd1f442a80e8"},{"file":"worker.min.js","bytes":123724,"sha256":"aca1229639fc9907d86f96e825955a2b7c5716d17f3bc3acd71f9c7ab66181fc"},{"file":"tesseract-core-simd-lstm.wasm.js","bytes":3938657,"sha256":"ce20eda9533cbed1e6c2b4276fbae1e0adc61b6754b5513084be601787b457cf"},{"file":"tesseract-core-lstm.wasm.js","bytes":3938277,"sha256":"8f04aa0cc81e7bde33f80e92fa01a7a665f0b4884d098acf5de9c7104a11dfaa"},{"file":"lang/eng.traineddata.gz","bytes":2952873,"sha256":"45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91"},{"file":"lang/fas.traineddata.gz","bytes":424507,"sha256":"b5847360e25f646c55449f1fe93eee57d53e406a265ead2374e7320bf0b82025"},{"file":"lang/ora.traineddata.gz","bytes":2937787,"sha256":"7f45d3f82d5927c8290ecd4e66616817742ee5b7b95ceb11be1ffb1b929d9a1a"}];
let scannerOffline={busy:false,ready:false,checked:false,done:0,error:''};
function offlineScannerV(){return `<section class="offline-scanner"><b>${T2('Scan without internet','اسکن بدون اینترنت')}</b><p>${T2('Download the scanner once (about 14 MB). Your photos stay on this device.','اسکنر را یک‌بار آماده کنید (حدود ۱۴ مگابایت). عکس‌ها روی همین دستگاه می‌مانند.')}</p><p id="scanner-offline-status" class="scanner-status${scannerOffline.ready?' ready':''}" role="status" aria-live="polite">${scannerOfflineText()}</p><button id="scanner-offline-button" class="p s" onclick="prepareOfflineScanner()" ${scannerOffline.busy?'disabled':''}>${scannerOffline.busy?T2('Preparing…','در حال آماده‌سازی…'):scannerOffline.ready?T2('Check offline scanner','بررسی اسکنر آفلاین'):T2('Prepare offline scanner','آماده‌سازی اسکن آفلاین')}</button></section>`}
function scannerOfflineText(){if(scannerOffline.busy)return T2('Preparing scanner · ','آماده‌سازی اسکنر · ')+scannerOffline.done+'/'+(OCR_ASSETS.length+1);if(scannerOffline.error)return esc(T2('Preparation did not finish. Your schedule is safe; retry when connected.','آماده‌سازی کامل نشد؛ برنامه‌تان محفوظ است. با اتصال اینترنت دوباره امتحان کنید.'));return scannerOffline.ready?T2('Ready to scan offline on this device.','اسکن آفلاین روی این دستگاه آماده است.'):scannerOffline.checked?T2('The scanner still needs preparation.','اسکنر هنوز نیاز به آماده‌سازی دارد.'):T2('Check or prepare the scanner before going offline.','قبل از قطع اینترنت، اسکنر را آماده کنید.')}
function updateScannerOffline(){const status=$('#scanner-offline-status'),button=$('#scanner-offline-button');if(status){status.innerHTML=scannerOfflineText();status.classList.toggle('ready',scannerOffline.ready);tr(status)}if(button){button.disabled=scannerOffline.busy;button.textContent=scannerOffline.busy?T2('Preparing…','در حال آماده‌سازی…'):scannerOffline.ready?T2('Check offline scanner','بررسی اسکنر آفلاین'):T2('Prepare offline scanner','آماده‌سازی اسکن آفلاین')}}
async function validOCRAsset(response,asset){if(!response?.ok)return false;const bytes=await response.clone().arrayBuffer();if(bytes.byteLength!==asset.bytes)return false;const hash=await crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')===asset.sha256}
async function getOCRAsset(asset,download=true){const url=new URL(asset.file,BASE()).href,cache=await caches.open(OCR_CACHE),cached=await cache.match(url);if(await validOCRAsset(cached,asset))return cached;if(cached)await cache.delete(url);if(!download)return null;const response=await fetch(url,{cache:'reload'});if(!await validOCRAsset(response,asset))throw Error('Scanner file is missing or damaged: vendor/'+asset.file);await cache.put(url,response.clone());return response}
async function prepareOfflineScanner(){if(scannerOffline.busy)return;scannerOffline={busy:true,ready:false,checked:true,done:0,error:''};updateScannerOffline();try{for(const asset of [...OCR_ASSETS,GLYPH_ASSET]){await getOCRAsset(asset);scannerOffline.done++;updateScannerOffline()}scannerOffline.ready=true}catch(e){scannerOffline.error=e.message;scannerOffline.ready=false}finally{scannerOffline.busy=false;updateScannerOffline()}}
const loadScript=async u=>{for(const asset of OCR_ASSETS)await getOCRAsset(asset);scannerOffline.ready=true;scannerOffline.checked=true;if(window.Tesseract)return;await new Promise((ok,no)=>{const e=document.createElement('script');e.src=u;e.onload=ok;e.onerror=()=>no(Error('Could not run vendor/tesseract.min.js'));document.head.append(e)})};
const nn=t=>nrm(String(t??'')).replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\s]/g,'').toLowerCase();
const lev=(a,b)=>{const d=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){let p=d[0];d[0]=i;for(let j=1;j<=b.length;j++){const t=d[j];d[j]=Math.min(d[j]+1,d[j-1]+1,p+(a[i-1]===b[j-1]?0:1));p=t}}return d[b.length]};
const cleanCode=t=>{t=t.replace(/م/g,'M').replace(/[—–_−]/g,'-').replace(/[|!\[\]()]/g,'');return /^-+$/.test(t)?'-':/^off$/i.test(t)?'OFF':t};
const BASE=()=>new URL('vendor/',location.href).href;
const P=(t,p)=>{sc.status=t;if(p!=null)sc.progress=Math.max(0,Math.min(100,Math.round(p*100)));const e=$('#prog');if(e){e.textContent=t;tr(e)}const b=$('#pbar');if(b){b.setAttribute('aria-valuenow',sc.progress||0);b.querySelector('i').style.width=(sc.progress||0)+'%'}const fox=$('.scan-fox');if(fox)fox.style.setProperty('--loading-progress',(sc.progress||0)+'%')};
function enhance(cv){
  const x=cv.getContext('2d'),w=cv.width,h=cv.height,im=x.getImageData(0,0,w,h),d=im.data;
  // Estimate the slowly varying paper/background illumination at low resolution.
  // This removes shadows and phone-camera vignetting without erasing fine text.
  const scale=8,bw=Math.max(2,Math.ceil(w/scale)),bh=Math.max(2,Math.ceil(h/scale)),bg=document.createElement('canvas');
  bg.width=bw;bg.height=bh;const bx=bg.getContext('2d');bx.drawImage(cv,0,0,bw,bh);
  const base=new Float32Array(bw*bh),tmp=new Float32Array(bw*bh),smooth=new Float32Array(bw*bh);
  // Use the brightest pixel in each small tile as the paper estimate. Averaging
  // lets dark printed strokes contaminate the illumination map and then vanish
  // during correction; a local maximum is robust to sparse roster text.
  for(let gy=0;gy<bh;gy++)for(let gx=0;gx<bw;gx++){let v=0;const xa=gx*scale,ya=gy*scale,xb=Math.min(w,xa+scale),yb=Math.min(h,ya+scale);for(let yy=ya;yy<yb;yy++)for(let xx=xa;xx<xb;xx++){const i=(yy*w+xx)*4;v=Math.max(v,d[i]*.3+d[i+1]*.59+d[i+2]*.11)}base[gy*bw+gx]=v}
  // Separable 7-tap box blur on the coarse illumination map.
  for(let y=0;y<bh;y++)for(let xx=0;xx<bw;xx++){let sum=0,n=0;for(let k=-3;k<=3;k++){const q=xx+k;if(q>=0&&q<bw){sum+=base[y*bw+q];n++}}tmp[y*bw+xx]=sum/n}
  for(let y=0;y<bh;y++)for(let xx=0;xx<bw;xx++){let sum=0,n=0;for(let k=-3;k<=3;k++){const q=y+k;if(q>=0&&q<bh){sum+=tmp[q*bw+xx];n++}}smooth[y*bw+xx]=sum/n}
  const sample=(xx,yy)=>{const gx=Math.max(0,Math.min(bw-1,xx/scale)),gy=Math.max(0,Math.min(bh-1,yy/scale)),x0=Math.floor(gx),y0=Math.floor(gy),x1=Math.min(bw-1,x0+1),y1=Math.min(bh-1,y0+1),fx=gx-x0,fy=gy-y0;return(smooth[y0*bw+x0]*(1-fx)+smooth[y0*bw+x1]*fx)*(1-fy)+(smooth[y1*bw+x0]*(1-fx)+smooth[y1*bw+x1]*fx)*fy};
  // Keep the corrected grayscale in its native range. A global percentile
  // stretch can collapse an almost-uniform paper field to black when ink covers
  // less than 1% of the page, destroying the very strokes OCR needs.
  for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++){const i=(yy*w+xx)*4,g=d[i]*.3+d[i+1]*.59+d[i+2]*.11,flat=Math.max(0,Math.min(255,220+(g-sample(xx,yy))*1.8));d[i]=d[i+1]=d[i+2]=flat}x.putImageData(im,0,0)
}
// Otsu thresholding works for sparse printed glyphs: unlike a low-percentile
// cutoff it does not assume that ink occupies at least 5% of a cell.
function inkThreshold(values){
  if(!values||!values.length)return null;
  const hist=new Uint32Array(256);let min=255,max=0,total=0,sum=0;
  for(let i=0;i<values.length;i++){const v=Math.max(0,Math.min(255,Math.round(values[i])));hist[v]++;if(v<min)min=v;if(v>max)max=v;sum+=v}
  if(max-min<12)return null;
  let background=0,backgroundSum=0,best=-1,threshold=min;
  for(let t=min;t<max;t++){
    background+=hist[t];if(!background)continue;
    const foreground=values.length-background;if(!foreground)break;
    backgroundSum+=t*hist[t];
    const meanB=backgroundSum/background,meanF=(sum-backgroundSum)/(foreground);
    const between=background*foreground*(meanB-meanF)*(meanB-meanF);
    if(between>best){best=between;threshold=t}
  }
  return threshold+1;
}
function crop(cx,cy,w,h){const k=72/h,o=document.createElement('canvas');o.width=Math.round(w*k)+32;o.height=104;const x=o.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,o.width,o.height);x.drawImage(sc.cv,cx-w/2,cy-h/2,w,h,16,16,w*k,72);return o}
function gridScan(d,w,h,lineThreshold=.3){
 const W1=w+1,I=new Float64Array(W1*(h+1));
 for(let y=0;y<h;y++){let r=0;for(let x=0;x<w;x++){r+=d[(y*w+x)*4];I[(y+1)*W1+x+1]=I[y*W1+x+1]+r}}
 const px=[],R=12,A=(2*R+1)**2;
 for(let y=R;y<h-R;y++)for(let x=R;x<w-R;x++){const m=(I[(y+R+1)*W1+x+R+1]-I[(y-R)*W1+x+R+1]-I[(y+R+1)*W1+x-R]+I[(y-R)*W1+x-R])/A;if(d[(y*w+x)*4]<m*.8-4)px.push(x,y)}
 const n=px.length>>1,off=w;
 const score=th=>{const c=Math.cos(th),s=Math.sin(th),b=new Int32Array(h+2*w+8);for(let i=0;i<n;i+=3)b[Math.round(px[2*i+1]*c-px[2*i]*s)+off]++;let t=0;for(const v of b)t+=v*v;return t};
 let bt=0,bs=-1;for(let a=-8;a<=8.001;a+=.2){const t=a*Math.PI/180,v=score(t);if(v>bs){bs=v;bt=t}}
 const c0=bt;for(let a=-.2;a<=.201;a+=.04){const t=c0+a*Math.PI/180,v=score(t);if(v>bs){bs=v;bt=t}}
 const c=Math.cos(bt),s=Math.sin(bt);let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
 for(const [x,y] of [[0,0],[w,0],[0,h],[w,h]]){const X=x*c+y*s,Y=y*c-x*s;x0=Math.min(x0,X);x1=Math.max(x1,X);y0=Math.min(y0,Y);y1=Math.max(y1,Y)}
 const ox=Math.ceil(-x0)+4,oy=Math.ceil(-y0)+4,W2=Math.ceil(x1-x0)+8,H2=Math.ceil(y1-y0)+8,Bm=new Uint8Array(W2*H2);
 for(let i=0;i<n;i++){const x=px[2*i],y=px[2*i+1];Bm[Math.round(y*c-x*s+oy)*W2+Math.round(x*c+y*s+ox)]=1}
 // only long straight runs count as grid lines (text strokes are short)
 const prof=(N,M,get,L)=>{const P=new Float64Array(N+16);for(let i=0;i<N;i++){let st=-1,last=-9,cnt=0;const fl=()=>{if(st>=0&&last-st+1>=L)P[i]+=cnt};for(let j=0;j<M;j++)if(get(i,j)){if(st<0||j-last>3){fl();st=j;cnt=0}last=j;cnt++}fl()}return P};
 const L=Math.round(Math.min(w,h)*.03),Hy=prof(H2,W2,(i,j)=>Bm[i*W2+j],L),Vx=prof(W2,H2,(i,j)=>Bm[j*W2+i],L);
 const peaks=(P,fr)=>{const S=P.map((v,i)=>(P[i-1]||0)+v+(P[i+1]||0));let mx=0;for(const v of S)if(v>mx)mx=v;const out=[];
  for(let i=6;i<S.length-6;i++){if(S[i]<mx*fr)continue;let ok=true;for(let k=-6;k<=6;k++)if(S[i+k]>S[i]||(S[i+k]===S[i]&&k<0))ok=false;if(ok)out.push(i)}return out};
 return{th:bt,ox,oy,W2,H2,hl:peaks(Hy,lineThreshold),hl2:peaks(Hy,Math.min(.12,lineThreshold)),vl:peaks(Vx,lineThreshold),vl2:peaks(Vx,Math.min(.2,lineThreshold)),n};
}

const fillGaps=(a,sk)=>{const d0=a.slice(1).map((v,i)=>v-a[i]),df=[...d0].sort((x,y)=>x-y),m=df[df.length>>1],o=[a[0]],reg=x=>x===undefined||Math.abs(x-m)<m*.25;for(let i=1;i<a.length;i++){const g=a[i]-o.at(-1),k=Math.round(g/m);if(g<m*.4)continue;if(k>=2&&k<=4&&Math.abs(g/k-m)<m*.12&&!(sk&&i===1)&&reg(d0[i-2])&&reg(d0[i]))for(let j=1;j<k;j++)o.push(o.at(-1)+g/k);o.push(a[i])}return o};
// A dark letter can create an extra line halfway across a real date cell.
// Remove only paired short gaps that together match the dominant cell width.
function removeSplitLines(lines){
 const out=[...lines],gaps=out.slice(1).map((x,i)=>x-out[i]),regular=gaps.filter(x=>x>0).sort((a,b)=>a-b),step=regular[regular.length>>1];
 if(!step||regular.filter(x=>Math.abs(x-step)<step*.2).length<12)return out;
 for(let i=1;i<out.length-1;i++){const a=out[i]-out[i-1],b=out[i+1]-out[i];if(a<step*.72&&b<step*.72&&Math.abs(a+b-step)<step*.2){out.splice(i,1);i=Math.max(0,i-2)}}
 return out;
}
// Extend a line list toward table edges (seen in the weaker line set v2), snapping to real lines or inserting expected ones.
const extLines=(a,v2)=>{const o=[...a];for(let n=0;n<10;n++){const p=(o[4]-o[0])/4,e=o[0]-p;if(e<v2[0]-p*.5)break;o.unshift(v2.find(x=>Math.abs(x-e)<p*.2)??e)}
  for(let n=0;n<10;n++){const p=(o.at(-1)-o.at(-5))/4,e=o.at(-1)+p;if(e>v2.at(-1)+p*.5)break;o.push(v2.find(x=>Math.abs(x-e)<p*.2)??e)}return o};
// Crop a cell from the deskewed canvas, upscale, and (bin) binarize with the frame lines cleared — this is what makes single letters/digits read reliably.
const cropC=(x0,y0,x1,y1,bin,hg=64)=>{const w=Math.max(1,x1-x0),h=Math.max(1,y1-y0),k=hg/h,o=document.createElement('canvas'),cw=Math.round(w*k),ch=Math.round(h*k);o.width=cw+40;o.height=ch+40;const x=o.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,o.width,o.height);x.drawImage(sc.cv,x0,y0,w,h,20,20,cw,ch);
  if(bin){const im=x.getImageData(20,20,cw,ch),d=im.data,g=[];for(let i=0;i<d.length;i+=4)g.push(d[i]);const t=inkThreshold(g)??0,m=Math.round(ch*.04);
    for(let i=0;i<d.length;i+=4){const p=i/4,px=p%cw,py=(p/cw)|0,v=(d[i]<t&&px>m&&py>m&&px<cw-m&&py<ch-m)?0:255;d[i]=d[i+1]=d[i+2]=v}x.putImageData(im,20,20)}return o};
// Classifies a cell by its ink: blank, a dash (day off) or something to OCR.
function ink(x0,y0,x1,y1){const w=x1-x0,h=y1-y0,d=sc.cv.getContext('2d').getImageData(x0,y0,w,h).data,g=[];for(let i=0;i<d.length;i+=4)g.push(d[i]);
  const t=inkThreshold(g);if(t===null)return{blank:1};let n=0,a=w,b=h,c=0,e=0;
  for(let i=0;i<g.length;i++)if(g[i]<t){n++;const x=i%w,y=i/w|0;a=Math.min(a,x);c=Math.max(c,x);b=Math.min(b,y);e=Math.max(e,y)}
  if(n<Math.max(4,w*h*.003))return{blank:1};return{dash:c-a+1>=w*.3&&e-b+1<=h*.22}}
// Reads one cell robustly: grabs a slightly wider area, erases full-length grid lines, then crops tightly around the ink.
function glyph(x0,y0,x1,y1,hg=80,source=sc.cv){const w=x1-x0,h=y1-y0,mx=Math.round(w*.22),my=Math.round(h*.08),X=Math.max(0,Math.round(x0-mx)),Y=Math.max(0,Math.round(y0-my)),W=Math.round(w+2*mx),H=Math.round(h+2*my);
  const fallback=()=>{const raw=ink(x0,y0,x1,y1),canvas=cropC(x0,y0,x1,y1,false,hg);if(raw.blank)return{blank:1,canvas,nc:0,fallback:true};if(raw.dash)return{dash:1,canvas,nc:0,shape:{bw:w*.4,bh:2,w,h},fallback:true};return{canvas,nc:0,shape:{bw:w,bh:h,w,h},fallback:true}};
  const d=source.getContext('2d').getImageData(X,Y,W,H).data,g=new Uint8Array(W*H);for(let i=0;i<g.length;i++)g[i]=d[i*4+3]?d[i*4]:255;
  const interior=[];for(let yy=my;yy<H-my;yy++)for(let xx=mx;xx<W-mx;xx++)interior.push(g[yy*W+xx]);const t=inkThreshold(interior);if(t===null)return fallback();
  const m=new Uint8Array(W*H);for(let i=0;i<m.length;i++)m[i]=g[i]<t?1:0;
  for(let x=0;x<W;x++){let c=0;for(let y=0;y<H;y++)c+=m[y*W+x];if(c>H*.6&&(x<mx*.55||x>W-mx*.55)&&(m[x]||m[W+x])&&(m[(H-1)*W+x]||m[(H-2)*W+x]))for(let k=-1;k<=1;k++)if(x+k>=0&&x+k<W)for(let y=0;y<H;y++)m[y*W+x+k]=0}
  for(let y=0;y<H;y++){let c=0;for(let x=0;x<W;x++)c+=m[y*W+x];if(c>W*.6&&(y<H*.24||y>H*.76)&&true)for(let k=-1;k<=1;k++)if(y+k>=0&&y+k<H)for(let x=0;x<W;x++)m[(y+k)*W+x]=0}
  // keep only real glyph strokes: drop thin full-height/width line fragments and tiny specks
  const lab=new Int32Array(W*H),cp=[],st=[];let id=0;
  for(let i=0;i<W*H;i++)if(m[i]&&!lab[i]){id++;let ar=0,x0=W,x1=0,y0=H,y1=0;st.push(i);lab[i]=id;while(st.length){const p=st.pop(),x=p%W,y=(p/W)|0;ar++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const nx=x+dx,ny=y+dy;if(nx>=0&&ny>=0&&nx<W&&ny<H){const q=ny*W+nx;if(m[q]&&!lab[q]){lab[q]=id;st.push(q)}}}}
    const cw=x1-x0+1,ch=y1-y0+1,line=(ch>H*.85&&cw<W*.12&&(x0<2||x1>W-3))||(cw>W*.85&&ch<H*.12&&(y0<2||y1>H-3));cp.push({id,ar,ok:!line,x0,x1,y0,y1})}
  const big=Math.max(0,...cp.filter(c=>c.ok).map(c=>c.ar)),keep=new Set(cp.filter(c=>c.ok&&c.ar>=big*.12&&c.ar>=Math.max(2,Math.min(4,W*H*.0005))&&(c.x0+c.x1)/2>=mx&&(c.x0+c.x1)/2<W-mx&&(c.y0+c.y1)/2>=my&&(c.y0+c.y1)/2<H-my).map(c=>c.id));
  for(let i=0;i<m.length;i++)if(m[i]&&!keep.has(lab[i]))m[i]=0;
  const cs=new Int32Array(W),rs=new Int32Array(H);let n=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(m[y*W+x]){cs[x]++;rs[y]++;n++}
  let a=0,b=W-1,c=0,e=H-1;while(a<W&&cs[a]<1)a++;while(b>=0&&cs[b]<1)b--;while(c<H&&rs[c]<1)c++;while(e>=0&&rs[e]<1)e--;
  if(a>b||c>e||n<Math.max(2,W*H*.0005))return fallback();const bw=b-a+1,bh=e-c+1;
  // A small DN is wide too: require a thin, filled, central stroke.
  if(bw>=Math.max(3,w*.045)&&bw/bh>=1.25&&bh<=Math.max(3,h*.13)&&n/(bw*bh)>=.55&&Math.abs((c+e)/2-(my+h/2))<h*.3)return{dash:1,shape:{bw,bh,w,h}};
  const p=Math.round(bh*.35)+2,sm=document.createElement('canvas');sm.width=bw+2*p;sm.height=bh+2*p;const sx=sm.getContext('2d');sx.fillStyle='#fff';sx.fillRect(0,0,sm.width,sm.height);
  const im=sx.getImageData(0,0,sm.width,sm.height);for(let y=0;y<bh;y++)for(let x=0;x<bw;x++)if(m[(c+y)*W+a+x]){const q=((y+p)*sm.width+x+p)*4;im.data[q]=im.data[q+1]=im.data[q+2]=0}sx.putImageData(im,0,0);
  const k=hg/sm.height,o=document.createElement('canvas');o.width=Math.round(sm.width*k)+40;o.height=Math.round(hg)+40;const ox=o.getContext('2d');ox.fillStyle='#fff';ox.fillRect(0,0,o.width,o.height);ox.drawImage(sm,20,20,Math.round(sm.width*k),Math.round(hg));return{canvas:o,nc:keep.size,shape:{bw,bh,w,h}}}
// The original letter crop is retained as an independent recognition candidate.
function legacyGlyph(x0,y0,x1,y1,hg=80,source=sc.cv){const w=x1-x0,h=y1-y0,mx=Math.round(w*.22),my=Math.round(h*.08),X=Math.max(0,Math.round(x0-mx)),Y=Math.max(0,Math.round(y0-my)),W=Math.round(w+2*mx),H=Math.round(h+2*my);
  const d=source.getContext('2d').getImageData(X,Y,W,H).data,g=new Uint8Array(W*H);for(let i=0;i<g.length;i++)g[i]=d[i*4+3]?d[i*4]:255;
  const t=inkThreshold(g);if(t===null)return{blank:1};
  const m=new Uint8Array(W*H);for(let i=0;i<m.length;i++)m[i]=g[i]<t?1:0;
  for(let x=0;x<W;x++){let c=0;for(let y=0;y<H;y++)c+=m[y*W+x];if(c>H*.6&&(m[x]||m[W+x])&&(m[(H-1)*W+x]||m[(H-2)*W+x]))for(let k=-1;k<=1;k++)if(x+k>=0&&x+k<W)for(let y=0;y<H;y++)m[y*W+x+k]=0}
  for(let y=0;y<H;y++){let c=0;for(let x=0;x<W;x++)c+=m[y*W+x];if(c>W*.6&&true)for(let k=-1;k<=1;k++)if(y+k>=0&&y+k<H)for(let x=0;x<W;x++)m[(y+k)*W+x]=0}
  // keep only real glyph strokes: drop thin full-height/width line fragments and tiny specks
  const lab=new Int32Array(W*H),cp=[],st=[];let id=0;
  for(let i=0;i<W*H;i++)if(m[i]&&!lab[i]){id++;let ar=0,x0=W,x1=0,y0=H,y1=0;st.push(i);lab[i]=id;while(st.length){const p=st.pop(),x=p%W,y=(p/W)|0;ar++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const nx=x+dx,ny=y+dy;if(nx>=0&&ny>=0&&nx<W&&ny<H){const q=ny*W+nx;if(m[q]&&!lab[q]){lab[q]=id;st.push(q)}}}}
    const cw=x1-x0+1,ch=y1-y0+1,line=(ch>H*.7&&cw<W*.2)||(cw>W*.7&&ch<H*.2);cp.push({id,ar,ok:!line})}
  const big=Math.max(0,...cp.filter(c=>c.ok).map(c=>c.ar)),keep=new Set(cp.filter(c=>c.ok&&c.ar>=big*.12&&c.ar>=W*H*.003).map(c=>c.id));
  for(let i=0;i<m.length;i++)if(m[i]&&!keep.has(lab[i]))m[i]=0;
  const cs=new Int32Array(W),rs=new Int32Array(H);let n=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(m[y*W+x]){cs[x]++;rs[y]++;n++}
  let a=0,b=W-1,c=0,e=H-1;while(a<W&&cs[a]<2)a++;while(b>=0&&cs[b]<2)b--;while(c<H&&rs[c]<2)c++;while(e>=0&&rs[e]<2)e--;
  if(a>b||c>e||n<W*H*.006)return{blank:1};const bw=b-a+1,bh=e-c+1;
  if(bw>=w*.28&&bh<=h*.25)return{dash:1};
  const p=Math.round(bh*.35)+2,sm=document.createElement('canvas');sm.width=bw+2*p;sm.height=bh+2*p;const sx=sm.getContext('2d');sx.fillStyle='#fff';sx.fillRect(0,0,sm.width,sm.height);
  const im=sx.getImageData(0,0,sm.width,sm.height);for(let y=0;y<bh;y++)for(let x=0;x<bw;x++)if(m[(c+y)*W+a+x]){const q=((y+p)*sm.width+x+p)*4;im.data[q]=im.data[q+1]=im.data[q+2]=0}sx.putImageData(im,0,0);
  const k=hg/sm.height,o=document.createElement('canvas');o.width=Math.round(sm.width*k)+40;o.height=Math.round(hg)+40;const ox=o.getContext('2d');ox.fillStyle='#fff';ox.fillRect(0,0,o.width,o.height);ox.drawImage(sm,20,20,Math.round(sm.width*k),Math.round(hg));return{canvas:o,nc:keep.size}}
const killWk=async()=>{for(const key of ['wk','fasWk','expertWk'])if(sc[key]){const k=sc[key];sc[key]=null;try{await Promise.race([k.terminate(),new Promise(r=>setTimeout(r,1000))])}catch{}}sc.wkLang=null};
const scanError=()=>sc.msg?`<div class="c scan-error" role="alert"><b>${T2('Let’s try that row again','این ردیف را دوباره امتحان کنیم')}</b><p>${T2('Your photo is still here. Choose your row again, or go back to change the photo.','عکستان هنوز اینجاست. ردیف خودتان را دوباره انتخاب کنید، یا برای تغییر عکس برگردید.')}</p><details><summary>${T2('Error details','جزئیات خطا')}</summary><p dir="auto">${esc(sc.msg)}</p></details></div>`:'';
V.scan=()=>{if(!S.wps.length)return V.setup();if(importDrafts.pending.has('photo'))return '';if(tc.busy&&tc.readingRoster)return colleagueReadingV();
  if(sc.busy)return`<div class="steps"><span class="on"></span><span class="on"></span><span></span></div><section class="c scan-loading"><div class="scan-progress-head">${foxFill('scan-fox',sc.progress||0)}<div><b>${T2('Reading your schedule','در حال خواندن برنامهٔ شما')}</b></div></div><img class="pv" src="${imageSrc(sc.img)}" alt="${T2('Your roster photo','عکس برنامهٔ شما')}"><div id="pbar" class="pbar" role="progressbar" aria-label="${T2('Reading progress','پیشرفت خواندن')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${sc.progress||0}"><i style="width:${sc.progress||0}%"></i></div><div id="prog" class="mu">${esc(sc.status||T2('Preparing your photo…','عکستان را آماده می‌کنیم…'))}</div>${scanExitV()}</section>`;
  if(sc.align)return alignmentV();
  if(sc.dateCheck)return dateCheckV();
  if(sc.columnPick)return nameColumnV();
  if(sc.photoRowPick)return photoRowV();
  if(sc.pick)return rowPickerV();
  if(sc.cells)return reviewV();
  if(sc.method!=='photo')return scheduleMethodsV();
  const setup=isSettingUp(),J=S.cal==='j',n=jp(Date.now()),y=sc.y||(J?n.y:new Date().getFullYear()),m=sc.m||(J?n.m:new Date().getMonth()+1);
  sc.wp=sc.wp||S.wps[0].id;sc.name=sc.name||S.myname||'';
  const mn=i=>J?JM[i-1]:new Date(2024,i-1,1).toLocaleDateString(loc(),{month:'long'}),inp=cap=>`<input type=file accept="image/*" ${cap?'capture=environment':''} hidden ${cap?'':'multiple'} onchange="scanFile(this.files);this.value=''">`;
  return `${isSettingUp()?setupSteps(2):'<div class="steps"><span class="on"></span><span></span><span></span></div>'}<div class="c scan-form">${sc.failedSource?`<button class="p s" onclick="repairFailedPhoto()">${T2('Straighten this photo','صاف کردن همین عکس')}</button>`:''}<button class="text-button" onclick="sc.method='';render()">${T2('Change input method','انتخاب روش دیگر')}</button><h2>${sc.colleaguesOnly?T2('Add colleague pages','افزودن صفحه‌های همکاران'):T2('Let’s add your schedule','نوبت برنامهٔ شماست')}</h2>${setup&&S.wps.length===1?`<input type="hidden" id="sw" value="${esc(sc.wp)}"><p class="scan-workplace">${bidi(wp(sc.wp).name)}</p>`:`<label class=mu>Workplace</label><select id=sw>${S.wps.map(w=>`<option value="${esc(w.id)}" ${w.id===sc.wp?'selected':''}>${esc(w.name)}</option>`).join('')}</select>`}
<details class="scan-purpose-options"><summary>${sc.colleaguesOnly?T2('Colleague roster','برنامهٔ همکاران'):T2('My roster','برنامهٔ من')}</summary><div class="seg scan-purpose" role="group"><button class="${!sc.colleaguesOnly?'on':''}" onclick="setScanPurpose(false)">${T2('My roster','برنامهٔ من')}</button><button class="${sc.colleaguesOnly?'on':''}" onclick="setScanPurpose(true)">${T2('Colleagues only','فقط برنامهٔ همکاران')}</button></div></details>${sc.colleaguesOnly?``:''}${sc.colleaguesOnly?`<input id=sn type=hidden value="${esc(sc.name)}">`:`${true?`<details class="optional-name"><summary>${sc.name?bidi(sc.name)+' · '+T2('Edit name','ویرایش نام'):T2('Add your name (optional)','افزودن نام شما (اختیاری)')}</summary>`:''}<label class=mu>${T2('Your name (optional)','نام شما (اختیاری)')}</label><input id=sn autocomplete="name" placeholder="${T2('Or choose your row from the photo','یا ردیفتان را از عکس انتخاب کنید')}" value="${esc(sc.name)}"></details>`}<div class=row style="gap:8px"><select id=sm>${[...Array(12)].map((_,i)=>`<option value=${i+1} ${i+1===m?'selected':''}>${mn(i+1)}</option>`).join('')}</select><input id=sy inputmode=numeric dir=ltr value="${PDg(y)}" style="width:100px"></div>
<p class="mu">${T2('Choose a clear photo of the full table and dates.','عکس واضح از تمام جدول و تاریخ‌ها انتخاب کنید.')}</p><div class=row style="gap:8px"><label class=p>${inp(1)}Camera</label><label class="p s">${inp(0)}Gallery</label></div><button class="text-button symbol-help" onclick="sc.wp=$('#sw').value;editWp(sc.wp,true)">${T2('Symbols & shift hours','معنی علامت‌ها و ساعت شیفت‌ها')}</button>${sc.msg?`<p class="scan-error" role="alert">${T2('We couldn’t read this photo. Try a clearer photo with the whole table in view.','این عکس خوانده نشد. یک عکس واضح‌تر از تمام جدول امتحان کنید.')}</p><details><summary>${T2('Error details','جزئیات خطا')}</summary><p>${esc(sc.msg)}</p></details>`:''}</div>`};
function readForm(){sc.wp=$('#sw').value;sc.name=$('#sn').value.trim();sc.m=+$('#sm').value;sc.y=+nrm($('#sy').value);S.myname=sc.name;saveQuietly()}
const turn=(cv,deg)=>{const q=deg%180?[cv.height,cv.width]:[cv.width,cv.height],n=document.createElement('canvas');n.width=q[0];n.height=q[1];const x=n.getContext('2d');x.translate(q[0]/2,q[1]/2);x.rotate(deg*Math.PI/180);x.drawImage(cv,-cv.width/2,-cv.height/2);return n};
const gridOf=(cv,threshold=.3)=>gridScan(cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data,cv.width,cv.height,threshold);
// Straightens the photo by the measured tilt and stores the grid lines (in straightened coordinates).
function setLayout(cv,G){const c=Math.cos(G.th),s=Math.sin(G.th),n=document.createElement('canvas');n.width=G.W2;n.height=G.H2;const x=n.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,n.width,n.height);x.setTransform(c,-s,s,c,G.ox,G.oy);x.drawImage(cv,0,0);sc.cv=n;
  const sm=document.createElement('canvas');sm.width=1200;sm.height=1200*n.height/n.width;sm.getContext('2d').drawImage(n,0,0,sm.width,sm.height);sc.img=sm.toDataURL('image/jpeg',.7);
  sc.dbg=cv.width+'×'+cv.height+' '+(G.th*57.3).toFixed(1)+'° H'+G.hl.length+' V'+G.vl.length;
  const horizontal=G.hl.length>=5?G.hl:(G.hl2||[]),vertical=G.vl.length>=8?G.vl:(G.vl2||[]);
  if(horizontal.length<5||vertical.length<8)throw Error('Table lines not found. Retake the photo flat and fully in view.');
  // Faint grid lines are useful structural evidence too. Prefer strong lines when
  // sufficient, but do not reject a readable table just because the strong pass
  // missed most of its vertical or horizontal rules.
  sc.rawV=removeSplitLines(vertical);const verticalPitch=scanMedian(vertical.slice(1).map((v,i)=>v-vertical[i]));sc.hl=recoverRowLines(horizontal,G.hl2,verticalPitch);sc.vl=extLines(fillGaps(sc.rawV),removeSplitLines(G.vl2))}
const tick=()=>new Promise(r=>setTimeout(r,30));
const usePage=pi=>{const p=sc.pages[pi];Object.assign(sc,{cv:p.cv,img:p.img||sc.img,hl:p.hl,vl:p.vl,dayAt:p.dayAt,nameCol:p.nameCol,dr:p.dr,guess:p.guess,dbg:p.dbg,rawV:p.rawV,nameBounds:p.nameBounds,headerRow:p.headerRow,headerValues:p.headerValues,dayOffset:p.dayOffset,nameLayoutUncertain:p.nameLayoutUncertain,nameLanguage:p.nameLanguage})};
async function readPage(f){const run=scanGeneration;const sourceKey=await scanAwait(importSourceKey(f),run);let img;if(f.getContext)img=f;else try{img=await scanAwait(createImageBitmap(f,{imageOrientation:'from-image'}),run)}catch(e){scanCheck(run);img=await scanAwait(createImageBitmap(f),run)}
  const k=Math.min(1,2400/Math.max(img.width,img.height));let cv=document.createElement('canvas');cv.width=Math.round(img.width*k);cv.height=Math.round(img.height*k);cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);if(!f.getContext)img.close?.();
  scanCheck(run);const source=cv;sc.failedSource=source;sc.img=cv.toDataURL('image/jpeg',.5);const pv=$('.pv');if(pv)pv.src=sc.img;P('Preparing image…',.05);await scanAwait(tick(),run);enhance(cv);
  P('Finding the table…',.2);
  // A ward may have more rows than dates: row count is not an orientation cue.
  let best=null;const preferred=cv.height>cv.width?90:0;
  for(const angle of (f.getContext?[0]:[0,90,180,270])){const rotated=angle?turn(cv,angle):cv,G=await scanGrid(rotated,f.getContext ? .18 : .3,run);scanCheck(run);if(Math.max(G.hl.length,G.hl2?.length||0)<5||Math.max(G.vl.length,G.vl2?.length||0)<8)continue;setLayout(rotated,G);await scanAwait(structure(false),run);scanCheck(run);const candidate={cv:rotated,G,score:sc.headerVotes||0,header:{headerVotes:sc.headerVotes,headerRow:sc.headerRow,headerValues:sc.headerValues,guess:sc.guess,dr:sc.dr,dayOffset:sc.dayOffset}};if(!best||!sc.guess&&best.header.guess||sc.guess===best.header.guess&&(candidate.score>best.score||candidate.score===best.score&&angle===preferred))best=candidate;if(!sc.guess)break}
  if(!best)throw Error('Table lines not found. Retake the photo flat and fully in view.');
  setLayout(best.cv,best.G);await scanAwait(structure(true,best.header),run);scanCheck(run);
  sc.pages.push({sourceKey,source,cv:sc.cv,img:sc.img,hl:sc.hl,vl:sc.vl,dayAt:sc.dayAt,nameCol:sc.nameCol,dr:sc.dr,guess:sc.guess,dbg:sc.dbg,rows:sc.rows,rawV:sc.rawV,nameBounds:sc.nameBounds,headerRow:sc.headerRow,headerValues:sc.headerValues,dayOffset:sc.dayOffset,nameLayoutUncertain:sc.nameLayoutUncertain,nameLanguage:sc.nameLanguage});}
async function scanFile(files,add){files=[...(files||[])];if(!files.length)return;if(sc.busy)cancelPhotoScan();const run=++scanGeneration;await killWk();scanCheck(run);if($('#sw'))readForm();sc.draftCalendar=S.cal;sc.msg='';sc.status='';sc.progress=0;sc.duplicatePage=false;sc.fallbackError='';sc.expertError='';if(glyphModelFailed)glyphModelPromise=null;glyphModelFailed=false;sc.nameWarning='';sc.columnPick=null;sc.photoRowPick=null;sc.continueReadRow=null;sc.cells=null;sc.pick=false;if(!add||!sc.pages){sc.pages=[];sc.ri=-1;sc.img='';await killWk()}
  try{sc.busy=true;render();for(const f of files){await scanAwait(readPage(f),run);scanCheck(run);const page=sc.pages.at(-1);if(page.sourceKey&&sc.pages.slice(0,-1).some(p=>p.sourceKey===page.sourceKey)){sc.pages.pop();sc.duplicatePage=true}}
    sc.rows=sc.pages.flatMap((p,pi)=>p.rows.map(r=>({...r,pi,page:pi+1})));await pickAuto();if(sc.duplicatePage)showChangeFeedback(T2('Repeated pages were included only once.','صفحه‌های تکراری فقط یک بار اضافه شدند.'))}catch(e){if(run!==scanGeneration)return;sc.busy=false;sc.msg='Scan failed: '+e.message+(sc.dbg?' ['+sc.dbg+']':'');await killWk();render()}}
// Date sequences locate the header; geometry proposes a photographed names column.
async function structure(readNames=true,header=null){if(header){Object.assign(sc,header);const offset=sc.dayOffset,direction=sc.dr;sc.dayAt=i=>offset+direction*i}else await locateDateHeader();if(!readNames)return;sc.nameSamples=null;await locateNameColumn();await readNameRows()}
function pickAuto(){sc.busy=false;sc.pick=true;queueImportDrafts();sc.pick=false;const unsure=sc.pages?.findIndex(p=>p.nameLayoutUncertain);if(unsure>=0){sc.busy=false;return openNameColumn(unsure)}if(sc.colleaguesOnly){sc.busy=false;return importColleaguePages()}const sr=sc.rows.map(r=>r.score),b=sr.indexOf(Math.max(...sr)),o=[...sr].sort((x,y)=>y-x);if(sr[b]>=.6&&(o[1]===undefined||o[1]<sr[b]-.2))return readCells(b);sc.busy=false;sc.pick=true;render()}
async function chooseRow(i){if(sc.busy||!sc.rows[i])return;sc.msg='';usePage(sc.rows[i].pi);sc.ri=i;if(sc.guess){sc.continueReadRow=i;sc.busy=false;openDateCheck(sc.rows[i].pi);return}sc.pick=false;sc.busy=true;render();await readCells(i)}
async function readCells(ri,keepConfirmed=false){const run=scanGeneration;const confirmed=new Map(keepConfirmed?(sc.cells||[]).filter(c=>c.confirmed&&Number.isInteger(c.column)).map(c=>[c.column,c]):[]);try{const r=sc.rows[ri];if(!r||!sc.pages?.[r.pi])throw Error('Selected row is no longer available.');usePage(r.pi);sc.ri=ri;const w=S.wps.find(x=>x.id===sc.wp);if(!w)throw Error('Workplace is no longer available.');if(!Number.isInteger(sc.y)||!Number.isInteger(sc.m)||sc.m<1||sc.m>12)throw Error('Check the roster month and year.');const wk=await scanWorker('eng'),V=sc.vl,J=S.cal==='j',b0=J?fromJ(sc.y,sc.m,1):new Date(sc.y,sc.m-1,1),list=[];
  await wk.setParameters({tessedit_char_whitelist:codeTokens(w)});
  for(let i=0;i<V.length-1;i++){const day=sc.dayAt(i);if(day<1||day>31||scanNameOverlap(sc,i))continue;const d=new Date(b0.getFullYear(),b0.getMonth(),b0.getDate()+day-1);if(!(J?jp(d).m===sc.m:d.getMonth()===sc.m-1))continue;list.push({i,day,date:iso(d)})}
  list.sort((a,b)=>a.day-b.day);sc.cells=[];sc.reviewAll=false;sc.reviewFinish=false;sc.reviewEditing=false;sc.reviewPage=0;sc.reviewIndex=0;sc.cellUndo=[];sc.correctionMessage='';
  for(let q=0;q<list.length;q++){const{i,day,date}=list[q];P('Reading cells '+(q+1)+'/'+list.length,.75+.25*q/list.length);const [x0,y0,x1,y1]=cellBounds(V[i],r.y0,V[i+1],r.y1);
    const result=confirmed.get(i)||await scanAwait(recognizeShift(w,wk,x0,y0,x1,y1),run);scanCheck(run);
    sc.cells.push({...result,day,date,column:i})}

  sc.reviewIndex=Math.max(0,sc.cells.findIndex(c=>cState(w,c)!=='ok'));sc.strip=cropC(V[0],r.y0+2,V[V.length-1],r.y1-2,0,56).toDataURL('image/jpeg',.6)}catch(e){if(run!==scanGeneration)return;sc.msg=e.message;sc.cells=null;sc.pick=!!sc.rows?.length;await killWk()}
  sc.busy=false;render();if(sc.cells)window.scrollTo?.({top:0,behavior:'instant'})}
const cState=(w,c)=>c.uncertain&&!c.confirmed?'low':!c.text?'empty':!parse(w,c.text)?'bad':c.c<80?'low':'ok';
const setCell=(i,v,advance=false)=>{const c=sc.cells?.[i];if(!c)return;(sc.cellUndo||=[]).push({i,cell:{...c}});c.text=canonicalShift(wp(sc.wp),v);c.c=100;c.confirmed=true;c.uncertain=false;sc.correctionMessage=T2('Day '+c.day+' · '+(c.text||'left unclear'),'روز '+c.day+' · '+(c.text||'نامشخص ماند'));if(advance){sc.reviewEditing=false;sc.reviewFinish=false;const pending=scanPendingIndices().filter(n=>n!==i);sc.reviewIndex=pending.find(n=>n>i)??pending[0]??i}refreshScanReview()};
async function doImport(all){if(sc.busy||tc.busy||changeSaving||!sc.cells)return;const w=S.wps.find(x=>x.id===sc.wp);if(!w)return;const L=sc.cells.filter(c=>c.text);
  const bad=L.filter(c=>!parse(w,c.text)).length,unsure=sc.cells.filter(c=>cState(w,c)!=='ok').length;
  if(bad)return alert(T2(bad+' unknown codes. Fix them first.',bad+' علامت ناشناخته است. ابتدا آن‌ها را اصلاح کنید.'));
  if(sc.guess){openDateCheck(sc.rows[sc.ri]?.pi||0);return;}
  if(all){const unchecked=sc.pages.findIndex(p=>p.guess);if(unchecked>=0){sc.continueImportAll=true;openDateCheck(unchecked);return}}

  const sources=(sc.pages||[]).map(p=>p.sourceKey),datesForImport=all?scanImportDates():sc.cells.map(c=>c.date).sort(),mode=getRosterImportMode('scan',w.id,datesForImport,{self:true,others:all,sources,payload:JSON.stringify([sc.ri,sc.cells.map(c=>[c.date,c.text,c.confirmed])])});if(!mode)return;
  if(unsure&&!confirm(T2(`Save now with ${unsure} cells pending? You can review them from the digital roster.`,`${unsure} خانه برای بررسی بعدی می‌ماند. برنامه ثبت شود؟ بعداً از برنامهٔ دیجیتال اصلاحشان می‌کنید.`)))return;
  const change=beginChange('Roster import','برنامهٔ شیفت‌ها',['wps','shifts','mates','rosterDays','rosterPeriods','onboarding','ocrMemory','myname','rosterImports']);change.importKind='photo';S.myname=sc.name;const row=sc.rows[sc.ri];if(sc.nameConfirmed)rememberExample('names',w.id,row.nameFeature,row.rawName||row.nm,sc.name,row.img);
  sc.cells.filter(c=>c.confirmed&&c.text&&parse(w,c.text)).forEach(c=>rememberExample('glyphs',w.id,c.feature,c.raw,c.text,c.img));
  const dates=sc.cells.map(c=>c.date).sort();if(dates.length){S.rosterPeriods=S.rosterPeriods||[];let start=dates[0],end=dates.at(-1);const overlapping=S.rosterPeriods.filter(p=>p.wp===w.id&&p.start<=end&&p.end>=start);for(const p of overlapping){start=start<p.start?start:p.start;end=end>p.end?end:p.end}S.rosterPeriods=S.rosterPeriods.filter(p=>!overlapping.includes(p));S.rosterPeriods.push({wp:w.id,start,end})}
  S.rosterDays=S.rosterDays||{};sc.cells.forEach(c=>S.rosterDays[w.id+'|'+c.date]=!sc.guess&&!['low','bad'].includes(cState(w,c))&&!!c.text);
  L.forEach((c,n)=>{const cs=parse(w,c.text);S.shifts=S.shifts.filter(h=>!(h.wp===w.id&&h.date===c.date));
    S.shifts.push({id:'s'+Date.now()+n,wp:w.id,date:c.date,text:c.text,review:sc.guess||cState(w,c)==='low',label:cs.map(x=>x.label).join(' + '),segs:makeSegs(c.date,cs),scan:cState(w,c)==='low'?scanEvidence(c):undefined})});
  sc.cells.filter(c=>!c.text).forEach((c,n)=>{S.shifts=S.shifts.filter(h=>!(h.wp===w.id&&h.date===c.date));S.shifts.push({id:'scan-unknown-'+Date.now()+'-'+n,wp:w.id,date:c.date,text:'',label:'',segs:[],review:true,scan:scanEvidence(c)})});finishSetup(w.id);normalizeSavedOff();if(all)return readAll({change,mode});recordRosterImport('photo',w.id,datesForImport,sources);if(!await commitChange(change))return;sc.cells=null;await killWk();finishRosterImport('photo',w.id,dates)}

