const fs=require('fs'),path=require('path');
const CK_DIR=path.join(__dirname,'..','node_modules','canvaskit-wasm','bin');
// Usage: node scripts/generate-store-screenshots.js <rawDir> <outDir>
// rawDir holds raw_<name>.png phone captures (1080x2400, e.g. adb exec-out screencap -p).
// Output PNGs carry an alpha channel; Play wants 24-bit PNG, so flatten afterwards, e.g.
//   for f in out/*.png; do sips -s format jpeg $f --out /tmp/t.jpg && sips -s format png /tmp/t.jpg --out $f; done
const S=process.argv[2];
const OUT=process.argv[3]; fs.mkdirSync(OUT,{recursive:true});
const shots=[
 ['camera','Address, GPS & time on every photo','Live stamp before you press the shutter'],
 ['viewerA','Clean, professional stamp','No app logo or watermark branding'],
 ['detailsA','Tamper-evident evidence','SHA-256 fingerprint and hash-chained audit log'],
 ['gallery','Find any photo in seconds','Search by place, project, note or Evidence ID'],
 ['manual','Stamp photos you already have','Clearly labelled “Manual”, never mixed with live captures'],
 ['settings','You choose what is printed','Name, department, coordinates, accuracy and more'],
];
require(path.join(CK_DIR,'canvaskit.js'))({locateFile:f=>path.join(CK_DIR,f)}).then(CK=>{
 const col=(h,a=1)=>{const n=parseInt(h.slice(1),16);return CK.Color(n>>16&255,n>>8&255,n&255,a)};
 const bold=CK.Typeface.MakeTypefaceFromData(fs.readFileSync('/System/Library/Fonts/Supplemental/Arial Bold.ttf'));
 const reg=CK.Typeface.MakeTypefaceFromData(fs.readFileSync('/System/Library/Fonts/Supplemental/Arial.ttf'));
 const W=1080,H=1920,CROP=66;
 const width=(font,t)=>font.getGlyphWidths(font.getGlyphIDs(t)).reduce((a,b)=>a+b,0);
 function wrap(font,t,max){const out=[];let line='';for(const w of t.split(' ')){const tr=line?line+' '+w:w;if(width(font,tr)>max&&line){out.push(line);line=w}else line=tr}out.push(line);return out}
 function centered(cv,font,paint,t,y){cv.drawText(t,(W-width(font,t))/2,y,paint,font)}
 shots.forEach(([name,head,sub],i)=>{
  const surf=CK.MakeSurface(W,H),cv=surf.getCanvas();
  const bg=new CK.Paint();bg.setShader(CK.Shader.MakeLinearGradient([0,0],[0,H],[col('#12234A'),col('#060C1A')],null,CK.TileMode.Clamp));
  cv.drawRect(CK.XYWHRect(0,0,W,H),bg);
  const glow=new CK.Paint();glow.setShader(CK.Shader.MakeRadialGradient([W/2,H*0.62],W*0.75,[col('#1ED6C8',0.18),col('#1ED6C8',0)],null,CK.TileMode.Clamp));
  cv.drawRect(CK.XYWHRect(0,0,W,H),glow);
  const hf=new CK.Font(bold,68),sf=new CK.Font(reg,36);
  const white=new CK.Paint();white.setColor(col('#FFFFFF'));white.setAntiAlias(true);
  const teal=new CK.Paint();teal.setColor(col('#7FE9E0'));teal.setAntiAlias(true);
  let y=150; for(const l of wrap(hf,head,960)){centered(cv,hf,white,l,y);y+=80}
  y+=-10; for(const l of wrap(sf,sub,940)){centered(cv,sf,teal,l,y);y+=46}
  const img=CK.MakeImageFromEncoded(fs.readFileSync(`${S}/raw_${name}.png`));
  const sw=img.width(),sh=img.height()-CROP;
  const top=Math.max(y+30,330),ph=H-top-60,pw=ph*sw/sh,px=(W-pw)/2;
  const rr=CK.RRectXY(CK.XYWHRect(px,top,pw,ph),44,44);
  const frame=new CK.Paint();frame.setColor(col('#1C2C52'));frame.setAntiAlias(true);
  const shadow=new CK.Paint();shadow.setColor(col('#000000',0.45));shadow.setMaskFilter(CK.MaskFilter.MakeBlur(CK.BlurStyle.Normal,24,true));
  cv.drawRRect(CK.RRectXY(CK.XYWHRect(px-12,top-12+16,pw+24,ph+24),54,54),shadow);
  cv.drawRRect(CK.RRectXY(CK.XYWHRect(px-12,top-12,pw+24,ph+24),54,54),frame);
  cv.save();cv.clipRRect(rr,CK.ClipOp.Intersect,true);
  const p=new CK.Paint();p.setAntiAlias(true);
  cv.drawImageRectOptions(img,CK.XYWHRect(0,CROP,sw,sh),CK.XYWHRect(px,top,pw,ph),CK.FilterMode.Linear,CK.MipmapMode.Linear,p);
  cv.restore();
  const snap=surf.makeImageSnapshot();
  const fn=`${String(i+1).padStart(2,'0')}-${name.replace(/A$/,'')}.png`;
  fs.writeFileSync(path.join(OUT,fn),Buffer.from(snap.encodeToBytes()));console.log('wrote',fn);
 });
});
