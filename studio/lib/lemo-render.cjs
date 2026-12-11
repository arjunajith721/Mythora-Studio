// Render a Mythora story as a Lemo-Opuscar film (NOT CharAI).
// Every scene gets its OWN set-piece (palace / forest / mountain / ocean /
// battle / temple / village), moving paper-cut characters with lip-sync,
// a per-scene camera move, particles and a crossfade transition. Renders
// via $LIB/core/render/video.mjs, then muxes narration with ffmpeg.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');

const STUDIO = path.resolve(__dirname, '..');
const ENGINE = path.resolve(STUDIO, '..');
const FONT_SRC = path.join(STUDIO, 'output', 'lemo', 'fonts', 'NotoSansMalayalam.ttf');

function libDir() {
  const cands = [process.env.LEMO_OPUSCAR_HOME, path.join(ENGINE, 'vendor', 'lemo-opuscar'), path.join(os.homedir(), 'lemo-opuscar')].filter(Boolean);
  for (const p of cands) { try { if (fs.existsSync(path.join(p, 'core', 'render', 'video.mjs'))) return p; } catch (e) { /* */ } }
  return null;
}
function chrome() {
  const cands = [process.env.PLAYWRIGHT_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].filter(Boolean);
  for (const p of cands) { try { if (fs.existsSync(p)) return p; } catch (e) { /* */ } }
  return '';
}
function run(cmd, args, env) {
  return new Promise((resolve, reject) => {
    const c = spawn(cmd, args, { env: { ...process.env, ...(env || {}) }, windowsHide: true });
    let out = '', err = '';
    c.stdout.on('data', d => { out += d; });
    c.stderr.on('data', d => { err += d; });
    c.on('error', reject);
    c.on('exit', code => code === 0 ? resolve(out + err) : reject(new Error(`${cmd} exited ${code}: ${(err || out).slice(-1500)}`)));
  });
}
function styleSlug(s) { const v = String(s || '').trim(); return /^[a-z0-9-]+$/i.test(v) ? v : 'paper-lantern'; }

// ---- scene kind + cast detection (Node side, deterministic) ----
const KIND_RULES = [
  ['newseed', /new seed|പുതിയ വിത്ത്|മറ്റൊരു വിത്ത്|another.*seed/i],
  ['gianttree', /giant tree|magnificent tree|big tree|വലിയ മര|മഹാ.*മര|തണലേക|കാവൽക്കാരൻ/i],
  ['seasons', /season|years pass|കാലങ്ങൾ കടന്നു|young tree|വളർന്നു|growing stronger/i],
  ['sprout', /struggle|പുറത്തുവന്നു|emerges|plant.*wind|wind.*plant|shoot/i],
  ['underground', /underground|മണ്ണിനടിയിൽ|inside the soil|under the soil|root.*grow|വേരുകൾ/i],
  ['rainpatch', /rain|cloud|മഴ|lonely|journey|യാത്ര|empty.*earth|പരീക്ഷ/i],
  ['seedsoil', /seed.*soil|soil.*seed|വിത്ത്|seed/i],
  ['cell', /കോശ|cell/i],
  ['pancreas', /പാൻക്രിയാസ്|pancreas|ഇൻസുലിൻ|insulin/i],
  ['blood', /രക്ത|blood|ഗ്ലൂക്കോസ|glucose/i],
  ['intestine', /ചെറുകുടല|intestine|ആഗിരണ|absorb/i],
  ['stomach', /ആമാശയ|അന്നനാള|stomach|esophag|ദഹന/i],
  ['body', /കൊക്കക്കോള|coca|കുടിച്ച|drink|ഗ്ലാസ്|glass/i],
  ['battle', /യുദ്ധം|battle|war\b|രാവണ|ravana|അമ്പ്|arrow|ധനുസ്സ്|bow\b|മഹിഷി|mahishi|അസുര|demon/i],
  ['ocean', /കടൽ|സമുദ്രം|പാലം|ലങ്ക|ocean|sea\b|bridge|lanka|കടലിൽ/i],
  ['palace', /അയോധ്യ|കൊട്ടാരം|palace|kingdom|രാജ്യം|സിംഹാസന|throne|വിവാഹ|wedding|മാരി/i],
  ['temple', /ക്ഷേത്രം|temple|ആലയം|ഗോപുരം|ശബരിമല|sabarimala|പമ്പ|pampa/i],
  ['mountain', /മല|mountain|hill|ഗോവർധന|govardhan|കുന്ന്/i],
  ['forest', /വനം|കാട്|forest|വനവാസ|vanavas|ആശ്രമം/i],
  ['village', /ഗ്രാമം|village|വീട്|വൃന്ദാവന|house|home\b|butter|വെണ്ണ/i],
];
const PROGRESSION = ['village', 'palace', 'forest', 'mountain', 'ocean', 'battle', 'temple', 'palace'];
function detectKind(text, setting, idx, total) {
  const hay = ((setting || '') + ' ' + (text || '')).toLowerCase();
  if (total > 3 && idx === total - 1 && /ശരീര|body|zoom/i.test(hay)) return 'zoomout';
  for (const [kind, re] of KIND_RULES) if (re.test(hay)) return kind;
  const frac = total > 1 ? idx / (total - 1) : 0;
  if (frac < 0.18) return 'village';
  if (frac < 0.38) return 'palace';
  if (frac < 0.58) return 'forest';
  if (frac < 0.78) return 'mountain';
  if (frac < 0.92) return 'battle';
  return 'palace';
}
function detectCast(allText) {
  const t = String(allText || '').toLowerCase();
  const cast = [];
  const has = (re) => re.test(t);
  if (has(/ayyappa|അയ്യപ്പ|ശാസ്താവ്|ധർമ്മശാസ്താവ്|മണികണ്ഠ|manikandan|swamy ayyappa|സ്വാമി അയ്യപ്പ/i)) cast.push({ type: 'hero', sub: 'ayyappa' });
  if (has(/krishna|കൃഷ്ണ|കണ്ണൻ|കണ്ണാ|ഉണ്ണിക്കണ്ണൻ|ഗോവിന്ദൻ/i)) cast.push({ type: 'hero', sub: 'krishna' });
  if (has(/rama|രാമ(ൻ|നും)?\b|രാമൻ/)) cast.push({ type: 'hero', sub: 'rama' });
  if (has(/lakshmana|ലക്ഷ്മണ/)) cast.push({ type: 'hero', sub: 'lakshmana' });
  if (has(/sita|സീത|gopi|ഗോപി|durga|kali|ലക്ഷ്മി|ganga/)) cast.push({ type: 'female', sub: 'sita' });
  if (has(/hanuman|ഹനുമാൻ|ഹനുമാനൻ/)) cast.push({ type: 'monkey', sub: 'hanuman' });
  if (has(/ravana|രാവണൻ|രാവണനെ/)) cast.push({ type: 'villain', sub: 'ravana' });
  if (has(/shiva|ശിവൻ|ശിവധനുസ്സ്/)) cast.push({ type: 'hero', sub: 'shiva' });
  if (has(/\bhouse\b|വീട്|വീടും|home\b/)) cast.push({ type: 'house', sub: 'house' });
  if (!cast.length) cast.push({ type: 'hero', sub: 'hero' }, { type: 'female', sub: 'sita' });
  return cast.slice(0, 4);
}
function speakerType(who) {
  const w = String(who || '').toLowerCase();
  if (['gopi', 'sita', 'durga', 'kali', 'lakshmi', 'ganga'].includes(w)) return 'female';
  if (w === 'hanuman') return 'monkey';
  if (w === 'ravana') return 'villain';
  if (w === 'house' || w === 'home') return 'house';
  if (w === 'narrator') return 'hero';
  return 'hero';
}

const PAGE_HTML = '<!doctype html><html><head><meta charset="utf-8"><style>'
  + "@font-face{font-family:'NotoMalayalam';src:url('fonts/NotoSansMalayalam.ttf') format('truetype');font-weight:100 900;font-display:block}"
  + 'html,body{margin:0;height:100%;background:#000;overflow:hidden}canvas{display:block;width:100vw;height:100vh}</style></head>'
  + '<body><canvas id="cv"></canvas><script src="app.js"></script></body></html>';

// Client renderer. NOTE: no backticks / no ${} inside this string.
const CLIENT = String.raw`
var W=D.width,H=D.height,cv=document.getElementById('cv'),x=cv.getContext('2d');
cv.width=W;cv.height=H;window.DUR=D.dur;document.documentElement.lang=D.lang;
var OFF='#fdf6e8',INK='#0b0a14',GOLD='#ffd27a',WARM='#ffc46a';
var STYLE=(D&&D.style)||'paper-lantern';
function clamp(v,a,b){return v<a?a:v>b?b:v;}
function ease(u){u=clamp(u,0,1);return u*u*(3-2*u);}
function lerp(a,b,u){return a+(b-a)*u;}
function RNG(seed){var s=(seed*2654435761)>>>0;return function(){s=(s*1664525+1013904223)>>>0;return s/4294967296;};}
var PAL={
 palace:{top:'#3b1d4d',bot:'#e8a35c',far:'#7a4a8a',mid:'#4a2f6a',ground:'#241332',accent:'#ffd27a',sun:'#ffdf9e'},
 forest:{top:'#0c2a1a',bot:'#2f6a3a',far:'#4e8a5a',mid:'#2f5a3a',ground:'#12281a',accent:'#ffb862',sun:'#fff3b0'},
 mountain:{top:'#101d3a',bot:'#6a86c2',far:'#8aa8d8',mid:'#3f5a92',ground:'#1c2a4a',accent:'#ffb862',sun:'#ffffff'},
 ocean:{top:'#0a2a4a',bot:'#3a86a8',far:'#6ab0c8',mid:'#2a6a8a',ground:'#14425e',accent:'#ffd080',sun:'#ffe9a8'},
 battle:{top:'#2a1410',bot:'#8a4a30',far:'#6a3020',mid:'#3a1a10',ground:'#1e0e08',accent:'#ff9a4a',sun:'#ffb35c'},
 temple:{top:'#241a3a',bot:'#b88a4a',far:'#8a5aa0',mid:'#4a2f6a',ground:'#2a1a3a',accent:'#ffb862',sun:'#ffdf9e'},
 village:{top:'#0a1330',bot:'#2a3a6a',far:'#6a86c2',mid:'#3f5a92',ground:'#0e1532',accent:'#ffb862',sun:'#e8eef5'},
 body:{top:'#04202e',bot:'#0d4a63',far:'#57a7bd',mid:'#c99a7f',ground:'#072a38',accent:'#ffb35c',sun:'#cfeef7'},
 stomach:{top:'#2a0a14',bot:'#7a2438',far:'#c96a7a',mid:'#e08a9a',ground:'#2a0a12',accent:'#ffd27a',sun:'#ffd9e0'},
 intestine:{top:'#12242e',bot:'#3a6a7a',far:'#7ab0bd',mid:'#e0a08a',ground:'#0e1e28',accent:'#ffe27a',sun:'#e8f7ff'},
 blood:{top:'#1c0206',bot:'#6e0a18',far:'#a83240',mid:'#7a1424',ground:'#160204',accent:'#ffd27a',sun:'#ffb3b3'},
 pancreas:{top:'#1a1026',bot:'#5a2a6e',far:'#9a6ab8',mid:'#e0b8c8',ground:'#140a1e',accent:'#8ef2ff',sun:'#f2d8ff'},
 cell:{top:'#06202e',bot:'#14606e',far:'#4aa0b8',mid:'#8ad0c8',ground:'#07262e',accent:'#ffe27a',sun:'#d8fff2'},
 zoomout:{top:'#04202e',bot:'#0d4a63',far:'#57a7bd',mid:'#c99a7f',ground:'#072a38',accent:'#ffb35c',sun:'#cfeef7'}
};
function sceneAt(t){for(var i=D.scenes.length-1;i>=0;i--){if(t>=D.scenes[i].start)return i;}return 0;}
function cueAt(t){for(var i=0;i<D.scenes.length;i++){var s=D.scenes[i];if(t>=s.start&&t<s.end)return s;}return null;}
function ridge(x0,yB,amp,seed,color){var r=RNG(seed);x.fillStyle=color;x.beginPath();x.moveTo(x0,yB);var n=9;for(var i=1;i<=n;i++){var px=x0+(W+80)*i/n;var py=yB-amp*(0.35+r()*0.65);x.lineTo(px,py);}x.lineTo(x0+W+80,yB);x.closePath();x.fill();}
function ellipse(cx,cy,rx,ry){x.beginPath();x.ellipse(cx,cy,rx,ry,0,0,7);x.fill();}
function roundRect(c,x0,y0,w,h,r){c.beginPath();c.moveTo(x0+r,y0);c.arcTo(x0+w,y0,x0+w,y0+h,r);c.arcTo(x0+w,y0+h,x0,y0+h,r);c.arcTo(x0,y0+h,x0,y0,r);c.arcTo(x0,y0,x0+w,y0,r);c.closePath();}
function poly(pts){x.beginPath();x.moveTo(pts[0][0],pts[0][1]);for(var i=1;i<pts.length;i++)x.lineTo(pts[i][0],pts[i][1]);x.closePath();x.fill();}
function flag(fx,fy,size,color,t,ph){x.fillStyle=color;x.beginPath();x.moveTo(fx,fy);var w=size*(1+0.22*Math.sin(t*5.5+ph));x.quadraticCurveTo(fx+w*0.5,fy-size*0.28+Math.sin(t*6+ph)*size*0.14,fx+w,fy-size*0.1+Math.sin(t*7+ph)*size*0.06);x.quadraticCurveTo(fx+w*0.5,fy+size*0.14,fx,fy+size*0.12);x.closePath();x.fill();}
function drawPalace(hor,t,seed,pal){var r=RNG(seed);var bw=W*0.34,bx=W*0.33,by=hor-H*0.20;
 x.fillStyle=pal.mid;x.fillRect(bx,by,bw,H*0.20);
 x.beginPath();x.arc(bx+bw/2,by,bw*0.22,Math.PI,0);x.fill();
 x.fillRect(bx+bw*0.44,by-bw*0.30,bw*0.12,bw*0.30);
 x.fillStyle=pal.accent;for(var i=0;i<12;i++){var wx=bx+bw*0.08+(i%4)*bw*0.24,wy=by+H*0.045+Math.floor(i/4)*H*0.05;if(r()>0.25){x.globalAlpha=0.75+0.25*Math.sin(t*3+i);x.fillRect(wx,wy,bw*0.11,H*0.032);x.globalAlpha=1;}}
 x.fillStyle=pal.ground;x.fillRect(bx-bw*0.12,hor-H*0.012,bw*1.24,H*0.012);
 x.strokeStyle=INK;x.lineWidth=Math.max(2,W*0.004);x.beginPath();x.moveTo(bx+bw/2,by-bw*0.44);x.lineTo(bx+bw/2,by-bw*0.30);x.stroke();
 flag(bx+bw/2,by-bw*0.44,W*0.045,'#e0454f',t,0);
 var tx=W*0.22;x.fillStyle=pal.mid;x.fillRect(tx,by+H*0.02,W*0.05,H*0.18);x.beginPath();x.arc(tx+W*0.025,by+H*0.02,W*0.035,Math.PI,0);x.fill();
 x.fillStyle=pal.mid;x.fillRect(W*0.73,by+H*0.02,W*0.05,H*0.18);x.beginPath();x.arc(W*0.755,by+H*0.02,W*0.035,Math.PI,0);x.fill();}
function tree(tx,ty,th,color,seed){var r=RNG(seed);var sway=Math.sin(GT*1.6+seed)*th*0.035;x.fillStyle='#2a1c12';x.fillRect(tx-th*0.03,ty-th*0.45,th*0.06,th*0.45);x.fillStyle=color;for(var i=0;i<5;i++){ellipse(tx+sway+(r()-0.5)*th*0.5,ty-th*0.55-r()*th*0.35,th*0.22,th*0.16);}}
function drawForest(hor,t,seed,pal){var r=RNG(seed);x.fillStyle=pal.ground;x.beginPath();x.moveTo(W*0.40,hor);x.lineTo(W*0.60,hor);x.lineTo(W*0.78,H);x.lineTo(W*0.22,H);x.closePath();x.fill();
 for(var i=0;i<7;i++){var tx=W*(0.06+r()*0.88);if(tx>W*0.38&&tx<W*0.62)continue;tree(tx,hor+2,H*(0.20+r()*0.14),pal.mid,seed+i*13);}
 tree(W*0.10,hor+2,H*0.34,pal.mid,seed+99);tree(W*0.90,hor+2,H*0.34,pal.mid,seed+101);}
function drawMountain(hor,t,seed,pal,u){var lift=ease(clamp(u*1.4,0,1))*H*0.045;var peakY=H*0.24-lift;
 poly([[-40,hor],[W*0.18,H*0.52],[W*0.38,peakY+ (H*0.10)],[W*0.50,peakY],[W*0.68,H*0.50],[W*0.85,H*0.58],[W+40,hor]]);
 x.fillStyle=pal.accent;x.beginPath();x.arc(W*0.50,peakY-4,W*0.018,0,7);x.fill();
 x.fillStyle='rgba(255,255,255,0.85)';poly([[W*0.50,peakY],[W*0.44,peakY+H*0.045],[W*0.56,peakY+H*0.045]]);
 poly([[-40,H],[W+40,H],[W+40,hor+H*0.02],[-40,hor+H*0.02]]);}
function drawOcean(hor,t,seed,pal){x.fillStyle=pal.ground;x.fillRect(-40,hor,W+80,H-hor+40);
 x.strokeStyle='rgba(255,255,255,0.5)';x.lineWidth=Math.max(2,W*0.003);
 for(var rI=0;rI<4;rI++){var yy=hor+H*0.05+rI*H*0.055;x.beginPath();for(var px=-40;px<=W+40;px+=W*0.04){var yv=yy+Math.sin(px*0.012+t*3.4+rI)*H*0.016;if(px===-40)x.moveTo(px,yv);else x.lineTo(px,yv);}x.stroke();}
 var bx0=W*0.16,bx1=W*0.84,by=hor-H*0.02;x.fillStyle='#8a7a66';
 for(var i=0;i<=14;i++){var f=i/14;var ax=lerp(bx0,bx1,f);var ay=by-Math.sin(f*Math.PI)*H*0.075;x.save();x.translate(ax,ay);x.rotate((f-0.5)*0.7);x.fillRect(-W*0.028,-H*0.016,W*0.056,H*0.032);x.restore();}
 x.fillStyle='#5a4a3a';x.beginPath();x.moveTo(W*0.82,hor);x.lineTo(W*0.88,hor-H*0.16);x.lineTo(W*0.97,hor);x.closePath();x.fill();
 x.fillStyle=pal.accent;x.fillRect(W*0.895,hor-H*0.19,W*0.018,H*0.045);}
function drawBattle(hor,t,seed,pal){var r=RNG(seed);x.strokeStyle='#0a0705';x.lineWidth=Math.max(2,W*0.004);
 for(var i=0;i<5;i++){var sx=W*(0.15+r()*0.7),sy=hor+H*0.03+r()*H*0.08;x.beginPath();x.moveTo(sx,sy);x.lineTo(sx+W*0.05,sy+H*0.06);x.stroke();}
 x.fillStyle='#140b06';x.beginPath();x.arc(W*0.30,hor+H*0.05,W*0.035,0,7);x.fill();
 x.strokeStyle='#140b06';for(var s2=0;s2<6;s2++){var a=s2*Math.PI/3;x.beginPath();x.moveTo(W*0.30,hor+H*0.05);x.lineTo(W*0.30+Math.cos(a)*W*0.035,hor+H*0.05+Math.sin(a)*W*0.035);x.stroke();}
 x.fillStyle='#2a1a10';x.fillRect(W*0.08,hor-H*0.14,W*0.012,H*0.17);flag(W*0.092,hor-H*0.14,W*0.07,'#e0454f',t,1);
 x.fillStyle='#2a1a10';x.fillRect(W*0.90,hor-H*0.14,W*0.012,H*0.17);flag(W*0.912,hor-H*0.14,W*0.07,'#3a6ac8',t,2.4);}
function drawTemple(hor,t,seed,pal){var r=RNG(seed);var cx=W*0.5;var cols=5;x.fillStyle=pal.mid;
 for(var i=0;i<cols;i++){var w=W*(0.42-i*0.07);var y=hor-H*0.045-i*H*0.052;x.fillRect(cx-w/2,y,w,H*0.052);}
 x.beginPath();x.moveTo(cx-W*0.03,hor-H*0.045-cols*H*0.052);x.lineTo(cx,hor-H*0.045-cols*H*0.052-H*0.05);x.lineTo(cx+W*0.03,hor-H*0.045-cols*H*0.052);x.closePath();x.fill();
 x.fillStyle=pal.ground;x.fillRect(cx-W*0.04,hor-H*0.028,W*0.08,H*0.028);
 x.fillStyle=pal.accent;for(var j=0;j<8;j++){var lx=W*(0.24+ (j%4)*W*0.17/W)+ (j>3?W*0.0:0);var ly=hor-H*0.02-Math.floor(j/4)*H*0.03;x.globalAlpha=0.7+0.3*Math.sin(t*4+j*1.7);ellipse((0.24+ (j%4)*0.17)*W,ly,W*0.008,W*0.008);x.globalAlpha=1;}
 x.fillStyle=pal.mid;x.fillRect(W*0.14,hor-H*0.18,W*0.035,H*0.18);x.fillRect(W*0.825,hor-H*0.18,W*0.035,H*0.18);}
function drawVillage(hor,t,seed,pal){var r=RNG(seed);var n=5;
 for(var i=0;i<n;i++){var hx=W*0.07+i*W*0.18; var hw=W*0.13,hh=H*0.085;
  x.fillStyle='#1a2448';x.fillRect(hx,hor-hh,hw,hh);
  x.beginPath();x.moveTo(hx-hw*0.12,hor-hh);x.lineTo(hx+hw/2,hor-hh-H*0.045);x.lineTo(hx+hw*1.12,hor-hh);x.closePath();x.fill();
  if(r()>0.3){x.globalAlpha=0.8+0.2*Math.sin(t*3+i*2);x.fillStyle=WARM;x.fillRect(hx+hw*0.36,hor-hh+H*0.028,hw*0.26,hh*0.42);x.globalAlpha=1;x.fillStyle='#1a2448';}}
 tree(W*0.88,hor+2,H*0.26,pal.mid,seed+77);}
function limb(x0,y0,ang,len,w2,col){x.strokeStyle=col;x.lineWidth=w2;x.lineCap='round';x.beginPath();x.moveTo(x0,y0);x.lineTo(x0+Math.cos(ang)*len,y0+Math.sin(ang)*len);x.stroke();}
var GT=0;
function drawCharacter(ch,cx,gy,h,active,t,seed,moving){
 var bob=Math.sin(t*2.1+seed)*h*0.008;var y=gy+bob;var skin='#e8b48f';var talk=active?(0.5+0.5*Math.abs(Math.sin(t*13))):0;
 var sw=moving?Math.sin(t*9+seed)*0.55:0;
 x.save();x.translate(cx,y);
 if(ch.type!=='house')x.rotate(Math.sin(t*2+seed)*0.035+(moving?Math.sin(t*9+seed)*0.02:0));
 x.fillStyle='rgba(0,0,0,0.35)';ellipse(0,4,h*0.34,h*0.07);
 if(moving&&ch.type!=='house'){x.fillStyle='#241408';ellipse(-h*0.08+Math.sin(t*9+seed)*h*0.06,3,h*0.075,h*0.03);ellipse(h*0.08-Math.sin(t*9+seed)*h*0.06,3,h*0.075,h*0.03);}
 if(ch.type==='house'){
   var bw2=h*0.72,bh=h*0.62;x.fillStyle='#7a4a2a';x.fillRect(-bw2/2,-bh,bw2,bh);
   x.fillStyle='#a83a32';poly([[-bw2*0.62,-bh],[0,-bh-h*0.30],[bw2*0.62,-bh]]);
   x.fillStyle='#2a1c12';x.fillRect(bw2*0.28,-bh-h*0.26,bw2*0.16,h*0.24);
   x.fillStyle='rgba(230,230,240,0.8)';for(var i=0;i<3;i++){var sp=((t*0.25+i*0.33)%1);ellipse(bw2*0.36,-bh-h*0.30-sp*h*0.22,h*0.055*(1+sp),h*0.045*(1+sp));}
   x.fillStyle=WARM;x.fillRect(-bw2*0.34,-bh+h*0.12,bw2*0.20,bh*0.26);x.fillRect(bw2*0.14,-bh+h*0.12,bw2*0.20,bh*0.26);
   var mh=2+talk*h*0.07;x.fillStyle='#1a0f08';ellipse(0,-bh*0.28,bw2*0.14,mh);
   x.fillStyle=INK;ellipse(-bw2*0.18,-bh*0.62,h*0.028,h*0.028);ellipse(bw2*0.18,-bh*0.62,h*0.028,h*0.028);
   limb(-bw2/2,-bh*0.55,2.6,h*0.3,h*0.05,'#5a3620');limb(bw2/2,-bh*0.55,active?Math.sin(t*5)*0.9-0.4:0.5,h*0.3,h*0.05,'#5a3620');
 } else if(ch.type==='monkey'){
   x.strokeStyle='#6a4a2a';x.lineWidth=h*0.045;x.lineCap='round';x.beginPath();x.moveTo(h*0.10,-h*0.34);x.quadraticCurveTo(h*0.52,-h*0.55+Math.sin(t*3+seed)*h*0.05,h*0.44,-h*0.18);x.stroke();
   x.fillStyle='#6a4a2a';ellipse(0,-h*0.36,h*0.20,h*0.30);
   x.fillStyle='#c8a878';ellipse(0,-h*0.30,h*0.13,h*0.20);
   x.fillStyle='#6a4a2a';ellipse(-h*0.19,-h*0.72,h*0.09,h*0.09);ellipse(h*0.19,-h*0.72,h*0.09,h*0.09);
   x.fillStyle='#c8a878';ellipse(0,-h*0.72,h*0.17,h*0.16);
   x.fillStyle=INK;ellipse(-h*0.06,-h*0.74,h*0.022,h*0.030);ellipse(h*0.06,-h*0.74,h*0.022,h*0.030);
   x.fillStyle='#3a2410';ellipse(0,-h*0.62,h*0.035,2+talk*h*0.045);
   limb(-h*0.06,-h*0.48,active?2.2+Math.sin(t*5)*0.3:2.6,h*0.26,h*0.055,'#6a4a2a');
   limb(h*0.06,-h*0.48,active?-0.9+Math.sin(t*4)*0.3:0.6,h*0.26,h*0.055,'#6a4a2a');
 } else if(ch.type==='villain'){
   var robe='#241433';x.fillStyle=robe;poly([[-h*0.24,0],[-h*0.16,-h*0.62],[h*0.16,-h*0.62],[h*0.24,0]]);
   x.fillStyle='#3a2452';ellipse(-h*0.15,-h*0.78,h*0.10,h*0.11);ellipse(h*0.15,-h*0.78,h*0.10,h*0.11);ellipse(0,-h*0.82,h*0.14,h*0.15);
   x.fillStyle=GOLD;for(var i2=-1;i2<=1;i2++){poly([[i2*h*0.13-h*0.03,-h*0.92],[i2*h*0.13,-h*1.04],[i2*h*0.13+h*0.03,-h*0.92]]);}
   x.fillStyle=INK;ellipse(-h*0.05,-h*0.84,h*0.02,h*0.026);ellipse(h*0.05,-h*0.84,h*0.02,h*0.026);
   x.strokeStyle=INK;x.lineWidth=h*0.02;x.beginPath();x.moveTo(-h*0.09,-h*0.90);x.lineTo(-h*0.02,-h*0.87);x.moveTo(h*0.09,-h*0.90);x.lineTo(h*0.02,-h*0.87);x.stroke();
   x.fillStyle='#140a1c';ellipse(0,-h*0.74,h*0.034,2+talk*h*0.04);
   limb(h*0.07,-h*0.58,active?-1.2+Math.sin(t*4)*0.25:-0.2,h*0.30,h*0.06,robe);
 } else if(ch.type==='female'){
   var sari=(seed%2===0)?'#b83a4a':'#d8762a';if(STYLE==='papercut-red')sari='#c8323a';x.fillStyle=sari;poly([[-h*0.26,0],[-h*0.13,-h*0.60],[h*0.13,-h*0.60],[h*0.26,0]]);
   x.save();x.beginPath();x.moveTo(-h*0.26,0);x.lineTo(-h*0.13,-h*0.60);x.lineTo(h*0.13,-h*0.60);x.lineTo(h*0.26,0);x.closePath();x.clip();x.fillStyle=GOLD;x.fillRect(-h*0.27,-h*0.08,h*0.54,h*0.08);x.restore();
   x.strokeStyle=GOLD;x.lineWidth=h*0.022;x.beginPath();x.arc(0,-h*0.60,h*0.095,0.25,Math.PI-0.25);x.stroke();
   x.fillStyle='#14100e';ellipse(0,-h*0.80,h*0.16,h*0.22);poly([[-h*0.14,-h*0.62],[h*0.14,-h*0.62],[h*0.10,-h*1.02],[-h*0.10,-h*1.02]]);
   x.fillStyle=skin;ellipse(0,-h*0.80,h*0.125,h*0.145);
   x.fillStyle='#14100e';x.beginPath();x.arc(0,-h*0.86,h*0.13,Math.PI,0);x.fill();ellipse(0,-h*0.68,h*0.05,h*0.12);
   x.fillStyle=GOLD;x.beginPath();x.arc(0,-h*0.97,h*0.035,0,7);x.fill();
   x.fillStyle=INK;ellipse(-h*0.045,-h*0.81,h*0.018,h*0.024);ellipse(h*0.045,-h*0.81,h*0.018,h*0.024);
   x.fillStyle='#8a4a3a';ellipse(0,-h*0.72,h*0.028,2+talk*h*0.035);
   limb(-h*0.07,-h*0.58,(active?2.4+Math.sin(t*5)*0.45:2.7)+sw,h*0.26,h*0.045,sari);
   limb(h*0.07,-h*0.58,(active?0.7+Math.sin(t*4)*0.45:0.4)-sw,h*0.26,h*0.045,sari);
 } else {
   var robe2=(ch.sub==='ayyappa')?'#1f7a4a':(ch.sub==='krishna'||ch.sub==='rama')?'#2a5a9a':'#8a5a2a';
   if(STYLE==='papercut-red')robe2=(ch.sub==='ayyappa')?'#c04a24':(ch.sub==='krishna'?'#a82838':'#8a1f2e');
   x.fillStyle=robe2;poly([[-h*0.25,0],[-h*0.14,-h*0.64],[h*0.14,-h*0.64],[h*0.25,0]]);
   x.save();x.beginPath();x.moveTo(-h*0.25,0);x.lineTo(-h*0.14,-h*0.64);x.lineTo(h*0.14,-h*0.64);x.lineTo(h*0.25,0);x.closePath();x.clip();
   x.fillStyle=GOLD;x.fillRect(-h*0.26,-h*0.09,h*0.52,h*0.09);
   x.strokeStyle='#f5e6c8';x.lineWidth=h*0.035;x.beginPath();x.moveTo(-h*0.11,-h*0.60);x.lineTo(h*0.11,-h*0.32);x.stroke();
   x.restore();
   x.fillStyle=GOLD;x.fillRect(-h*0.15,-h*0.62,h*0.30,h*0.07);
   x.strokeStyle=GOLD;x.lineWidth=h*0.025;x.beginPath();x.arc(0,-h*0.63,h*0.10,0.25,Math.PI-0.25);x.stroke();
   x.fillStyle='#c8323a';ellipse(0,-h*0.545,h*0.032,h*0.032);
   if(ch.sub==='ayyappa'){x.fillStyle='#f7f2e2';for(var g2=0;g2<9;g2++){var ga=0.35+g2*0.29;ellipse(Math.cos(ga)*h*0.145,-h*0.62+Math.sin(ga)*h*0.16,h*0.026,h*0.026);}x.fillStyle='#7a4a2a';for(var g3=0;g3<7;g3++){var gb=0.5+g3*0.36;ellipse(Math.cos(gb)*h*0.115,-h*0.63+Math.sin(gb)*h*0.125,h*0.02,h*0.02);}}
   var skin2=(STYLE==='papercut-red')?'#f7e8c8':skin;
   x.fillStyle=skin2;ellipse(0,-h*0.80,h*0.135,h*0.155);
   x.fillStyle='#14100e';x.beginPath();x.arc(0,-h*0.87,h*0.135,Math.PI,0);x.fill();
   x.fillStyle=GOLD;for(var c2=-1;c2<=1;c2++){poly([[c2*h*0.09-h*0.028,-h*0.94],[c2*h*0.09,-h*1.08],[c2*h*0.09+h*0.028,-h*0.94]]);}
   x.fillStyle='#c8323a';ellipse(0,-h*0.99,h*0.028,h*0.028);
   if(ch.sub==='krishna'){x.fillStyle='#2a9a5a';ellipse(h*0.11,-h*0.98,h*0.05,h*0.10);x.fillStyle='#c8323a';ellipse(h*0.11,-h*1.05,h*0.025,h*0.04);}
   if(ch.sub==='ayyappa'||ch.sub==='rama'||ch.sub==='krishna'){x.strokeStyle='#fff6e0';x.lineWidth=h*0.018;x.beginPath();x.moveTo(0,-h*0.88);x.lineTo(0,-h*0.80);x.stroke();x.fillStyle='#c8323a';ellipse(0,-h*0.845,h*0.016,h*0.022);}
   if(ch.sub==='shiva'){x.strokeStyle='#fff6e0';x.lineWidth=h*0.016;for(var tw2=0;tw2<3;tw2++){x.beginPath();x.moveTo(-h*0.06,-h*0.88+tw2*h*0.028);x.lineTo(h*0.06,-h*0.88+tw2*h*0.028);x.stroke();}}
   x.strokeStyle='#14100e';x.lineWidth=h*0.016;x.lineCap='round';
   var browY=-h*0.855;var browDip=active?h*0.012:0;
   x.beginPath();x.moveTo(-h*0.085,browY+browDip);x.lineTo(-h*0.015,browY);x.moveTo(h*0.085,browY+browDip);x.lineTo(h*0.015,browY);x.stroke();
   x.fillStyle=INK;ellipse(-h*0.048,-h*0.81,h*0.019,h*0.025);ellipse(h*0.048,-h*0.81,h*0.019,h*0.025);
   x.fillStyle='#8a4a3a';ellipse(0,-h*0.71,h*0.030,2+talk*h*0.04);
   limb(-h*0.08,-h*0.60,(active?2.5+Math.sin(t*5)*0.5:2.8)+sw,h*0.28,h*0.05,robe2);
   var armA=(active?-0.8+Math.sin(t*4)*0.5:0.5)-sw;limb(h*0.08,-h*0.60,armA,h*0.28,h*0.05,robe2);
   if(ch.sub==='rama'||ch.sub==='hero'||ch.sub==='ayyappa'){x.strokeStyle='#8a5a2a';x.lineWidth=h*0.03;x.beginPath();x.arc(h*0.24,-h*0.62,h*0.26,-1.1+Math.sin(t*2+seed)*0.03,1.1);x.stroke();x.strokeStyle='rgba(255,255,255,0.85)';x.lineWidth=h*0.012;x.beginPath();x.moveTo(h*0.24+Math.cos(-1.1)*h*0.26,-h*0.62+Math.sin(-1.1)*h*0.26);x.lineTo(h*0.24+Math.cos(1.1)*h*0.26,-h*0.62+Math.sin(1.1)*h*0.26);x.stroke();}
   if(ch.sub==='shiva'){x.strokeStyle=GOLD;x.lineWidth=h*0.028;x.beginPath();x.moveTo(h*0.20,-h*0.86);x.lineTo(h*0.20,-h*0.40);x.stroke();x.beginPath();x.moveTo(h*0.14,-h*0.86);x.lineTo(h*0.20,-h*0.94);x.lineTo(h*0.26,-h*0.86);x.stroke();}
 }
 x.restore();
}
function particles(kind,idx,t,pal){var r=RNG(idx*77+5);var S=Math.min(W,H)/1080;
 if(D.scenes[idx]&&D.scenes[idx].rain){x.strokeStyle='rgba(180,200,235,0.55)';x.lineWidth=Math.max(2,W*0.002);for(var i=0;i<36;i++){var px=r()*W;var py=((r()*H+t*H*0.55)%H);x.beginPath();x.moveTo(px,py);x.lineTo(px-W*0.012,py+H*0.035);x.stroke();}return;}
 if(kind==='forest'){for(var a=0;a<14;a++){var lx=r()*W;var ly=((r()*H)+t*H*0.06)%H;x.save();x.translate(lx,ly);x.rotate(t*2+a);x.fillStyle='rgba(140,220,120,0.75)';ellipse(0,0,W*0.012*S,W*0.007*S);x.restore();}}
 else if(kind==='battle'){for(var b=0;b<10;b++){var bx=r()*W;var by=H*0.55-((r()*H*0.5+t*30)% (H*0.4));x.fillStyle='rgba(255,180,90,0.85)';ellipse(bx,by,3*S,3*S);}}
 else if(kind==='village'||kind==='temple'){for(var c=0;c<12;c++){var fx=r()*W;var fy=H*0.45+r()*H*0.35+Math.sin(t*2+c)*6;x.globalAlpha=0.5+0.5*Math.sin(t*3+c*2);x.fillStyle=WARM;ellipse(fx,fy,3.5*S,3.5*S);x.globalAlpha=1;}}
 else if(kind==='palace'){for(var d=0;d<12;d++){var px2=r()*W;var py2=((r()*H)+t*H*0.045)%H;x.fillStyle='rgba(255,190,200,0.8)';ellipse(px2,py2,W*0.010*S,W*0.006*S);}}
 else if(kind==='ocean'){x.strokeStyle='rgba(255,255,255,0.7)';for(var e2=0;e2<8;e2++){var ex=r()*W;var ey=H*0.62+r()*H*0.2;x.beginPath();x.arc(ex,ey,W*0.014*S,Math.PI,0);x.stroke();}}
}
function mixHex(a,b,f){var pa=parseInt(a.slice(1),16),pb=parseInt(b.slice(1),16);var r=Math.round(((pa>>16)&255)*(1-f)+((pb>>16)&255)*f);var g=Math.round(((pa>>8)&255)*(1-f)+((pb>>8)&255)*f);var bl=Math.round((pa&255)*(1-f)+(pb&255)*f);return 'rgb('+r+','+g+','+bl+')';}
function treeBig(cxx,baseY,trunkH,canopyR,leaf1,leaf2,seed,t){
 x.fillStyle='#6e4f36';poly([[cxx-trunkH*0.09,baseY],[cxx-trunkH*0.035,baseY-trunkH],[cxx+trunkH*0.035,baseY-trunkH],[cxx+trunkH*0.09,baseY]]);
 x.strokeStyle='#6e4f36';x.lineWidth=Math.max(2,trunkH*0.035);x.lineCap='round';
 x.beginPath();x.moveTo(cxx,baseY-trunkH*0.75);x.quadraticCurveTo(cxx-canopyR*0.5,baseY-trunkH*1.05,cxx-canopyR*0.75,baseY-trunkH*1.12);x.stroke();
 x.beginPath();x.moveTo(cxx,baseY-trunkH*0.8);x.quadraticCurveTo(cxx+canopyR*0.45,baseY-trunkH*1.08,cxx+canopyR*0.7,baseY-trunkH*1.15);x.stroke();
 var r=RNG(seed);var cy2=baseY-trunkH-canopyR*0.25;
 for(var i=0;i<9;i++){var ang=(i/9)*6.28+r()*0.5;var rad=canopyR*(0.25+r()*0.65);var ex=cxx+Math.cos(ang)*rad+Math.sin(t*1.3+seed+i)*canopyR*0.02;var ey=cy2+Math.sin(ang)*rad*0.62;x.fillStyle=i%2?leaf1:leaf2;x.globalAlpha=0.92;ellipse(ex,ey,canopyR*(0.30+r()*0.18),canopyR*(0.22+r()*0.13));x.globalAlpha=1;}
 x.fillStyle=leaf1;ellipse(cxx,cy2,canopyR*0.42,canopyR*0.30);
}
function grassTuft(gx,gy,gh,t,seed,bend){x.strokeStyle='#4a8a42';x.lineWidth=Math.max(2,W*0.003);x.lineCap='round';for(var i=0;i<3;i++){var lean=(bend||0)+Math.sin(t*2+seed+i)*gh*0.12;x.beginPath();x.moveTo(gx+(i-1)*gh*0.14,gy);x.quadraticCurveTo(gx+(i-1)*gh*0.14+lean*0.4,gy-gh*0.6,gx+(i-1)*gh*0.2+lean,gy-gh);x.stroke();}}
function seedShape(sx,sy,sr,rot){x.save();x.translate(sx,sy);x.rotate(rot);x.fillStyle='#7a4a26';ellipse(0,0,sr,sr*0.78);x.strokeStyle='rgba(240,210,160,0.9)';x.lineWidth=Math.max(1.5,sr*0.16);x.beginPath();x.arc(-sr*0.15,-sr*0.1,sr*0.55,Math.PI*0.9,Math.PI*1.5);x.stroke();x.fillStyle='#4a2c12';ellipse(sr*0.55,sr*0.25,sr*0.18,sr*0.14);x.restore();}
function drawNature(kind,hor,t,seed,pal,u,setting){
 var cx=W*0.5;var S=Math.min(W,H)/1080;var r=RNG(seed);
 var groundY=hor+H*0.06;
 if(kind==='seedsoil'){
   treeBig(W*0.16,groundY,H*0.34,W*0.17,'#5a9a58','#7ab87a',seed+3,t);
   x.fillStyle='rgba(90,70,50,0.25)';ellipse(W*0.16,groundY+4,W*0.20,H*0.018);
   x.fillStyle='rgba(122,90,58,0.5)';for(var d0=0;d0<22;d0++){ellipse(r()*W,groundY+r()*H*0.20,W*0.008*S+2,W*0.006*S+2);}
   var sx2=lerp(W*0.40,W*0.62,ease(clamp(u*1.15,0,1)));
   var hop=u<0.85?Math.abs(Math.sin(u*22))*H*0.006:0;
   seedShape(sx2,groundY+8-hop,W*0.026*S+9,(sx2-W*0.40)/(W*0.026*S+9));
   x.strokeStyle='rgba(255,255,255,0.5)';x.lineWidth=Math.max(2,W*0.003);
   for(var w1=0;w1<3;w1++){var wx2=((r()+t*0.06*(w1+1))%1.2)*W-W*0.1;var wy2=H*(0.30+w1*0.07);x.beginPath();x.moveTo(wx2,wy2);x.quadraticCurveTo(wx2+W*0.05,wy2-H*0.015,wx2+W*0.10,wy2);x.stroke();}
   for(var g9=0;g9<7;g9++)grassTuft(W*(0.08+r()*0.84),groundY+H*0.01,H*0.035,t,seed+g9,0);
   if(String(setting||'').toLowerCase().includes('dream')){
     var gg3=x.createRadialGradient(sx2,groundY-H*0.02,4,sx2,groundY-H*0.02,W*0.12);gg3.addColorStop(0,'rgba(255,210,122,0.55)');gg3.addColorStop(1,'rgba(255,210,122,0)');x.fillStyle=gg3;ellipse(sx2,groundY-H*0.02,W*0.12,W*0.08);
     x.fillStyle='#fff3b0';for(var s9=0;s9<6;s9++){var sa2=t*1.5+s9*1.1;ellipse(sx2+Math.cos(sa2)*W*0.08,groundY-H*0.03+Math.sin(sa2*1.3)*H*0.025,3*S+1.5,3*S+1.5);}
   }
 } else if(kind==='rainpatch'){
   x.fillStyle='rgba(70,85,100,0.85)';for(var c9=0;c9<4;c9++){var cxx2=((r()*W+t*W*0.008*(c9+1))%(W*1.3))-W*0.15;ellipse(cxx2,H*(0.10+c9*0.03),W*0.13,W*0.035);ellipse(cxx2+W*0.08,H*(0.12+c9*0.03),W*0.09,W*0.028);}
   x.fillStyle='#5a4632';ellipse(cx,groundY+H*0.02,W*0.26,H*0.045);
   x.fillStyle='rgba(190,210,225,0.35)';ellipse(cx-W*0.12,groundY+H*0.035,W*0.10,H*0.012);
   var sinkY=lerp(groundY+4,groundY+H*0.055,ease(u));
   seedShape(cx,sinkY,W*0.024*S+8,u*2);
   x.globalAlpha=clamp(u*1.4,0,1);x.fillStyle='#6e543c';ellipse(cx,groundY+H*0.035,W*0.075,H*0.026);x.globalAlpha=1;
   for(var g8=0;g8<6;g8++)grassTuft(W*(0.10+r()*0.8),groundY+H*0.015,H*0.03,t,seed+g8,H*0.02);
 } else if(kind==='underground'){
   var surfY=H*0.30;
   x.fillStyle='#7a5a3e';x.fillRect(-W*0.2,surfY,W*1.4,H-surfY+H*0.2);
   x.fillStyle='#5a4230';x.fillRect(-W*0.2,H*0.55,W*1.4,H*0.2);
   x.fillStyle='#3f2d1e';x.fillRect(-W*0.2,H*0.82,W*1.4,H*0.4);
   x.fillStyle='rgba(255,235,200,0.35)';for(var d9=0;d9<26;d9++){ellipse(r()*W,surfY+r()*H*0.62,W*0.010*S+2,W*0.008*S+2);}
   x.strokeStyle='rgba(60,40,24,0.6)';x.lineWidth=Math.max(2,W*0.004);for(var rt=0;rt<4;rt++){var rx2=W*(0.2+rt*0.2);x.beginPath();x.moveTo(rx2,surfY);x.quadraticCurveTo(rx2+W*0.03,surfY+H*0.10,rx2-W*0.02,surfY+H*0.20);x.stroke();}
   for(var g7=0;g7<9;g7++)grassTuft(W*(0.06+r()*0.88),surfY+2,H*0.03,t,seed+g7,0);
   var seedY2=H*0.52;var crack=ease(clamp(u*1.6,0,1));
   x.fillStyle='#7a4a26';x.save();x.translate(cx-seedY2*0+ cx*0,0);x.restore();
   x.save();x.translate(cx-W*0.012*crack,seedY2);x.rotate(-0.25*crack);ellipse(0,0,W*0.020*S+8,H*0.016*S+7);x.restore();
   x.save();x.translate(cx+W*0.012*crack,seedY2);x.rotate(0.25*crack);ellipse(0,0,W*0.020*S+8,H*0.016*S+7);x.restore();
   var rootLen=u*H*0.24;
   x.strokeStyle='#f7ecd8';x.lineCap='round';
   var px2=cx,py2=seedY2+4;
   for(var sg=0;sg<8;sg++){var segL=rootLen/8;var nx2=px2+Math.sin(sg*1.3+t*0.8)*W*0.006;var ny2=py2+segL;x.lineWidth=Math.max(1.5,(W*0.014)*(1-sg/10));x.beginPath();x.moveTo(px2,py2);x.lineTo(nx2,ny2);x.stroke();px2=nx2;py2=ny2;}
   var stemH=u*H*0.30;var topX=cx+Math.sin(t*1.5)*W*0.004;var topY=seedY2-stemH;
   x.strokeStyle='#4a9a42';x.lineWidth=Math.max(3,W*0.009);x.beginPath();x.moveTo(cx,seedY2);x.quadraticCurveTo(cx+W*0.01,seedY2-stemH*0.5,topX,topY);x.stroke();
   var unf=clamp(u*1.5-0.35,0,1);
   if(unf>0){x.fillStyle='#6ab85a';x.save();x.translate(topX,topY);x.rotate(-0.7*unf);ellipse(-W*0.028*S*unf-6,0,W*0.030*S*unf+3,W*0.013*S*unf+2);x.restore();x.save();x.translate(topX,topY);x.rotate(0.7*unf);ellipse(W*0.028*S*unf+6,0,W*0.030*S*unf+3,W*0.013*S*unf+2);x.restore();}
   x.fillStyle='rgba(255,240,190,'+(0.4+0.4*Math.sin(t*3))+')';for(var s8=0;s8<6;s8++){ellipse(cx+(r()-0.5)*W*0.2,seedY2+(r()-0.5)*H*0.12,2.5*S+1,2.5*S+1);}
 } else if(kind==='sprout'){
   var bend=Math.sin(u*Math.PI)*W*0.11+Math.sin(t*3.2)*W*0.014;
   x.fillStyle='#5a4632';x.fillRect(-W*0.2,groundY,W*1.4,H-groundY+H*0.2);
   x.strokeStyle='#4a9a42';x.lineWidth=Math.max(3,W*0.010);x.lineCap='round';
   var topX2=cx+bend;var topY2=groundY-H*0.17*(1-Math.abs(bend)/(W*0.14));
   x.beginPath();x.moveTo(cx,groundY);x.quadraticCurveTo(cx+bend*0.4,groundY-H*0.10,topX2,topY2);x.stroke();
   var ang2=Math.atan2(topY2-(groundY-H*0.10),topX2-(cx+bend*0.4));
   x.fillStyle='#6ab85a';for(var lf=0;lf<4;lf++){var la=ang2+(lf-1.5)*0.55;x.save();x.translate(topX2,topY2);x.rotate(la);ellipse(W*0.026*S+4,0,W*0.028*S+4,W*0.013*S+2);x.restore();}
   for(var g6=0;g6<9;g6++)grassTuft(W*(0.07+r()*0.86),groundY+3,H*0.04,t,seed+g6,bend*0.35);
   x.fillStyle='rgba(120,90,60,0.8)';for(var d8=0;d8<14;d8++){ellipse(r()*W,groundY+r()*H*0.12,W*0.008*S+2,W*0.006*S+2);}
 } else if(kind==='seasons'){
   var sunA=Math.PI*clamp(u,0,1);var sunX2=lerp(W*0.14,W*0.86,u);var sunY2=H*0.30-Math.sin(sunA)*H*0.17;
   x.fillStyle=pal.sun;ellipse(sunX2,sunY2,W*0.038,W*0.038);
   var leafCol=u<0.4?mixHex('#5aa84a','#e8a34a',ease(clamp((u-0.15)/0.25,0,1))):mixHex('#e8a34a','#6ab85a',ease(clamp((u-0.55)/0.30,0,1)));
   var trH=lerp(H*0.11,H*0.32,ease(u));var canR=lerp(W*0.09,W*0.24,ease(u));
   ridge(-40,groundY-H*0.02,H*0.05,seed+4,pal.far);
   treeBig(cx,groundY,trH,canR,leafCol,'#8ac46a',seed+11,t);
   x.fillStyle='#6ab86a';for(var f9=0;f9<12;f9++){var lx3=r()*W;var ly3=groundY-H*0.10-((r()*H*0.3+t*H*0.03)%(H*0.35));x.save();x.translate(lx3,ly3);x.rotate(t*2+f9);ellipse(0,0,W*0.010*S+3,W*0.006*S+2);x.restore();}
   x.fillStyle='#5a4632';x.fillRect(-W*0.2,groundY,W*1.4,H-groundY+H*0.2);
   x.fillStyle='#ff8ab0';if(u>0.6){for(var fl=0;fl<10;fl++){ellipse(r()*W,groundY+H*0.02+r()*H*0.08,W*0.009*S+2,W*0.009*S+2);}}
 } else if(kind==='gianttree'){
   ridge(-40,groundY-H*0.03,H*0.06,seed+9,pal.far);
   x.fillStyle='rgba(40,90,40,0.28)';ellipse(cx,groundY+H*0.015,W*0.30,H*0.030);
   treeBig(cx,groundY,H*0.40,W*0.30,'#3f8a4a','#6ab85a',seed+21,t);
   var canY=groundY-H*0.40-H*0.075;
   x.strokeStyle='#7a5a34';x.lineWidth=Math.max(3,W*0.006);
   var nests=[[0.40,0.30],[0.60,0.24],[0.50,0.16]];
   for(var nn=0;nn<3;nn++){var nx3=W*nests[nn][0],ny3=canY-H*nests[nn][1]*0.4;x.beginPath();x.arc(nx3,ny3,W*0.028*S+5,0.15*Math.PI,0.85*Math.PI);x.stroke();
     var bob3=Math.sin(t*3+nn*2)*2;var bx3=nx3+Math.sin(t*2+nn)*3;
     x.fillStyle='#5a7ac8';ellipse(bx3,ny3-4+bob3,W*0.016*S+4,W*0.013*S+3);x.fillStyle='#f2b84a';poly([[bx3+W*0.014*S+4,ny3-4+bob3],[bx3+W*0.024*S+7,ny3-2+bob3],[bx3+W*0.014*S+4,ny3+bob3]]);}
   var flyA=t*0.9;var fx3=cx+Math.cos(flyA)*W*0.30;var fy3=canY-H*0.10+Math.sin(flyA*1.3)*H*0.06;
   x.strokeStyle='#3a5a8a';x.lineWidth=Math.max(2,W*0.004);var flap=Math.sin(t*14)*W*0.018;
   x.beginPath();x.moveTo(fx3-W*0.018,fy3-flap);x.lineTo(fx3,fy3);x.lineTo(fx3+W*0.018,fy3-flap);x.stroke();
   x.fillStyle='#e07a4a';[[0.30,0.62],[0.68,0.70],[0.58,0.78]].forEach(function(bp,bi){var bx4=W*bp[0]+Math.sin(t*0.9+bi*2.4)*W*0.05;var by4=H*bp[1]+Math.cos(t*1.3+bi*1.7)*H*0.02;var fl2=0.3+0.7*Math.abs(Math.cos(t*11+bi*2));x.fillStyle=['#e07a4a','#9a6ac8','#f2f2f2'][bi];ellipse(bx4-W*0.016*fl2,by4,W*0.018*fl2+2,W*0.012*S+3);ellipse(bx4+W*0.016*fl2,by4,W*0.018*fl2+2,W*0.012*S+3);});
   var kidCols=['#e07a4a','#4a8ac8','#b84a7a'];
   for(var kk=0;kk<3;kk++){var kx2=cx+Math.sin(t*0.8+kk*2.1)*W*0.20;var ky2=groundY+2-Math.abs(Math.sin(t*6+kk*1.7))*H*0.012;var kh=H*0.085;x.fillStyle='#e8b48f';x.beginPath();x.arc(kx2,ky2-kh*0.92,kh*0.16,0,7);x.fill();x.fillStyle=kidCols[kk];poly([[kx2-kh*0.22,ky2],[kx2-kh*0.10,ky2-kh*0.78],[kx2+kh*0.10,ky2-kh*0.78],[kx2+kh*0.22,ky2]]);x.strokeStyle=kidCols[kk];x.lineWidth=kh*0.09;x.lineCap='round';var swk=Math.sin(t*9+kk)*kh*0.3;x.beginPath();x.moveTo(kx2-kh*0.10,ky2-kh*0.70);x.lineTo(kx2-kh*0.10-kh*0.18,ky2-kh*0.45+swk);x.moveTo(kx2+kh*0.10,ky2-kh*0.70);x.lineTo(kx2+kh*0.10+kh*0.18,ky2-kh*0.45-swk);x.stroke();}
   x.fillStyle='#ff8ab0';for(var f8=0;f8<12;f8++){ellipse(r()*W,groundY+H*0.03+r()*H*0.09,W*0.009*S+2,W*0.009*S+2);}
 } else if(kind==='newseed'){
   ridge(-40,groundY-H*0.03,H*0.06,seed+9,pal.far);
   treeBig(W*0.80,groundY,H*0.36,W*0.25,'#3f8a4a','#6ab85a',seed+31,t);
   var fy4=lerp(H*0.32,groundY+4,ease(u));var fx4=W*0.58+Math.sin(u*9)*W*0.025*(1-u);
   x.fillStyle='rgba(255,210,122,0.7)';for(var tr2=0;tr2<5;tr2++){var tyy=lerp(H*0.32,groundY+4,ease(u))-(tr2+1)*H*0.018;ellipse(fx4+Math.sin(u*9)*W*0.02,tyy,2.5*S+1,2.5*S+1);}
   seedShape(fx4,fy4,W*0.024*S+8,u*9);
   seedShape(W*0.655,groundY+6,W*0.022*S+7,0.4);
   if(u>0.85){x.strokeStyle='#4a9a42';x.lineWidth=Math.max(2,W*0.006);x.beginPath();x.moveTo(W*0.655,groundY+2);x.lineTo(W*0.655,groundY-H*0.022*(u-0.85)/0.15);x.stroke();}
   for(var g5=0;g5<8;g5++)grassTuft(W*(0.08+r()*0.84),groundY+H*0.015,H*0.035,t,seed+g5,0);
   if(u>0.75){var wg=x.createRadialGradient(fx4,groundY,5,fx4,groundY,W*0.16);wg.addColorStop(0,'rgba(255,210,122,'+(0.35*(u-0.75)/0.25)+')');wg.addColorStop(1,'rgba(255,210,122,0)');x.fillStyle=wg;ellipse(fx4,groundY,W*0.16,H*0.05);}
 } else {
   treeBig(cx,groundY,H*0.25,W*0.20,pal.mid,pal.far,seed+5,t);
 }
}
function torsoPath(){x.beginPath();x.moveTo(W*0.30,H*0.30);x.quadraticCurveTo(W*0.50,H*0.24,W*0.70,H*0.30);x.quadraticCurveTo(W*0.745,H*0.55,W*0.68,H*0.80);x.lineTo(W*0.32,H*0.80);x.quadraticCurveTo(W*0.255,H*0.55,W*0.30,H*0.30);x.closePath();}
function ghostTorso(a){x.save();x.globalAlpha=a;x.fillStyle='#d9a583';x.beginPath();x.ellipse(W*0.5,H*0.185,W*0.085,W*0.105,0,0,7);x.fill();x.fillRect(W*0.465,H*0.26,W*0.07,H*0.09);torsoPath();x.fill();x.restore();x.save();x.globalAlpha=Math.min(1,a+0.25);x.strokeStyle='rgba(120,70,50,0.85)';x.lineWidth=Math.max(2,W*0.004);x.beginPath();x.ellipse(W*0.5,H*0.185,W*0.085,W*0.105,0,0,7);x.stroke();torsoPath();x.stroke();x.restore();}
function stomachPath(cx,cy,w2,h2,scl){x.beginPath();x.moveTo(cx-w2*0.35,cy-h2);x.quadraticCurveTo(cx-w2,cy-h2*0.35,cx-w2*0.72,cy+h2*0.35);x.quadraticCurveTo(cx-w2*0.35,cy+h2,cx,cy+h2*0.72);x.quadraticCurveTo(cx+w2*0.92,cy+h2*0.5,cx+w2*0.68,cy);x.quadraticCurveTo(cx+w2*0.48,cy-h2*0.5,cx+w2*0.15,cy-h2);x.closePath();}
function drawMedical(kind,hor,t,seed,pal,u){
 var cx=W*0.5;var S=Math.min(W,H)/1080;
 if(kind==='body'){
   ghostTorso(0.95);
   x.strokeStyle='#e8b48f';x.lineWidth=W*0.038;x.lineCap='round';x.beginPath();x.moveTo(W*0.665,H*0.40);x.quadraticCurveTo(W*0.63,H*0.32,W*0.585,H*0.295);x.stroke();
   x.save();x.translate(W*0.575,H*0.27);x.rotate(-0.38*ease(u));
   var gw=W*0.085,gh=H*0.11;
   x.fillStyle='rgba(58,20,8,0.92)';poly([[-gw*0.5,gh*0.5],[gw*0.5,gh*0.5],[gw*0.42,-gh*0.5],[-gw*0.42,-gh*0.5]]);
   x.strokeStyle='rgba(255,255,255,0.75)';x.lineWidth=Math.max(2,W*0.004);x.beginPath();x.moveTo(-gw*0.42,-gh*0.5);x.lineTo(-gw*0.5,gh*0.5);x.lineTo(gw*0.5,gh*0.5);x.lineTo(gw*0.42,-gh*0.5);x.stroke();
   x.fillStyle='rgba(255,230,190,0.9)';for(var bi=0;bi<7;bi++){var by2=gh*0.45-(((bi*0.23+t*0.5)%1)*gh*0.85);ellipse(-gw*0.25+((bi*37)%10)/10*gw*0.5,by2,W*0.006*S+2,W*0.006*S+2);}
   x.restore();
   x.strokeStyle='rgba(200,60,80,'+(0.35+0.5*ease(u))+')';x.lineWidth=Math.max(3,W*0.010);x.beginPath();x.moveTo(cx,H*0.245);x.quadraticCurveTo(cx+W*0.01,H*0.32,cx,H*0.42);x.stroke();
 } else if(kind==='stomach'){
   ghostTorso(0.32);
   x.fillStyle='#e58a9a';roundRect(x,W*0.462,H*0.27,W*0.076,H*0.26,W*0.035);x.fill();
   x.strokeStyle='#b8566a';x.lineWidth=Math.max(2,W*0.004);roundRect(x,W*0.462,H*0.27,W*0.076,H*0.26,W*0.035);x.stroke();
   x.fillStyle='#4a1c06';for(var i1=0;i1<9;i1++){var p1=((i1/9+t*0.30)%1);var yy1=lerp(H*0.285,H*0.505,p1);ellipse(cx+Math.sin(p1*20+i1)*W*0.008,yy1,W*0.017,W*0.017);}
   var pulse=1+0.03*Math.sin(t*3.2);
   x.save();x.translate(cx,H*0.62);x.scale(pulse,pulse);x.translate(-cx,-H*0.62);
   stomachPath(cx,H*0.62,W*0.21,H*0.105);x.fillStyle='#d96a7a';x.fill();
   x.save();stomachPath(cx,H*0.62,W*0.21,H*0.105);x.clip();
   x.fillStyle='rgba(122,42,26,0.9)';x.beginPath();x.moveTo(cx-W*0.22,H*0.655+Math.sin(t*3)*H*0.006);for(var wx=0;wx<=10;wx++){x.lineTo(cx-W*0.22+wx*W*0.044,H*0.655+Math.sin(t*3+wx)*H*0.007);}x.lineTo(cx+W*0.22,H*0.74);x.lineTo(cx-W*0.22,H*0.74);x.closePath();x.fill();
   x.fillStyle='rgba(255,220,180,0.8)';for(var b2=0;b2<8;b2++){var bx2=cx-W*0.14+((b2*53)%100)/100*W*0.30;var by3=H*0.71-(((b2*0.31+t*0.22)%1)*H*0.055);ellipse(bx2,by3,W*0.008*S+2,W*0.008*S+2);}
   x.restore();
   stomachPath(cx,H*0.62,W*0.21,H*0.105);x.strokeStyle='#9a3a4c';x.lineWidth=Math.max(2,W*0.005);x.stroke();
   x.restore();
 } else if(kind==='intestine'){
   ghostTorso(0.28);
   var r2=RNG(seed);
   for(var row=0;row<5;row++){var ry2=H*(0.36+row*0.082);var off=(row%2===0)?0:W*0.05;x.fillStyle=row%2?'#d96a5a':'#e08a7a';roundRect(x,W*0.27+off,ry2,W*0.40,H*0.058,W*0.029);x.fill();x.strokeStyle='rgba(150,60,50,0.7)';x.lineWidth=Math.max(2,W*0.003);roundRect(x,W*0.27+off,ry2,W*0.40,H*0.058,W*0.029);x.stroke();}
   x.fillStyle='#a81e2e';roundRect(x,W*0.775,H*0.30,W*0.075,H*0.46,W*0.037);x.fill();
   for(var i3=0;i3<16;i3++){var p3=(((i3*0.17)+t*0.22)%1);var sx3=W*(0.32+((i3*37)%10)/10*0.30);var sy3=H*(0.38+((i3*29)%10)/10*0.34);var ax3=lerp(sx3,W*0.812,p3);var ay3=lerp(sy3,H*0.72,p3);x.globalAlpha=1-p3*0.35;x.fillStyle='#ffe27a';ellipse(ax3,ay3,W*0.013,W*0.013);x.globalAlpha=1;}
   x.fillStyle='#7a1424';for(var i4=0;i4<10;i4++){var py4=H*0.74-(((i4/10)+t*0.18)%1)*H*0.42;ellipse(W*0.812,py4,W*0.020,W*0.014);}
 } else if(kind==='blood'){
   var r3=RNG(seed);x.fillStyle='rgba(120,200,210,0.14)';for(var ci3=0;ci3<9;ci3++){ellipse(r3()*W,H*0.15+r3()*H*0.7,W*0.05,W*0.04);}
   var vy=H*0.41,vh=H*0.22;
   var vg3=x.createLinearGradient(0,vy,0,vy+vh);vg3.addColorStop(0,'#c22436');vg3.addColorStop(1,'#7a0e1e');x.fillStyle=vg3;roundRect(x,-W*0.1,vy,W*1.2,vh,vh*0.5);x.fill();
   x.strokeStyle='rgba(255,255,255,0.35)';x.lineWidth=Math.max(2,W*0.004);x.beginPath();x.moveTo(-W*0.1,vy+vh*0.22);x.lineTo(W*1.1,vy+vh*0.22);x.stroke();
   for(var i5=0;i5<16;i5++){var lane=i5%3;var fx2=((((i5*0.19)+t*0.10*(1+lane*0.15))%1.35)-0.17)*W;var fy2=vy+vh*(0.28+lane*0.24)+Math.sin(t*3+i5)*vh*0.03;x.fillStyle='#e04a3a';ellipse(fx2,fy2,W*0.024,W*0.017);x.fillStyle='rgba(120,10,20,0.55)';ellipse(fx2,fy2,W*0.010,W*0.006);}
   x.fillStyle='#ffe27a';for(var i6=0;i6<12;i6++){var gx2=((((i6*0.23)+t*0.16)%1.3)-0.15)*W;var gy3=vy+vh*0.5+Math.sin(t*4+i6*2)*vh*0.16;ellipse(gx2,gy3,W*0.011,W*0.011);}
 } else if(kind==='pancreas'){
   ghostTorso(0.32);
   var r4=RNG(seed);x.fillStyle='rgba(160,130,200,0.20)';for(var ci4=0;ci4<8;ci4++){ellipse(r4()*W,H*0.2+r4()*H*0.6,W*0.045,W*0.035);}
   stomachPath(W*0.44,H*0.47,W*0.11,H*0.055);x.fillStyle='rgba(217,106,122,0.85)';x.fill();
   var pp=1+0.07*Math.sin(t*4.2);
   x.save();x.translate(W*0.53,H*0.545);x.rotate(-0.16);x.scale(pp,pp);
   x.fillStyle='#e8b88a';ellipse(0,0,W*0.165,H*0.042);ellipse(W*0.15,0,W*0.055,H*0.055);
   x.strokeStyle='#b88a5a';x.lineWidth=Math.max(2,W*0.004);ellipse(0,0,W*0.165,H*0.042);x.stroke();x.restore();
   x.fillStyle='#a81e2e';roundRect(x,-W*0.05,H*0.30,W*1.1,H*0.055,W*0.027);x.fill();
   x.fillStyle='#e04a3a';for(var i7=0;i7<10;i7++){var vx2=(((i7*0.22)+t*0.18)%1.25-0.12)*W;ellipse(vx2,H*0.327,W*0.018,W*0.012);}
   for(var i8=0;i8<10;i8++){var p8=((i8/10+t*0.42)%1);var ex2=lerp(W*0.53,W*(0.25+((i8*41)%10)/10*0.5),ease(p8));var ey2=lerp(H*0.545,H*(0.62+((i8*31)%10)/10*0.18),ease(p8));x.globalAlpha=1-p8*0.3;x.fillStyle='#8ef2ff';ellipse(ex2,ey2,W*0.013,W*0.013);x.globalAlpha=1;}
 } else if(kind==='cell'){
   var centers=[[0.32,0.42],[0.63,0.55],[0.38,0.69]];var rr=RNG(seed);
   for(var ci5=0;ci5<centers.length;ci5++){
     var ccx=W*centers[ci5][0],ccy=H*centers[ci5][1],cr=Math.min(W,H)*0.17;
     x.fillStyle='rgba(70,160,170,0.20)';ellipse(ccx,ccy,cr,cr*0.86);
     x.strokeStyle='#8ad0c8';x.lineWidth=Math.max(3,W*0.007);x.beginPath();x.ellipse(ccx,ccy,cr,cr*0.86,0,0,7);x.stroke();
     x.fillStyle='#9a6ac8';ellipse(ccx-cr*0.15,ccy+cr*0.1,cr*0.34,cr*0.28);
     var glowA=0.10+0.10*Math.sin(t*2+ci5*2);
     var lgx=x.createRadialGradient(ccx,ccy,5,ccx,ccy,cr);lgx.addColorStop(0,'rgba(255,226,122,'+glowA+')');lgx.addColorStop(1,'rgba(255,226,122,0)');x.fillStyle=lgx;ellipse(ccx,ccy,cr,cr*0.86);
     for(var j5=0;j5<3;j5++){
       var ang=rr()*6.28;var pp5=((j5*0.37+ci5*0.21+t*0.32)%1);
       var rad=cr*(1.45-0.75*ease(pp5));
       var gx4=ccx+Math.cos(ang)*rad,gy4=ccy+Math.sin(ang)*rad*0.86;
       x.fillStyle='#ffe27a';ellipse(gx4,gy4,W*0.014,W*0.014);
       if(pp5>0.72){x.fillStyle='rgba(255,226,122,0.5)';ellipse(ccx+Math.cos(ang)*cr*0.3,ccy+Math.sin(ang)*cr*0.26,W*0.02,W*0.02);}
     }
     x.fillStyle='#8ef2ff';for(var k3=0;k3<2;k3++){var ia=ci5*2.1+k3*3.1+Math.sin(t*2+k3)*0.2;ellipse(ccx+Math.cos(ia)*cr*1.12,ccy+Math.sin(ia)*cr*0.96,W*0.012,W*0.012);}
   }
 } else {
   ghostTorso(0.92);
   var beat=1+0.10*Math.pow(Math.max(0,Math.sin(t*5)),3);
   x.save();x.translate(W*0.46,H*0.42);x.scale(beat,beat);
   x.fillStyle='rgba(250,200,190,0.35)';ellipse(-W*0.085,0,W*0.045,H*0.075);ellipse(W*0.085,0,W*0.045,H*0.075);
   x.fillStyle='#c22436';ellipse(-W*0.022,-H*0.012,W*0.032,H*0.042);ellipse(W*0.022,-H*0.012,W*0.032,H*0.042);poly([[-W*0.045,H*0.02],[0,H*0.055],[W*0.045,H*0.02]]);
   x.restore();
   stomachPath(W*0.43,H*0.54,W*0.075,H*0.038);x.fillStyle='rgba(217,106,122,0.9)';x.fill();
   x.strokeStyle='#d96a5a';x.lineWidth=W*0.018;x.lineCap='round';for(var rrow=0;rrow<3;rrow++){roundRect(x,W*0.38,H*(0.60+rrow*0.045),W*0.24,H*0.032,W*0.016);x.stroke();}
   x.strokeStyle='#a81e2e';x.lineWidth=Math.max(3,W*0.008);x.beginPath();x.moveTo(W*0.46,H*0.44);x.quadraticCurveTo(W*0.44,H*0.58,W*0.47,H*0.78);x.stroke();
 }
}
function drawScene(idx,tAbs){
 var s=D.scenes[idx];if(!s)return;var dur=Math.max(0.1,s.end-s.start);var u=clamp((tAbs-s.start)/dur,0,1);var e=ease(u);
 var kind=s.kind||'village';var pal=PAL[kind]||PAL.village;var hor=H*0.66;var S=Math.min(W,H)/1080;
 if(STYLE==='watercolor'){var WP={seedsoil:{top:'#f7e8d0',bot:'#f2c99a',far:'#b8c9a8',mid:'#7a9a68',ground:'#5a4632',accent:'#ffb35c',sun:'#fff3d0'},rainpatch:{top:'#aebfd0',bot:'#cfd8dc',far:'#8aa0a8',mid:'#6a7a72',ground:'#4a3a2c',accent:'#ffd27a',sun:'#e8f2f8'},underground:{top:'#fce8d8',bot:'#e8c9a8',far:'#8a6a4a',mid:'#6e4f36',ground:'#4a3423',accent:'#ffb35c',sun:'#fff3d0'},sprout:{top:'#a8d0e8',bot:'#f7e3b8',far:'#8ab87a',mid:'#5a9a5a',ground:'#5a4632',accent:'#ffb35c',sun:'#fff7c8'},seasons:{top:'#bfe0f2',bot:'#f7e8c0',far:'#7ab87a',mid:'#4a8a4a',ground:'#5a7a42',accent:'#ff9a5c',sun:'#fff3b0'},gianttree:{top:'#a8dcf2',bot:'#cdeeb8',far:'#6ab87a',mid:'#3f8a4a',ground:'#4a7a38',accent:'#ffb35c',sun:'#fff7c8'},newseed:{top:'#bfe3f7',bot:'#f2e3ba',far:'#7ab87a',mid:'#4a8a4a',ground:'#5a4632',accent:'#ffb35c',sun:'#fff3b0'}};pal=WP[kind]||WP.seedsoil;}
 else if(STYLE==='papercut-red'){var RP={palace:{top:'#2a0508',bot:'#8a1424',far:'#a83240',mid:'#5e0f1e',ground:'#200308',accent:'#ffd27a',sun:'#ffe9a8'},forest:{top:'#1c0a08',bot:'#6a2018',far:'#8a3a2a',mid:'#4a1a12',ground:'#180806',accent:'#ffb35c',sun:'#ffd27a'},mountain:{top:'#240610',bot:'#9a2436',far:'#c05060',mid:'#6e1626',ground:'#28060e',accent:'#ffd27a',sun:'#fff3d0'},ocean:{top:'#20060e',bot:'#7a1626',far:'#a83a4a',mid:'#5e1224',ground:'#1c040c',accent:'#ffb35c',sun:'#ffe9a8'},battle:{top:'#160304',bot:'#5e0a12',far:'#7a1a24',mid:'#38080f',ground:'#120203',accent:'#ff9a4a',sun:'#ffb35c'},temple:{top:'#2a0508',bot:'#9a2436',far:'#b04050',mid:'#5e0f1e',ground:'#200308',accent:'#ffd27a',sun:'#ffe9a8'},village:{top:'#1c0408',bot:'#6e1220',far:'#9a2f42',mid:'#4a0d1a',ground:'#180307',accent:'#ffb35c',sun:'#f5e6c8'}};pal=RP[kind]||RP.village;}
 else if(STYLE==='shadow-puppet'){pal={top:'#180c05',bot:'#9a6528',far:'#7a5226',mid:'#42301a',ground:'#170e06',accent:'#ffc46a',sun:'#ffdf9e'};}
 var flick=1+0.04*Math.sin(7.3*tAbs)*Math.sin(3.1*tAbs);
 var zoom=1.05,panX=0,panY=0;
 if(kind==='seedsoil'){zoom=1.06+0.16*e;panX=(u-0.5)*W*0.16;}
 else if(kind==='rainpatch'){zoom=1.05+0.22*e;panY=H*0.05*u;}
 else if(kind==='underground'){zoom=1.20+0.10*e;panY=-H*0.04*u;}
 else if(kind==='sprout'){zoom=1.00+0.26*e;panX=Math.sin(tAbs*7)*3*S;}
 else if(kind==='seasons'){zoom=1.32-0.32*e;}
 else if(kind==='gianttree'){zoom=1.28-0.22*e;panY=-H*0.03*u;}
 else if(kind==='newseed'){zoom=1.12+0.06*e;panX=(u-0.5)*W*0.06;}
 else if(kind==='body'){zoom=1.00+0.48*e;panY=-H*0.10*u;panX=W*0.03*Math.sin(u*3.14);}
 else if(kind==='stomach'){zoom=1.22+0.22*e;panY=H*0.05*u;}
 else if(kind==='intestine'){zoom=1.18+0.08*Math.sin(u*6.28);panX=(u-0.5)*W*0.20;}
 else if(kind==='blood'){zoom=1.10;panX=(u-0.5)*W*0.28;}
 else if(kind==='pancreas'){zoom=1.08+0.16*e+0.03*Math.sin(tAbs*4);}
 else if(kind==='cell'){zoom=1.00+0.34*e;}
 else if(kind==='zoomout'){zoom=1.45-0.45*e;panY=H*0.05*(1-u);}
 else if(kind==='palace'){zoom=1.00+0.20*e;}
 else if(kind==='forest'){zoom=1.12;panX=(u-0.5)*W*0.16;}
 else if(kind==='mountain'){zoom=1.20-0.20*e;panY=-H*0.08*u;}
 else if(kind==='ocean'){zoom=1.08;panX=(u-0.5)*W*0.22;}
 else if(kind==='battle'){zoom=0.98+0.24*e;panX=Math.sin(tAbs*22)*3*S;}
 else if(kind==='temple'){zoom=1.00+0.20*e;}
 else {zoom=1.20-0.18*e;}
 var dx=1.4*Math.sin(1.7*tAbs)*S,dy=1.4*Math.cos(1.3*tAbs)*S;
 GT=tAbs;
 function cam(mul){x.save();x.translate(W/2+panX*mul+dx*mul,H/2+panY*mul+dy*mul);x.scale(zoom,zoom);x.translate(-W/2,-H/2);}
 cam(0.15);
 var sky=x.createLinearGradient(0,-H*0.1,0,H);sky.addColorStop(0,pal.top);sky.addColorStop(1,pal.bot);x.fillStyle=sky;x.fillRect(-W*0.3,-H*0.3,W*1.6,H*1.6);
 var sunX=W*(0.74-0.12*u),sunY=H*0.16;
 var lg=x.createRadialGradient(sunX,sunY,10,sunX,sunY,H*0.45);lg.addColorStop(0,pal.sun);lg.addColorStop(1,'rgba(255,200,110,0)');
 x.globalAlpha=0.85*flick;x.fillStyle=lg;x.fillRect(sunX-H*0.45,sunY-H*0.45,H*0.9,H*0.9);x.globalAlpha=1;
 x.fillStyle=pal.sun;ellipse(sunX,sunY,(kind==='village'?W*0.035:W*0.045),(kind==='village'?W*0.035:W*0.045));
 x.fillStyle='rgba(255,255,255,0.28)';for(var cl2=0;cl2<5;cl2++){var clx=(((idx*131+cl2*373)%1000)/1000)*W*1.3+((tAbs*W*0.012*(1+cl2*0.4))%(W*1.3))-W*0.15;var cly=H*(0.07+cl2*0.035);ellipse(clx,cly,W*0.055,W*0.016);ellipse(clx+W*0.04,cly+H*0.008,W*0.04,W*0.013);}
 x.restore();
 cam(0.45);
 ridge(-40,hor-H*0.06,H*0.10,idx*31+3,pal.far);
 x.restore();
 cam(0.7);
 if(kind==='seedsoil'||kind==='rainpatch'||kind==='underground'||kind==='sprout'||kind==='seasons'||kind==='gianttree'||kind==='newseed')drawNature(kind,hor,tAbs,idx*91+7,pal,u,s.setting);
 else if(kind==='body'||kind==='stomach'||kind==='intestine'||kind==='blood'||kind==='pancreas'||kind==='cell'||kind==='zoomout')drawMedical(kind,hor,tAbs,idx*91+7,pal,u);
 else if(kind==='palace')drawPalace(hor,tAbs,idx*91+7,pal);
 else if(kind==='forest')drawForest(hor,tAbs,idx*91+7,pal);
 else if(kind==='mountain')drawMountain(hor,tAbs,idx*91+7,pal,u);
 else if(kind==='ocean')drawOcean(hor,tAbs,idx*91+7,pal);
 else if(kind==='battle')drawBattle(hor,tAbs,idx*91+7,pal);
 else if(kind==='temple')drawTemple(hor,tAbs,idx*91+7,pal);
 else drawVillage(hor,tAbs,idx*91+7,pal);
 particles(kind,idx,tAbs,pal);
 x.restore();
 cam(1.0);
 if(kind!=='ocean'){x.fillStyle=pal.ground;x.fillRect(-W*0.3,hor,W*1.6,H-hor+H*0.3);}
 var cast=s.cast&&s.cast.length?s.cast:D.cast;
 if(kind==='body'||kind==='stomach'||kind==='intestine'||kind==='blood'||kind==='pancreas'||kind==='cell'||kind==='zoomout'||kind==='seedsoil'||kind==='rainpatch'||kind==='underground'||kind==='sprout'||kind==='seasons'||kind==='gianttree'||kind==='newseed')cast=[];
 var activeType=s.speakerType||'hero';
 var ordered=cast.slice();
 var actIdx=-1;for(var ci=0;ci<ordered.length;ci++){if(ordered[ci].type===activeType){actIdx=ci;break;}}
 if(actIdx<0&&ordered.length){actIdx=0;}
 var show=ordered.slice(0,3);
 var slots=show.length===1?[0.5]:show.length===2?[0.38,0.62]:[0.28,0.5,0.72];
 var gy=H*0.82;var chH=Math.min(H*0.44,W*0.58);
 for(var k2=0;k2<show.length;k2++){
   var ch2=show[k2];var isAct=(k2===actIdx);
   var travel=ease(clamp(u*1.25,0,1));
   var startOff=show.length===1?-W*0.20:(k2===0?-W*0.17:(k2===show.length-1?W*0.17:0));
   var cx2=W*slots[k2]+startOff*(1-travel);
   var walking=(travel<0.99)?1:0;if(show.length>1&&isAct)walking=0;if(show.length===1)walking=(u<0.9)?1:0;
   var walkBob=walking?Math.abs(Math.sin(tAbs*9+k2*1.7))*H*0.010:0;
   if(isAct){var gg=x.createRadialGradient(cx2,gy-chH*0.55,10,cx2,gy-chH*0.55,chH*0.75);gg.addColorStop(0,'rgba(255,210,122,0.45)');gg.addColorStop(1,'rgba(255,210,122,0)');x.fillStyle=gg;ellipse(cx2,gy-chH*0.55,chH*0.75,chH*0.75);}
   x.globalAlpha=isAct?1:0.92;
   drawCharacter(ch2,cx2,gy-walkBob,chH*(isAct?1.05:0.98),isAct,tAbs,k2*17+idx,walking);
   x.globalAlpha=1;
 }
 x.restore();
 cam(1.7);
 x.fillStyle='rgba(8,6,16,0.55)';x.fillRect(-W*0.3,H*0.94,W*1.6,H*0.2);
 x.fillStyle='rgba(0,0,0,0.35)';if(kind==='forest'||kind==='village'){tree(W*0.03,H*0.97,H*0.38,pal.ground,idx+500);tree(W*0.97,H*0.97,H*0.38,pal.ground,idx+501);}
 x.restore();
 var vg2=x.createRadialGradient(W/2,H/2,H*0.32,W/2,H/2,H*0.78);vg2.addColorStop(0,'rgba(0,0,0,0)');vg2.addColorStop(1,'rgba(0,0,0,0.5)');x.fillStyle=vg2;x.fillRect(-W*0.3,-H*0.3,W*1.6,H*1.6);
 if(STYLE==='papercut-red'){
   x.fillStyle='rgba(150,16,28,0.10)';x.fillRect(0,0,W,H);
   x.strokeStyle='#ffd27a';x.lineWidth=Math.max(3,W*0.006);x.strokeRect(W*0.025,H*0.025,W*0.95,H*0.95);
   x.strokeStyle='rgba(255,210,122,0.75)';x.lineWidth=Math.max(2,W*0.003);x.strokeRect(W*0.045,H*0.045,W*0.91,H*0.91);
   x.fillStyle='#ffd27a';var cs=[[W*0.025,H*0.025],[W*0.975,H*0.025],[W*0.025,H*0.975],[W*0.975,H*0.975]];
   for(var cix=0;cix<4;cix++){ellipse(cs[cix][0],cs[cix][1],W*0.014,W*0.014*(H/W>1.2?0.6:1));}
   var gr=RNG(idx*977+Math.floor(tAbs*2));x.fillStyle='rgba(255,235,200,0.10)';for(var gi=0;gi<26;gi++){ellipse(gr()*W,gr()*H,W*0.0022,W*0.0022);}
 } else if(STYLE==='watercolor'){
   var wr=RNG(idx*733+Math.floor(tAbs*2));x.fillStyle='rgba(255,252,240,0.16)';for(var wi=0;wi<40;wi++){ellipse(wr()*W,wr()*H,W*0.004,W*0.0025);}
   x.fillStyle='rgba(120,90,60,0.05)';var wr2=RNG(idx*733+Math.floor(tAbs*2)+9);for(var wj=0;wj<22;wj++){ellipse(wr2()*W,wr2()*H,W*0.006,W*0.003);}
   x.strokeStyle='rgba(110,80,55,0.35)';x.lineWidth=Math.max(2,W*0.003);x.strokeRect(W*0.02,H*0.02,W*0.96,H*0.96);
 } else if(STYLE==='shadow-puppet'){
   var sg=x.createRadialGradient(W/2,H*0.46,10,W/2,H*0.46,H*0.55);sg.addColorStop(0,'rgba(255,190,110,0.35)');sg.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=sg;x.fillRect(0,0,W,H);
   var gr2=RNG(idx*977+Math.floor(tAbs*3));x.fillStyle='rgba(30,16,6,0.16)';for(var gi2=0;gi2<34;gi2++){ellipse(gr2()*W,gr2()*H,W*0.003,W*0.003);}
 }
}
function wrapText(text,maxW){var words=String(text).split(/\s+/).filter(Boolean);var lines=[];var cur='';for(var i=0;i<words.length;i++){var test=cur?cur+' '+words[i]:words[i];if(x.measureText(test).width>maxW&&cur){lines.push(cur);cur=words[i];}else cur=test;}if(cur)lines.push(cur);return lines.slice(0,3);}
function drawSubtitles(t){
 var cue=cueAt(t);if(!cue||!cue.text)return;
 var fs2=Math.round(clamp(Math.min(W*0.052,H*0.052),30,64));
 x.font='500 '+fs2+'px NotoMalayalam,"Nirmala UI",sans-serif';
 var maxW=W*0.86;var lines=wrapText(cue.text,maxW);
 var lh=fs2*1.32;var bw=W*0.92;var bh=lines.length*lh+fs2*0.9;var bx=W*0.04;var by=H-bh-H*0.045;
 x.fillStyle='rgba(8,8,16,0.74)';roundRect(x,bx,by,bw,bh,Math.round(fs2*0.45));x.fill();
 x.textAlign='center';x.textBaseline='middle';
 for(var i=0;i<lines.length;i++){var yy=by+fs2*0.55+i*lh;x.fillStyle='rgba(0,0,0,0.65)';x.fillText(lines[i],W/2+2,yy+2);x.fillStyle=OFF;x.fillText(lines[i],W/2,yy);}
}
function drawTitle(t){
 var s0=D.scenes[0];if(!s0)return;var local=t-s0.start;if(local<0||local>Math.max(1.2,(s0.end-s0.start)*0.92))return;
 var a=clamp(Math.min(local/0.5,(Math.max(1.2,(s0.end-s0.start)*0.92)-local)/0.5),0,1);
 x.save();x.globalAlpha=a;
 var fs3=Math.round(clamp(Math.min(W*0.065,H*0.06),34,92));
 x.font='700 '+fs3+'px NotoMalayalam,"Nirmala UI",sans-serif';x.textAlign='center';x.textBaseline='middle';
 var lines=wrapText(D.title||'',W*0.84);
 var bh=lines.length*fs3*1.3+fs3*0.7;var by=H*0.07;
 x.fillStyle='rgba(8,8,16,0.55)';roundRect(x,W*0.06,by,W*0.88,bh,fs3*0.4);x.fill();
 for(var i=0;i<lines.length;i++){var yy=by+fs3*0.62+i*fs3*1.3;x.fillStyle='rgba(0,0,0,0.6)';x.fillText(lines[i],W/2+2,yy+2);x.fillStyle=GOLD;x.fillText(lines[i],W/2,yy);}
 x.restore();
}
function render(t){
 t=clamp(t,0,window.DUR);
 var cur=sceneAt(t);var s=D.scenes[cur];
 x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,W,H);
 var trans=0.65;var since=s?t-s.start:99;
 if(cur>0&&since<trans){drawScene(cur-1,t);x.globalAlpha=ease(clamp(since/trans,0,1));drawScene(cur,t);x.globalAlpha=1;}
 else drawScene(cur,t);
 drawTitle(t);
 drawSubtitles(t);
}
window.render=render;
window.TEXTS=function(t){var c=cueAt(t);return c&&c.text?[{id:'sub',text:c.text,x0:60,y0:H-320,x1:W-60,y1:H-60}]:[];};
function ready(){render(0);window.READY=true;}
if(document.fonts&&document.fonts.load){Promise.all([document.fonts.load('500 54px NotoMalayalam','മലയാളം'),document.fonts.ready]).then(ready).catch(ready);}else ready();
`;

function appJs(data) {
  return '(function(){\'use strict\';\nvar D=' + JSON.stringify(data) + ';\n' + CLIENT + '\n})();';
}

async function renderLemoFilm({ projectDir, lines, scenes, title, lang = 'ml', mode = 'shorts', filmStyle = 'paper-lantern', dur, voiceFile, outFile, fps = 30, composition = {} }) {
  const lib = libDir();
  if (!lib) throw new Error('Lemo-Opuscar library not found (need core/render/video.mjs). Set LEMO_OPUSCAR_HOME.');
  const width = mode === 'shorts' ? 1080 : 1920, height = mode === 'shorts' ? 1920 : 1080;
  const raw = (lines && lines.length ? lines : scenes || []);
  const allText = raw.map(l => (l.who || '') + ' ' + (l.text || '') + ' ' + ((l.scene && l.scene.setting) || '')).join(' ') + ' ' + (title || '');
  const cast = detectCast(allText);
  let prevKind = null;
  const seq = raw.map((l, i) => {
    const setting = (l.scene && l.scene.setting) || l.setting || '';
    let kind = detectKind(l.text, setting, i, raw.length);
    if (kind === prevKind && !['seedsoil', 'rainpatch', 'underground', 'sprout', 'seasons', 'gianttree', 'newseed'].includes(kind)) kind = PROGRESSION[(PROGRESSION.indexOf(kind) + 1) % PROGRESSION.length];
    prevKind = kind;
    const hay = ((setting || '') + ' ' + (l.text || '')).toLowerCase();
    const st = speakerType(l.who || l.speaker);
    let sceneCast = detectCast(String(l.who || '') + ' ' + (l.text || '') + ' ' + setting + ' ' + (title || ''));
    if (!sceneCast.some(c => c.type === st)) sceneCast.unshift({ type: st, sub: String(l.who || 'hero') });
    if (st === 'hero' && l.who && String(l.who).toLowerCase() !== 'narrator') {
      const w = String(l.who).toLowerCase();
      sceneCast = sceneCast.filter(c => !(c.type === 'hero' && c.sub !== w));
      if (!sceneCast.some(c => c.sub === w)) sceneCast.unshift({ type: 'hero', sub: w });
    }
    return {
      text: String(l.text || '').trim(),
      who: String(l.who || l.speaker || 'narrator'),
      speakerType: st,
      kind,
      setting,
      camera: (l.scene && l.scene.camera) || l.camera || '',
      rain: /മഴ|rain|storm/i.test(hay),
      cast: sceneCast.slice(0, 3),
      start: +l.start || 0,
      end: +l.end || (+l.start + +l.dur) || 0,
    };
  }).filter(s => s.text);
  // fix ends: ensure strictly increasing, last end = total
  const total = +dur || (seq.length ? seq[seq.length - 1].end + 0.2 : 5);
  for (let i = 0; i < seq.length; i++) {
    if (!(seq[i].end > seq[i].start)) seq[i].end = seq[i].start + 1;
    if (i === seq.length - 1) seq[i].end = total;
  }
  const data = {
    width, height, dur: total, lang, title: String(title || ''), style: styleSlug(filmStyle),
    cast,
    scenes: seq.map(s => ({ text: s.text, who: s.who, speakerType: s.speakerType, kind: s.kind, setting: s.setting, camera: s.camera, rain: s.rain, cast: s.cast, start: s.start, end: s.end })),
  };
  fs.mkdirSync(projectDir, { recursive: true });
  fs.mkdirSync(path.join(projectDir, 'fonts'), { recursive: true });
  if (fs.existsSync(FONT_SRC)) { try { fs.copyFileSync(FONT_SRC, path.join(projectDir, 'fonts', 'NotoSansMalayalam.ttf')); } catch (e) { /* */ } }
  fs.writeFileSync(path.join(projectDir, 'index.html'), PAGE_HTML, 'utf8');
  fs.writeFileSync(path.join(projectDir, 'app.js'), appJs(data), 'utf8');
  const treatment = '# ' + title + '\n\nDefault video model: lemo-opuscar. Style: ' + data.style + '. Language: ' + lang + '.\nCast: ' + cast.map(c => c.type + (c.sub ? ':' + c.sub : '')).join(', ') + '.\n\nScenes:\n' + seq.map((s, i) => (i + 1) + '. [' + s.kind + '] ' + s.setting + ' — ' + s.text).join('\n') + '\n';
  fs.writeFileSync(path.join(projectDir, 'TREATMENT.md'), treatment, 'utf8');
  fs.writeFileSync(path.join(projectDir, 'scenes.json'), JSON.stringify(data, null, 2), 'utf8');

  const silent = path.join(projectDir, 'out', 'video.mp4');
  fs.mkdirSync(path.dirname(silent), { recursive: true });
  const env = { LIB: lib, PLAYWRIGHT_CHROME: chrome() || process.env.PLAYWRIGHT_CHROME || '' };
  await run(process.execPath, [path.join(lib, 'core', 'render', 'video.mjs'), projectDir, '--fps', String(fps), '--workers', '1', '--size', width + 'x' + height, '--out', silent], env);

  fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
  const vf = 'scale=' + width + ':' + height + ':flags=lanczos:force_original_aspect_ratio=disable,setsar=1,format=yuv420p';
  if (voiceFile && fs.existsSync(voiceFile)) {
    await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', silent, '-i', path.resolve(voiceFile), '-vf', vf, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-aspect', width + ':' + height, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', path.resolve(outFile)]);
  } else {
    await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', silent, '-vf', vf, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-aspect', width + ':' + height, '-movflags', '+faststart', path.resolve(outFile)]);
  }
  return { outFile, projectDir, lib, style: data.style, dur: total, width, height, renderer: 'lemo-opuscar', silent, scenes: seq };
}

module.exports = { renderLemoFilm, libDir, chrome, styleSlug, detectKind, detectCast };
