// Each sentence has a board snapshot. Playback, seeking and silent study
// all use the same sequence, including sentences added by a later search.
import { $, stored, store } from './ui.js';

const audio = new Audio();
const enabled = () => $('voice').checked;
const inGame = () => document.body.dataset.mode === 'play';
const display = cue => document.dispatchEvent(new CustomEvent('coach-cue', { detail:cue }));
const track = [];
let index = -1;
let generation = 0;
let running = false;
let finish = null;
let queue = Promise.resolve();

async function fetchSpeech(text) {
  const res = await fetch('/api/speak', {
    method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error('voice is unavailable');
  return res.blob();
}

function playBlob(blob, cue, mine) {
  const url = URL.createObjectURL(blob);
  return new Promise(resolve => {
    function done() {
      if (finish !== done) return;
      finish = null;
      audio.onplaying = audio.onended = audio.onerror = null;
      URL.revokeObjectURL(url);
      resolve();
    }
    finish = done;
    audio.onplaying = () => {
      if (generation === mine && finish === done) display(cue);
    };
    audio.onended = audio.onerror = done;
    audio.src = url;
    audio.playbackRate = Number($('pace').value);
    audio.play().catch(done);
  });
}

function controls() {
  $('stepCount').textContent = track.length ? `Step ${index+1} of ${track.length}` : '';
  $('backCue').disabled = index <= 0;
  $('nextCue').disabled = index >= track.length-1;
  $('pauseCue').disabled = $('repeatCue').disabled = !track.length;
  $('pauseCue').textContent = running ? 'Pause' : index === track.length-1 ? 'Restart' : 'Play';
}

function stop() {
  generation++;
  running=false;
  audio.pause();
  finish?.();
  queue=Promise.resolve();
  controls();
}

export function hush() {
  autoplay=true;
  track.length=0;
  index=-1;
  stop();
  display(null);
}

async function playOne(cue,mine,blob) {
  try {
    const data = await (blob || fetchSpeech(cue.text));
    if (generation !== mine) return;
    $('voice-note').textContent='';
    await playBlob(data,cue,mine);
  } catch {
    if (generation === mine) $('voice-note').textContent='Voice unavailable';
  }
}

async function playFrom(start, one=false) {
  stop();
  const mine=generation;
  running=true;
  let coming=null;
  for (let i=start;i<track.length && generation===mine;i++) {
    index=i;
    const current=track[i];
    display(current);
    controls();
    const blob = coming || (enabled() && fetchSpeech(current.text));
    coming = enabled() && !one && !$('manual').checked && track[i+1] ? fetchSpeech(track[i+1].text) : null;
    coming?.catch(()=>{});
    if (blob) await playOne(current,mine,blob);
    if (generation !== mine) return;
    if (one || $('manual').checked) break;
    // Keep the last diagram and caption visible through gaps and after speech.
    await new Promise(resolve=>setTimeout(resolve,enabled()?1100:3500));
  }
  if (generation===mine) {
    running=false;
    controls();
    if (!one && !$('manual').checked && index===track.length-1) {
      document.dispatchEvent(new Event('coach-finished'));
    }
  }
}

function seek(to) {
  if (!track[to]) return;
  playFrom(to,true);
}

export function say(...parts) {
  const cues=parts.filter(Boolean).flatMap(part=>{
    const cue=typeof part==='string' ? {text:part} : part;
    const words=cue.text.replace(/(material|checkmate in \d+): [^.]*\./,'$1.').trim();
    return (/[.!?]$/.test(words)?words:words+'.').split(/(?<=[.!?])\s+/)
      .map(text=>({...cue,text:text.slice(0,600)}));
  });
  if (!cues.length) return Promise.resolve();
  const start=track.length;
  track.push(...cues);
  if (inGame()) {
    if (index < 0) {
      index=0;
      if (enabled()) return playFrom(0);
      display(track[0]);
    } else if (!running && autoplay && enabled() && !$('manual').checked && index===start-1) {
      return playFrom(start);
    }
    controls();
    return Promise.resolve();
  }
  if (!enabled()) return Promise.resolve();
  const mine=generation;
  queue=queue.then(async()=>{
    for (const cue of cues) {
      if (generation!==mine) return;
      await playOne(cue,mine);
    }
    if (generation===mine) display(null);
  });
  return queue;
}

let autoplay=true;
export function inspectCue(cue) {
  stop();
  autoplay=false;
  if (cue && inGame()) document.dispatchEvent(new Event('coach-start'));
  display(cue);
  if (inGame()) $('analysisHead').parentElement.scrollIntoView({block:'nearest'});
}

export function initVoice() {
  $('voice').checked=stored('voice',true);
  $('pace').value=stored('pace','1');
  $('manual').checked=stored('manual',false);
  $('manual').onchange=()=>store('manual',$('manual').checked);
  $('pace').onchange=()=>{
    store('pace',$('pace').value);
    audio.playbackRate=Number($('pace').value);
  };
  $('voice').onchange=()=>{
    store('voice',enabled());
    if (!enabled()) {
      stop();
      if (!inGame()) display(null);
    } else if (inGame() && track[index]) playFrom(index);
  };
  $('pauseCue').onclick=()=>{
    autoplay=!running;
    if (running) stop();
    else playFrom(index===track.length-1 ? 0 : Math.max(0,index));
  };
  $('backCue').onclick=()=>{autoplay=false;seek(index-1);};
  $('nextCue').onclick=()=>{autoplay=false;seek(index+1);};
  $('repeatCue').onclick=()=>{autoplay=false;seek(index);};
  $('syncBoard').onclick=()=>inspectCue(null);
  $('again').onclick=()=>{
    if (!enabled()) {
      $('voice').checked=true;
      store('voice',true);
    }
    if (inGame()) {
      autoplay=true;
      if (track.length) {
        document.dispatchEvent(new Event('coach-start'));
        playFrom(0);
      }
    } else {
      const words=[...track];
      hush();
      say(...words);
    }
  };
  controls();
}
