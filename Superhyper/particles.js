/* Lightweight particle effect: create small moving dots using canvas-like SVG animation */
(function(){
// simple motion effect: add several floating dots to bg using DOM
const wrap = document.getElementById('bg-particles');
if(!wrap) return;
const COUNT = 30;
for(let i=0;i<COUNT;i++){
const el = document.createElement('div');
el.className='pdot';
const size = Math.random()*4+2;
el.style.width = size+'px'; el.style.height = size+'px';
el.style.borderRadius='50%';
el.style.position='absolute';
el.style.left = Math.random()*100 + '%';
el.style.top = Math.random()*100 + '%';
el.style.opacity = (Math.random()*0.6+0.2).toString();
el.style.background = 'rgba(255,255,255,0.9)';
el.style.transform = `translateY(${Math.random()*30}px)`;
el.style.filter = 'blur(0.6px)';
el.style.pointerEvents='none';
el.style.mixBlendMode='screen';
el.style.willChange='transform,opacity';
wrap.appendChild(el);
// animate
const dur = 10 + Math.random()*30;
el.animate([
{transform: `translateY(0px)`, opacity:el.style.opacity},
{transform: `translateY(-${50+Math.random()*200}px)`, opacity:'0'}
],{duration: dur*1000, iterations: Infinity, delay:Math.random()*5000});
}
})();