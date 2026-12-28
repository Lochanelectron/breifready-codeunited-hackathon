import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

(function(){
const media=matchMedia('(prefers-reduced-motion: reduce)');
let tl=null,scrollTweens=[],dockTrigger=null,clarified=false,feedback=null;
const story=document.getElementById('story');
const layers=Array.from(story.querySelectorAll('.story-layer'));
function storyActive(i){layers.forEach((el,j)=>el.classList.toggle('is-active',i===j))}
const dock=story.querySelector('.story-dock');
const dockLabel=dock.querySelector('.dock-label');
function setDock(state){if(dock.dataset.dock===state)return;dock.dataset.dock=state;dockLabel.textContent=state==='locked'?'Magnetically docked':state==='released'?'Released':'Scroll to dock'}
function dockMotion(){
 const layout=story.querySelector('.story-layout');
 const update=self=>setDock(self.isActive?'locked':self.progress>=1?'released':'approach');
 dockTrigger=ScrollTrigger.create({trigger:layout,start:()=> 'top '+(parseFloat(getComputedStyle(dock).top)||32)+'px',end:()=>'+='+Math.max(1,layout.offsetHeight-dock.offsetHeight),invalidateOnRefresh:true,onUpdate:update,onToggle:update,onRefresh:update});
 update(dockTrigger);
}
function storyMotion(){story.classList.add('enhanced');storyActive(0);const bar=story.querySelector('.story-meter i');const progress={value:0};const tween=gsap.fromTo(progress,{value:0},{value:1,ease:'none',onUpdate:()=>{bar.style.transform='scaleX('+progress.value+')';storyActive(Math.min(2,Math.floor(progress.value*3)))},scrollTrigger:{trigger:'.story-layout',start:'top 58%',end:'bottom 68%',scrub:.85,invalidateOnRefresh:true}});scrollTweens.push(tween);dockMotion();}
const hapticButton=document.getElementById('haptics');let haptics=false;
const canVibrate=typeof navigator.vibrate==='function'&&matchMedia('(pointer:coarse)').matches;
if(!canVibrate)hapticButton.hidden=true;
function pulse(ms=12){if(haptics&&canVibrate&&!media.matches){try{navigator.vibrate(ms)}catch{}}}
hapticButton.addEventListener('click',()=>{haptics=!haptics;hapticButton.setAttribute('aria-pressed',String(haptics));hapticButton.textContent='Haptics: '+(haptics?'on':'off');if(haptics)pulse();else if(canVibrate)navigator.vibrate(0)});
document.addEventListener('click',event=>{if(event.target instanceof Element&&event.target.closest('button,a.button')&&!event.target.closest('#haptics,#clarify'))pulse()});
function counts(){document.getElementById('count-confirmed').textContent=clarified?'3':'2';document.getElementById('count-unclear').textContent=clarified?'0':'1'}
function resetDemo(){if(feedback){feedback.kill();feedback=null;if(gsap)gsap.set('#deadline',{clearProps:'transform,backgroundColor'})}clarified=false;counts();document.getElementById('deadline-title').textContent='Exact deadline';document.getElementById('deadline-quote').textContent='“We need it soon”';const tag=document.getElementById('deadline-tag');tag.textContent='UNCLEAR';tag.className='tag unclear';document.getElementById('clarify').textContent='Try a clarification: deadline 15 February 2027 →';document.getElementById('demo-note').textContent='Illustrative output · no inference requests or personal data.'}
function clean(){if(dockTrigger){dockTrigger.kill();dockTrigger=null}setDock('approach');story.classList.remove('enhanced');storyActive(-1);story.querySelector('.story-meter i').style.transform='';if(tl)tl.kill();if(feedback)feedback.kill();scrollTweens.forEach(t=>{if(t.scrollTrigger)t.scrollTrigger.kill();t.kill()});scrollTweens=[];if(gsap)gsap.set('.intro > *, .board, .card, .flow-path, .step, .pipeline span, .hybrid-summary span',{clearProps:'opacity,visibility,transform,strokeDasharray,strokeDashoffset,backgroundColor'});}
function animate(){clean();if(media.matches||!gsap){document.getElementById('motion-note').textContent=media.matches?'Reduced motion is enabled.':'Static preview: animation library unavailable.';return}document.getElementById('motion-note').textContent='GSAP motion · respects reduced-motion preferences.';tl=gsap.timeline({defaults:{duration:.78,ease:'power3.out'}});tl.from('.intro > *',{y:16,opacity:0,stagger:.10}).from('.board',{y:12,opacity:0,scale:.985},'-=.58');const path=document.querySelector('.flow-path'),len=path.getTotalLength();tl.fromTo(path,{strokeDasharray:len,strokeDashoffset:len},{strokeDashoffset:0,duration:.55},'-=.18').from('.pipeline span',{opacity:0,y:5,duration:.38,stagger:.11},'-=.12').from('.card',{y:8,opacity:0,duration:.50,stagger:.11},'-=.1');{tl.from('.hybrid-summary span',{opacity:0,y:5,duration:.40,stagger:.09},'-=.12')}if(ScrollTrigger){gsap.registerPlugin(ScrollTrigger);storyMotion();document.querySelectorAll('.step').forEach((el,i)=>scrollTweens.push(gsap.from(el,{y:18,opacity:0,duration:.8,delay:i*.11,scrollTrigger:{trigger:el,start:'top 95%',once:true}})))}}
document.getElementById('replay').addEventListener('click',animate);media.addEventListener('change',()=>{if(media.matches&&canVibrate)navigator.vibrate(0);animate()});document.getElementById('clarify').addEventListener('click',()=>{if(clarified){resetDemo();pulse();return}clarified=true;counts();pulse(18);document.getElementById('deadline-title').textContent='Deadline · 15 February 2027';document.getElementById('deadline-quote').textContent='“15 February 2027” (approved answer)';const tag=document.getElementById('deadline-tag');tag.className='tag';tag.textContent='CONFIRMED';document.getElementById('clarify').textContent='Reset sample ↻';document.getElementById('demo-note').textContent='One approved answer resolved the deadline. The budget and scope remain unchanged.';if(gsap&&!media.matches){if(feedback)feedback.kill();feedback=gsap.fromTo('#deadline',{scale:.985,backgroundColor:'#e0ecdf'},{scale:1,backgroundColor:'var(--card)',duration:.46,ease:'power2.out',clearProps:'transform,backgroundColor',overwrite:'auto'})}});resetDemo();animate();
})();
