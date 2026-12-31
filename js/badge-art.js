// The badge drawings: original SVG, drawn in code so they stay sharp and need no image files.
// Short helper names keep the shapes readable: el = ellipse, pa = path, g = group.
let uid = 0; // clip paths need an id of their own in every drawing
const K='#4A2B38',P='#E88FAD',PD='#C56F8C',BL='#F7C9D6';
const st=`stroke="${K}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"`;
const el=(x,y,rx,ry,f,o='')=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}" ${o}/>`;
const pa=(d,f='none',o=st)=>`<path d="${d}" fill="${f}" ${o}/>`;
const g=(t,c)=>`<g transform="${t}">${c}</g>`;
const face=(x,y,s=1,m='')=>g(`translate(${x} ${y}) scale(${s})`,
 (m=='sleep'?pa('M-21 -1 Q-15 6 -9 -1 M9 -1 Q15 6 21 -1'):m=='joy'?pa('M-21 2 Q-15 -7 -9 2 M9 2 Q15 -7 21 2'):
 [-15,15].map(e=>el(e,0,5.6,6.6,K)+el(e-1.8,-2.6,2.2,2.4,'#fff')+el(e+1.8,2.4,1.1,1.1,'#fff')).join(''))
 +(m=='beak'?pa('M-7 4 Q0 0 7 4 L0 14Z','#F6A04D',st.replace('"4"','"3"')):m=='none'?'':m=='joy'?pa('M-6 6 Q0 17 6 6Z','#D9577F',st.replace('"4"','"3"')):pa('M-5.5 6 Q0 12 5.5 6','none',st.replace('"4"','"3.4"')))
 +el(-26,9,6.5,4.2,'#F5809F','opacity=".6"')+el(26,9,6.5,4.2,'#F5809F','opacity=".6"'));
const shine=(x,y,r=-35,s=1)=>g(`translate(${x} ${y}) rotate(${r}) scale(${s})`,el(0,0,9,4,'#fff','opacity=".75"'));
const H='M0 24 C-34 2 -30 -24 -14 -24 C-5 -24 0 -17 0 -12 C0 -17 5 -24 14 -24 C30 -24 34 2 0 24Z';
const heart=(x,y,s,f,o='')=>g(`translate(${x} ${y}) scale(${s})`,pa(H,f,o));
const spark=(x,y,s,f='#fff')=>g(`translate(${x} ${y}) scale(${s})`,pa('M0 -10 Q1.5 -1.5 10 0 Q1.5 1.5 0 10 Q-1.5 1.5 -10 0 Q-1.5 -1.5 0 -10Z',f,''));
const bow=(x,y,s,r=0,f=P)=>g(`translate(${x} ${y}) rotate(${r}) scale(${s})`,pa('M0 0 C-10 -18 -30 -18 -28 0 C-30 18 -10 16 0 0Z',f)+pa('M0 0 C10 -18 30 -18 28 0 C30 18 10 16 0 0Z',f)+el(0,0,7,8,f,st));
const starPath=(R,r,n=5)=>'M'+Array.from({length:n*2},(_,i)=>{const a=Math.PI*i/n-Math.PI/2,q=i%2?r:R;return (q*Math.cos(a)).toFixed(1)+' '+(q*Math.sin(a)).toFixed(1)}).join('L')+'Z';
const sprinkles=(a)=>a.map(([x,y,r],i)=>g(`translate(${x} ${y}) rotate(${r})`,`<rect x="-5" y="-2" width="10" height="4" rx="2" fill="${['#FFE08A','#fff','#A9DDF0','#C9B4F0'][i%4]}"/>`)).join('');
const gem=(x,y,s,f,l,fc='')=>g(`translate(${x} ${y}) scale(${s})`,pa('M-28 -30 L28 -30 L48 -6 L0 44 L-48 -6Z',f)+pa('M-28 -30 L-16 -6 L0 -30 L16 -6 L28 -30',l,`stroke="${K}" stroke-width="2.5" stroke-linejoin="round" opacity=".45"`)+pa('M-48 -6 L48 -6','none',`stroke="${K}" stroke-width="2.5" opacity=".45"`)+fc);
const wing=(m)=>g(`scale(${m} 1)`,pa('M4 -8 C10 -58 66 -62 64 -24 C63 0 34 8 4 4Z','#C9B4F0')+pa('M4 4 C34 4 56 16 48 38 C40 56 12 44 4 14Z',P)+el(42,-28,11,10,'#FFE9A8')+el(32,25,7,7,'#FFF')+el(26,-12,5,5,'#fff','opacity=".7"'));
const ART = {
leopard: ['#F9C6D3', () =>
 [-1,1].map(m=>el(38*m,-30,17,17,'#F0C48D',st)+el(38*m,-29,8,8,BL)).join('')+el(0,8,56,47,'#F6D3A2',st)
 +[[-22,-25,9,5,-20],[0,-29,8,5,0],[22,-25,9,5,20],[-44,2,4,7,10],[44,2,4,7,-10],[-40,24,5,5,30],[40,24,5,5,-30]].map(([x,y,a,b,r])=>g(`translate(${x} ${y}) rotate(${r})`,el(0,0,a,b,'#8A5A45')+el(0,0,a*.5,b*.45,'#D9A06C'))).join('')
 +el(0,24,20,14,'#FFF4E4')+face(0,8,1.15,'')+pa('M-5 11 L5 11 L0 16Z','#D9577F',`stroke="${K}" stroke-width="2" stroke-linejoin="round"`)+bow(32,-42,.72,18)],
clover: ['#D5EFD3', () =>
 pa('M2 20 Q10 48 28 58','none',`stroke="${K}" stroke-width="10" stroke-linecap="round"`)+pa('M2 20 Q10 48 28 58','none','stroke="#5FA873" stroke-width="4" stroke-linecap="round"')
 +[45,135,225,315].map(r=>g(`translate(0 -4) rotate(${r})`,pa('M0 2 C-40 -14 -40 -58 -17 -58 C-6 -58 0 -51 0 -45 C0 -51 6 -58 17 -58 C40 -58 40 -14 0 2Z','#8FD19B'))).join('')
 +el(0,-4,38,24,'#8FD19B')+shine(-22,-50,-20,.9)+face(0,-6,1.1)],
cupcake: ['#FFE9B5', () =>
 pa('M-6 -40 L-6 -66')+pa('M-6 -73 L26 -73 L20 -62 L26 -51 L-6 -51Z','#fff')+`<text x="7" y="-56.8" font-size="14" font-weight="800" text-anchor="middle" fill="${K}" font-family="sans-serif">10</text>`
 +pa('M-42 14 L-31 60 Q0 68 31 60 L42 14Z','#A9DDF0')+pa('M-22 20 L-17 60 M0 20 L0 62 M22 20 L17 60','none','stroke="#fff" stroke-width="4" opacity=".8"')
 +pa('M-46 18 C-62 0 -46 -16 -34 -14 C-38 -32 -20 -42 0 -42 C20 -42 38 -32 34 -14 C46 -16 62 0 46 18 C38 27 28 26 22 19 C14 28 6 28 0 19 C-6 28 -14 28 -22 19 C-28 26 -38 27 -46 18Z',P)
 +sprinkles([[-22,-24,30],[4,-33,-20],[22,-22,60],[-42,3,70],[42,3,-50],[-6,-20,100]])+face(0,0,1)],
cherry: ['#FFD3D3', () =>
 pa('M-28 14 Q-22 -34 14 -54 Q24 -24 28 20','none',st.replace('"4"','"5"'))+pa('M14 -54 C34 -72 58 -58 58 -42 C40 -34 22 -38 14 -54Z','#8FD19B')
 +el(-29,24,30,29,'#EE5F7C',st)+el(31,32,27,26,'#F27C94',st)+shine(-44,8)+shine(18,17,-35,.8)+face(-29,26,.8)+face(31,34,.74,'joy')],
bee: ['#FFF0BF', () =>
 pa('M-14 -20 Q-24 -46 -36 -48 M-6 -22 Q-8 -46 0 -56')+heart(-38,-50,.35,P,st)+heart(0,-60,.35,P,st)
 +g('rotate(8 24 -30)',el(24,-36,15,25,'#E3F5FC',st))+g('rotate(38 42 -22)',el(46,-26,13,21,'#E3F5FC',st))
 +`<clipPath id="bee${uid}"><ellipse cx="2" cy="14" rx="54" ry="38"/></clipPath>`+pa('M54 14 L68 18 L54 25Z',K)+el(2,14,54,38,'#FFD25E')+`<g clip-path="url(#bee${uid})"><rect x="14" y="-30" width="13" height="90" fill="${K}"/><rect x="37" y="-30" width="11" height="90" fill="${K}"/></g>`+el(2,14,54,38,'none',st)+face(-20,14,1)+shine(-34,-8,-30)],
crown: ['#E3D6F7', () =>
 pa('M-54 -24 L-26 2 L0 -44 L26 2 L54 -24 L44 42 Q0 54 -44 42Z','#FFD25E')+pa('M-45 34 Q0 46 45 34','none','stroke="#fff" stroke-width="4" opacity=".7"')
 +el(-54,-27,8,8,P,st)+el(54,-27,8,8,P,st)+heart(0,-50,.5,'#EE5F7C',st)+face(0,16,1.15,'joy')+spark(-34,-48,.9)+spark(36,-50,.7)],
peach: ['#FFE0CC', () =>
 pa('M2 -40 Q0 -54 8 -62','none',st.replace('"4"','"6"'))+pa('M6 -46 C18 -70 46 -66 52 -52 C40 -38 20 -36 6 -46Z','#8FD19B')+pa('M-2 -44 C-14 -62 -36 -60 -42 -48 C-32 -36 -14 -36 -2 -44Z','#A9DFB0')
 +pa('M0 -34 C-26 -54 -62 -30 -56 10 C-52 42 -22 58 0 54 C22 58 52 42 56 10 C62 -30 26 -54 0 -34Z','#FFB08F')+el(-36,28,15,13,'#FF8FA0','opacity=".45"')+el(36,28,15,13,'#FF8FA0','opacity=".45"')
 +pa('M0 -34 C9 -22 8 -12 3 -4','none',st)+shine(-38,-20)+face(0,14,1.2)],
star: ['#CFE8F7', () =>
 g('rotate(-28)',[['#F59DB5',-17],['#FFE08A',-5],['#A9DFB0',7],['#C9B4F0',19]].map(([c,y])=>`<rect x="-78" y="${y-1}" width="78" height="12.5" fill="${c}"/>`).join('')+pa('M-78 -18 L0 -18 M-78 31 L0 31')+pa('M-78 -18 Q-70 -12 -78 -5.5 Q-70 1 -78 6.5 Q-70 12 -78 19 Q-70 25 -78 31'))
 +g('translate(16 -4) rotate(10)',pa(starPath(52,30),'#FFD866',`stroke="${K}" stroke-width="16" stroke-linejoin="round"`)+pa(starPath(52,30),'#FFD866',`stroke="#FFD866" stroke-width="8" stroke-linejoin="round"`)+face(0,2,1.05,'joy'))+spark(-40,-46,.9)+spark(56,50,.8)],
heart: ['#FBD3DF', () =>
 pa('M-38 14 Q-60 0 -46 -36 M38 14 Q60 0 46 -36','none',st.replace('"4"','"6"'))+pa('M-50 -42 L50 -42','none',st.replace('"4"','"7"'))
 +[-1,1].map(m=>`<rect x="${m*54-7}" y="-64" width="14" height="44" rx="6" fill="#C9B4F0" ${st}/><rect x="${m*67-5}" y="-56" width="10" height="28" rx="5" fill="#A9DDF0" ${st}/>`).join('')
 +g('translate(0 14) scale(1.7)',pa(H,'#EE6F8E',st.replace('"4"','"2.4"')))+shine(-26,-10)+face(0,8,1.1)],
gem: ['#D8EEF0', () =>
 gem(-38,-30,.52,'#F9B4C8','#FDE0E8')+gem(40,-30,.52,'#C9B4F0','#E8DDFB')+gem(0,16,1.08,'#9FDDEA','#D9F4F9',face(0,8,.9))+spark(0,-44,1)+spark(-54,28,.7)+spark(54,30,.8)],
cloud: ['#D6E6FA', () =>
 `<clipPath id="rb${uid}"><rect x="-80" y="-80" width="160" height="108"/></clipPath><g clip-path="url(#rb${uid})">`+[['#F59DB5',52],['#FFE08A',43],['#A9DFB0',34],['#C9B4F0',25]].map(([c,r])=>`<circle cx="0" cy="4" r="${r}" fill="${c}"/>`).join('')+`<circle cx="0" cy="4" r="54" fill="none" ${st}/></g>`
 +pa('M-42 48 C-68 48 -70 16 -46 14 C-46 -10 -14 -18 -4 0 C12 -16 42 -8 40 14 C68 12 70 48 42 48Z','#fff')+face(0,25,1.1)],
butterfly: ['#EADFFB', () =>
 wing(1)+wing(-1)+pa('M-4 -28 Q-8 -50 -20 -54 M4 -28 Q8 -50 20 -54')+el(-21,-55,4,4,PD,st)+el(21,-55,4,4,PD,st)
 +`<rect x="-10" y="-6" width="20" height="58" rx="10" fill="#FFE08A" ${st}/>`+pa('M-9 24 L9 24 M-9 36 L9 36')+el(0,-14,24,21,'#FFE9A8',st)+face(0,-14,.68,'joy')],
cookie: ['#F3E0CC', () =>
 pa('M30 -46 A55 55 0 1 0 55 -12 C46 -8 38 -14 40 -23 C29 -24 25 -36 30 -46Z','#E2AC72')+[[-26,-34,7],[2,-38,5],[-44,-6,4],[-36,34,7],[34,30,7],[0,44,5],[14,-22,4]].map(([x,y,r])=>el(x,y,r,r*.85,'#7A4A3A')+el(x-r*.3,y-r*.3,r*.3,r*.25,'#B98468')).join('')
 +face(-2,6,1.2)+[-20,16].map(x=>`<circle cx="${x}" cy="5" r="14.5" fill="#fff" fill-opacity=".22" stroke="${PD}" stroke-width="4.5"/>`).join('')+pa('M-6 3 Q-2 -1 2 3','none',`stroke="${PD}" stroke-width="4.5"`)+spark(50,-42,.9)],
donut: ['#FCD9E6', () =>
 el(0,2,58,54,'#EDBE85',st)+pa('M-50 0 C-50 -30 -26 -44 0 -44 C26 -44 50 -30 50 0 C52 16 44 24 38 18 C34 32 24 42 14 36 C6 46 -8 46 -14 37 C-24 44 -36 32 -38 20 C-46 24 -52 14 -50 0Z',P)
 +el(0,-14,15,13,'#FCD9E6',st)+sprinkles([[-32,-20,40],[-13,-34,-20],[13,-34,20],[32,-22,-40],[-41,2,80],[41,0,70],[-24,-5,-30],[25,-6,20]])+face(0,14,.95)],
moon: ['#D9D6F5', () =>
 el(-4,12,50,47,'#FFF1BE',st)+el(-32,34,7,6,'#F3DC97')+el(24,42,5,4,'#F3DC97')+el(30,4,5,5,'#F3DC97')+face(-6,18,1.2,'sleep')
 +pa('M-50 -6 C-46 -50 6 -66 48 -36 C54 -30 56 -18 54 -6 C50 -4 46 -4 42 -4 C14 -22 -22 -22 -50 -6Z','#B7A4EC')+[[-22,-26],[2,-36],[20,-26]].map(([x,y])=>spark(x,y,.7,'#FFE9A8')).join('')
 +pa('M-54 -2 C-24 -20 16 -20 44 -2','none',`stroke="${K}" stroke-width="15" stroke-linecap="round"`)+pa('M-54 -2 C-24 -20 16 -20 44 -2','none','stroke="#fff" stroke-width="8" stroke-linecap="round"')+el(55,0,9,9,'#fff',st)
 +pa('M52 -62 L62 -62 L52 -50 L62 -50 M36 -72 L43 -72 L36 -63 L43 -63','none',st.replace('"4"','"3.4"'))],
whale: ['#CDEBF2', () =>
 pa('M-12 -28 C-12 -42 -20 -50 -30 -48 M-12 -28 C-12 -42 -4 -50 6 -48','none',`stroke="#6FB9DA" stroke-width="6" stroke-linecap="round"`)+heart(-12,-58,.42,P,st)
 +pa('M42 2 C52 -4 54 -14 50 -24 C40 -24 34 -32 36 -42 C46 -44 54 -38 57 -31 C61 -39 70 -42 77 -38 C77 -28 70 -21 62 -21 C68 6 58 48 6 50 C-40 52 -62 34 -60 8 C-58 -18 -34 -28 -12 -28 C16 -28 24 0 42 2Z','#8CC9E8')
 +pa('M-55 26 C-30 36 10 36 34 24 C30 42 10 49 -6 49 C-32 49 -48 42 -55 26Z','#F2FBFF','')+pa('M42 2 C52 -4 54 -14 50 -24 C40 -24 34 -32 36 -42 C46 -44 54 -38 57 -31 C61 -39 70 -42 77 -38 C77 -28 70 -21 62 -21 C68 6 58 48 6 50 C-40 52 -62 34 -60 8 C-58 -18 -34 -28 -12 -28 C16 -28 24 0 42 2Z')
 +pa('M22 26 C34 28 38 38 32 46 C22 44 16 36 22 26Z','#74B7DB')+face(-22,8,1.05)+shine(-44,-9)],
turtle: ['#DDF1D6', () =>
 el(6,40,11,12,'#A8DBA0',st)+el(46,40,11,12,'#A8DBA0',st)+pa('M62 28 Q76 28 76 36 Q68 40 58 36Z','#A8DBA0')
 +pa('M-22 36 C-26 -36 66 -42 66 36 Q22 46 -22 36Z','#F2A6BC')+pa('M8 -2 L22 -12 L36 -2 L34 14 L10 14Z M22 -12 L22 -20 M36 -2 L52 -8 M34 14 L42 38 M10 14 L4 38','#F9CBD8',st.replace('"4"','"3"'))
 +el(-34,2,32,29,'#A8DBA0',st)+shine(-50,-14)+face(-35,2,.92)+bow(-20,-27,.55,14)],
hamster: ['#FFE6C9', () =>
 [-1,1].map(m=>el(36*m,-30,15,15,'#EDB574',st)+el(36*m,-29,7,7,BL)).join('')+el(0,10,56,48,'#F3C68D',st)
 +pa('M0 -37 C-9 -20 -11 -6 -8 4 C-40 0 -52 20 -44 38 C-22 60 22 60 44 38 C52 20 40 0 8 4 C11 -6 9 -20 0 -37Z','#FFF8EE','')+face(0,6,1.15)
 +pa('M0 32 C-11 36 -11 50 0 54 C11 50 11 36 0 32Z','#7A5A4E')+pa('M0 38 L0 48','none','stroke="#F3E3CF" stroke-width="3" stroke-linecap="round"')+el(-13,45,8,6.5,'#F3C68D',st)+el(13,45,8,6.5,'#F3C68D',st)],
frog: ['#E3F5C8', () =>
 el(-42,46,18,9,'#8CCB7E',st)+el(42,46,18,9,'#8CCB7E',st)+[-1,1].map(m=>el(28*m,-24,20,20,'#9BD98C',st)).join('')+pa('M-56 14 C-56 -14 -34 -24 0 -22 C34 -24 56 -14 56 14 C56 40 32 50 0 50 C-32 50 -56 40 -56 14Z','#9BD98C')
 +[-1,1].map(m=>el(28*m,-23,16,16,'#9BD98C')+el(28*m,-24,12,12.5,'#fff')+el(28*m,-23,8,9,K)+el(28*m-3,-27,3,3.2,'#fff')+el(28*m+3,-19,1.5,1.5,'#fff')+el(38*m,10,9,6,'#F5809F','opacity=".6"')).join('')
 +pa('M-20 10 Q0 28 20 10')+el(0,38,24,9,'#D3F2C2')+pa('M-8 -46 L8 -46 L12 -58 L4 -53 L0 -62 L-4 -53 L-12 -58Z','#FFD866',st.replace('"4"','"3"'))],
panda: ['#F9D3DD', () =>
 [-1,1].map(m=>el(40*m,-28,17,17,K,st)).join('')+el(0,8,57,48,'#fff',st)+[-1,1].map(m=>g(`translate(${20*m} 6) rotate(${m*28})`,el(0,0,14,17,'#6B4A5A'))).join('')
 +[-1,1].map(m=>el(18*m,6,6.5,7.5,'#fff')+el(18*m,7,4.6,5.6,K)+el(18*m-1.6,4.6,1.8,2,'#fff')+el(37*m,24,8,5,'#F5809F','opacity=".6"')).join('')+el(0,18,5,3.6,K)+pa('M-7 25 Q-3.5 30 0 25 Q3.5 30 7 25','none',st.replace('"4"','"3.4"'))
 +pa('M-9 -40 C-22 -60 22 -60 9 -40Z',K)+el(0,-58,9,8,K,st)+heart(22,-50,.3,'#EE5F7C',st.replace('"4"','"6"'))],
bunny: ['#E6DDFA', () =>
 g('rotate(-10 -20 -20)',el(-20,-42,13,28,'#fff',st)+el(-20,-40,6,18,BL))+g('rotate(14 20 -20)',el(20,-42,13,28,'#fff',st)+el(20,-40,6,18,BL))
 +el(0,18,50,40,'#fff',st)+face(0,16,1.15)+pa('M-4 16 L4 16 L0 20Z','#E88FAD',`stroke="${K}" stroke-width="2" stroke-linejoin="round"`)+bow(-30,-14,.62,-18,'#B7A4EC')],
crab: ['#CFEFF0', () =>
 pa('M-40 30 L-60 34 M-36 40 L-54 50 M40 30 L60 34 M36 40 L54 50','none',st.replace('"4"','"6"'))+pa('M-38 6 Q-56 0 -54 -18 M38 6 Q56 0 54 -18','none',st.replace('"4"','"7"'))
 +[-1,1].map(m=>g(`translate(${m*50} -32) scale(${m} 1)`,pa('M-2 18 C-24 12 -20 -20 2 -20 L4 -4 L16 -14 C26 4 14 20 -2 18Z','#FF9C86'))).join('')
 +el(0,20,47,34,'#FF9C86',st)+shine(-26,0)+face(0,18,1.15,'joy')+heart(0,-32,.45,P,st)],
boat: ['#D3E9FA', () =>
 pa('M0 0 L0 -62','none',st.replace('"4"','"5"'))+pa('M6 -58 C38 -46 46 -24 44 -8 L6 -8Z','#fff')+pa('M-6 -46 C-28 -36 -34 -20 -34 -8 L-6 -8Z',BL)+heart(23,-26,.4,'#EE6F8E','')
 +pa('M-60 0 L60 0 C56 34 40 46 0 46 C-40 46 -56 34 -60 0Z','#F2B57E')+pa('M-58 9 L58 9','none','stroke="#fff" stroke-width="5"')+pa('M-60 0 L60 0 C56 34 40 46 0 46 C-40 46 -56 34 -60 0Z')+face(0,21,.95)
 +pa('M-68 44 Q-56 34 -45 44 T-22 44 T0 44 T22 44 T45 44 T68 44 C58 58 30 70 0 70 C-30 70 -58 58 -68 44Z','#8CCDEB')],
apple: ['#FFE3D6', () =>
 pa('M0 -44 Q-2 -56 5 -66','none',st.replace('"4"','"6"'))+pa('M5 -54 C14 -72 36 -70 42 -60 C32 -46 16 -46 5 -54Z','#8FD19B')
 +pa('M-44 -34 C-30 -54 -10 -48 0 -42 C10 -48 30 -54 44 -34 C46 -26 40 -18 34 -14 C24 4 24 18 34 32 C42 36 42 44 34 50 C22 60 10 58 0 54 C-10 58 -22 60 -34 50 C-42 44 -42 36 -34 32 C-24 18 -24 4 -34 -14 C-40 -18 -46 -26 -44 -34Z','#FFF6DC')
 +pa('M-44 -34 C-30 -54 -10 -48 0 -42 C10 -48 30 -54 44 -34 C46 -26 40 -18 34 -14 Q0 -26 -34 -14 C-40 -18 -46 -26 -44 -34Z','#F0647F')+pa('M-34 32 Q0 44 34 32 C42 36 42 44 34 50 C22 60 10 58 0 54 C-10 58 -22 60 -34 50 C-42 44 -42 36 -34 32Z','#F0647F')
 +face(0,5,.85)+el(-6,28,2.6,4.2,'#7A4A3A')+el(6,28,2.6,4.2,'#7A4A3A')+shine(-26,-34,-20,.8)],
kitty: ['#FFDCE8', () =>
 pa('M-46 -10 L-46 -52 L-16 -34Z','#FFF8F1')+pa('M46 -10 L46 -52 L16 -34Z','#F2B57E')+pa('M-39 -24 L-39 -41 L-26 -32Z',BL,'')+pa('M39 -24 L39 -41 L26 -32Z',BL,'')
 +`<clipPath id="cat${uid}"><ellipse cx="0" cy="8" rx="54" ry="44"/></clipPath>`+el(0,8,54,44,'#FFF8F1')+`<g clip-path="url(#cat${uid})">${el(44,-24,40,32,'#F2B57E')}</g>`+el(0,8,54,44,'none',st)
 +pa('M-62 8 L-48 11 M-61 24 L-48 21 M62 8 L48 11','none',st.replace('"4"','"3"'))+face(0,10,1.15)+pa('M-4 11 L4 11 L0 15Z','#D9577F',`stroke="${K}" stroke-width="2" stroke-linejoin="round"`)
 +g('translate(48 38) rotate(14)',pa('M-14 24 L-14 0 C-14 -20 14 -20 14 0 L14 24','#FFF8F1')+el(0,3,6,5,P)+el(-7,-6,2.6,3,P)+el(0,-9,2.6,3,P)+el(7,-6,2.6,3,P))],
chick: ['#FFE3BF', () =>
 pa(starPath(70,56,14),'#FFD062','')+el(0,2,53,52,'#FFF3CF')+pa('M-6 -38 Q-12 -54 -2 -52 Q0 -62 6 -52 Q16 -54 6 -38Z','#FFE27A')+el(0,2,43,42,'#FFE27A',st)+face(0,-6,1.1,'beak')
 +pa('M-44 -2 Q-60 -8 -58 8 Q-52 18 -42 14Z M44 -2 Q60 -8 58 8 Q52 18 42 14Z','#FFE27A')+pa('M-48 18 L-34 27 L-20 17 L-6 27 L8 17 L22 27 L36 17 L48 20 C46 48 26 60 0 60 C-26 60 -46 48 -48 18Z','#fff')],
owl: ['#C9C7F2', () =>
 pa('M-52 -58 A20 20 0 1 0 -34 -32 A17 17 0 0 1 -52 -58Z','#FFE9A8',st.replace('"4"','"3"'))+spark(50,-44,1,'#FFF3C4')+spark(60,-14,.6,'#FFF3C4')
 +pa('M-38 -44 Q0 -26 38 -44 C50 -10 54 56 0 58 C-54 56 -50 -10 -38 -44Z','#A58BDD')+el(0,34,24,20,'#E9DEFB')+pa('M-10 28 Q-5 33 0 28 Q5 33 10 28 M-15 39 Q-10 44 -5 39 M5 39 Q10 44 15 39','none',st.replace('"4"','"2.6"'))
 +pa('M-44 6 C-60 20 -54 40 -40 44 M44 6 C60 20 54 40 40 44','#8F74CE')+[-1,1].map(m=>el(17*m,-9,18,18,'#fff',st)).join('')+[-1,1].map(m=>el(16*m,-8,8,9,K)+el(16*m-3,-12,3,3.2,'#fff')+el(16*m+3,-4,1.5,1.5,'#fff')+el(33*m,12,6,4,'#F5809F','opacity=".7"')).join('')+pa('M-7 2 Q0 -2 7 2 L0 13Z','#F6A04D',st.replace('"4"','"3"'))],
strawberry: ['#FFE1E6', () =>
 pa('M0 -30 C30 -46 62 -26 54 4 C46 34 18 58 0 60 C-18 58 -46 34 -54 4 C-62 -26 -30 -46 0 -30Z','#F2607D')+[[-34,-12],[34,-12],[-12,-18],[12,-18],[-30,28],[30,28],[-12,42],[12,42],[-44,6],[44,6]].map(([x,y])=>el(x,y,2.4,3.8,'#FFE9A8')).join('')
 +pa('M0 -38 L-34 -46 L-24 -30 L-30 -18 L-10 -24 L0 -10 L10 -24 L30 -18 L24 -30 L34 -46Z','#8FD19B')+pa('M0 -38 Q-2 -52 6 -60','none',st.replace('"4"','"6"'))+face(0,10,1.15,'joy')],
};
const scal=(R,n=16)=>{const p=Array.from({length:n},(_,i)=>{const a=2*Math.PI*i/n;return[R*Math.cos(a),R*Math.sin(a)]});const r=R*Math.sin(Math.PI/n)*1.12;return'M'+p[0].map(v=>v.toFixed(2)).join(' ')+p.slice(1).concat([p[0]]).map(q=>`A${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${q[0].toFixed(2)} ${q[1].toFixed(2)}`).join('')+'Z'};
const EDGE = scal(91);
const svg = inner => `<svg viewBox="-104 -104 208 208" aria-hidden="true" focusable="false">${inner}</svg>`;

// Pink heart with the number of times won, in the top right corner.
function tally(n) {
  const size = n > 999 ? 17 : n > 99 ? 21 : n > 9 ? 27 : 32;
  return g('translate(65 -66) rotate(8)', g('scale(1.3)', pa(H, '#fff', 'stroke="#fff" stroke-width="9" stroke-linejoin="round"') + pa(H, '#EE5F8A', st.replace('"4"', '"2.8"')))
    + `<text class="tally" y="${n > 99 ? 4 : 7}" text-anchor="middle" font-size="${size}" fill="#fff" stroke="${K}" stroke-width="5" stroke-linejoin="round" paint-order="stroke">${n}</text>`);
}

export function badgeArt(id, count = 1) {
  uid++;
  const [color, draw] = ART[id];
  return svg(`<path d="${EDGE}" fill="#fff" stroke="${K}" stroke-width="3.5"/><circle r="83" fill="${color}"/><circle r="77" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="1 9" stroke-linecap="round"/>${draw()}${count > 1 ? tally(count) : ''}`);
}

// Not won yet: a grey outline. The filter sits on a whole svg, because Safari ignores it on parts of one.
export function badgeShadow(id) {
  uid++;
  return `<span class="shadow">${svg(`<path d="${EDGE}" fill="#F5E3D6" stroke="#C9AFA6" stroke-width="3" stroke-dasharray="7 6"/>`)}${svg(ART[id][1]())}</span>`;
}
export const drawn = Object.keys(ART);
