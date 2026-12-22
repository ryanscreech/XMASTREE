(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const paths = {
    info:'M12 11v6 M12 7v.2 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
    download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
    reset:'M3 4v6h6 M4 9a9 9 0 1 1 1 9',
    orbit:'M8 8c-8 1-8 7 1 8h6m-3-3 3 3-3 3M16 8c7 1 8 5 3 7M12 5v5',
    bolt:'M14 2 4 14h7l-1 8 10-12h-7z',
    gauge:'M3 18a10 10 0 1 1 18 0M12 15l5-6M12 15v.2',
    star:'M12 2l3 6.4 7 1-5 5 1.1 7-6.1-3.3-6.1 3.3L7 14.4l-5-5 7-1z',
    prev:'M5 5v14M19 5 8 12l11 7z', next:'M19 5v14M5 5l11 7-11 7z',
    repeat:'M3 11V8a2 2 0 0 1 2-2h15l-3-3M20 6l-3 3M21 13v3a2 2 0 0 1-2 2H4l3 3M4 18l3-3',
    play:'M6 4v16l13-8z', pause:'M6 5h4v14H6z M14 5h4v14h-4z',
    close:'M6 6l12 12M6 18 18 6',
    cursor:'M4 3l6 17 2-7 8-2z'
  };
  function icon(name) {
    const fill = ['pause','play','prev','next'].includes(name) ? 'currentColor' : 'none';
    return `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
  }
  document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));

  // Each mini artwork is a time-by-height exposure of the actual show.
  const decode = str => Uint8Array.from(atob(str), ch => ch.charCodeAt(0));
  const frameSize = (model.leds.length + 1) * 3;
  function thumbnail(data) {
    const art = document.createElement('canvas');
    art.width = art.height = 120;
    art.style.cssText = 'width:var(--art-size,48px);height:var(--art-size,48px);border-radius:8px;flex:none';
    art.setAttribute('aria-hidden','true');
    const ctx = art.getContext('2d');
    ctx.fillStyle = '#080d12';
    ctx.fillRect(0,0,120,120);
    ctx.globalCompositeOperation = 'lighter';
    for (let x=0; x<120; x+=3) {
      const t = Math.floor(x/120 * data.length/frameSize);
      for (let band=0; band<21; band++) {
        const start = t*frameSize + 30*band;
        const colors = [0,0,0];
        for (let j=start; j<start+30; j+=3) {
          for (let c=0; c<3; c++) colors[c] = Math.max(colors[c],data[j+c]);
        }
        const level = Math.max(...colors);
        if (!level) continue;
        const y = 116-band*5.6, radius = 12;
        const glow = ctx.createRadialGradient(x,y,0,x,y,radius);
        const color = colors.map(v=>Math.round(255*(v/level)**1.7)).join(',');
        glow.addColorStop(0,'rgba('+color+','+Math.min(.68,(level/155)**2 * .25)+')');
        glow.addColorStop(1,'rgba('+color+',0)');
        ctx.fillStyle = glow;
        ctx.fillRect(x-radius,y-radius,24,24);
        if ((band*17+x*31)%29===0 && level>52) {
          ctx.fillStyle = '#ffeecd';
          ctx.beginPath();
          ctx.arc(x,y,1.8,0,Math.PI*2);
          ctx.fill();
        }
      }
    }
    return art;
  }

  const tree = createTree($('tree'), model.leds, () => { if (output) draw(); });
  const inspector = createInspector($('leds'), model.leds, selectLed);
  const seek = $('seek');
  let show, data, count, frame, raw, output, energy;
  let selected = -1, mode = 'strip', playing = false, loop = true;
  let position = 0, lastTick = 0, rate = 1, request;
  const pad = n => String(n).padStart(2,'0');
  const seconds = t => Math.floor(t/60)+':'+pad(Math.floor(t)%60);
  const percent = n => Math.round(100*n)+'%';
  const pressed = (id,on) => $(id).setAttribute('aria-pressed', String(on));

  const buttons = model.shows.map((item,i) => {
    const button = document.createElement('button');
    const label = document.createElement('span');
    label.textContent = item.name;
    const duration = document.createElement('small');
    const preview = decode(item.frames);
    duration.textContent = seconds(preview.length/frameSize/item.fps);
    if (item.previewOnly) duration.textContent += ' · Preview only';
    else if (item.once) duration.textContent += ' · Once';
    button.dataset.caption = duration.textContent;
    label.append(duration);
    button.append(thumbnail(preview),label);
    button.title = item.description;
    button.addEventListener('click',()=>{choose(i);});
    $('shows').append(button);
    return button;
  });

  // #<slug> selects a show. A missing or unknown slug falls back to the first show.
  const hashSlug = () => typeof location === 'undefined' ? '' : location.hash.slice(1);
  const showIndex = slug => Math.max(0, model.shows.findIndex(item => item.id === slug));
  function setHash(slug) {
    try {
      if (typeof history !== 'undefined') history.replaceState(null,'','#'+slug);
    } catch (error) {
      // Some browsers refuse history changes on file:// pages. The show still plays.
    }
  }
  if (typeof window !== 'undefined') window.addEventListener('hashchange',()=>{
    const i = showIndex(hashSlug());
    if (model.shows[i] !== show) choose(i);
  });

  function selectLed(index) {
    selected = index;
    draw();
  }
  function draw() {
    const wall = tree.draw(output.rgb,selected);
    // Two significant figures at most: the model is not good enough for more.
    const lux = v => !v ? '0' : v < .005 ? '<0.01' : v < .095 ? v.toFixed(2) : v < 9.5 ? v.toFixed(1) : String(Math.round(v));
    $('luxPeak').textContent = wall ? lux(wall.peak)+' lux' : '…';
    $('luxMean').textContent = wall ? lux(wall.mean)+' lux' : '…';
    inspector.draw(output.rgb,selected,mode);
    const detail = $('detail');
    if (selected < 0) {
      if (detail.dataset.index !== '-1') {
        detail.innerHTML = icon('cursor')+' Select a light to inspect its colour and height';
      }
    } else {
      const led = model.leds[selected];
      const rgb = bytes => bytes.slice(3*selected,3*selected+3).join(', ');
      detail.textContent = 'LED '+led.n+' · '+led.y.toFixed(2)+' m · RGB '+rgb(raw)+' → '+rgb(output.rgb);
      detail.title = 'Requested RGB → simulated RGB';
    }
    detail.dataset.index = String(selected);
    if (selected < 0) detail.removeAttribute('title');
  }
  function render(index,force=false) {
    if (!force && frame===index) return;
    frame = index;
    raw = data.subarray(frame*frameSize,(frame+1)*frameSize);
    output = simulate(raw);
    draw();
    seek.value = frame;
    seek.setAttribute('aria-valuetext','Frame '+(frame+1)+' of '+count);
    seek.style.setProperty('--progress',percent(frame/(count-1)));
    $('elapsed').textContent = seconds(frame/show.fps);
    $('meta').textContent = 'Frame '+(frame+1)+' / '+count+' · '+show.fps+' fps nominal';
    $('current').textContent = output.current;
    $('current').title = output.demand+' mA before limiting';
    $('scale').textContent = percent(output.scale);
    $('pwm').textContent = percent(output.pwm);
    const bars = [output.current/1500,output.scale,output.pwm];
    document.querySelectorAll('.meter b').forEach((bar,i)=>bar.style.width=percent(bars[i]));
  }

  function waveform() {
    const canvas = $('wave');
    const width = canvas.width = Math.round(canvas.clientWidth*2);
    const height = canvas.height = Math.round(canvas.clientHeight*2);
    const ctx = canvas.getContext('2d');
    const max = Math.max(1,...energy);
    ctx.fillStyle = 'rgba(223,198,152,.46)';
    for (let x=0; x<width; x+=7) {
      const h = Math.max(3,energy[Math.floor(x*count/width)]/max * height);
      ctx.fillRect(x,(height-h)/2,3,h);
    }
  }
  const favourites = new Set();
  try {
    for (const id of JSON.parse(localStorage.getItem('tree.favourites') || '[]')) favourites.add(id);
  } catch {} // Private file views may only support session favourites.
  const group = item => item.sequence || (item.id.endsWith('-bright') ? 'Bright' :
    item.id==='calibration' ? 'Diagnostics' : 'Standalone');
  for (const name of new Set(model.shows.map(group))) $('group').add(new Option(name,name));
  let visible = [];
  function filter() {
    const query = $('search').value.trim().toLowerCase();
    const category = $('group').value;
    visible = [];
    buttons.forEach((button,i)=>{
      const item = model.shows[i];
      const match = !category || (category==='*' ? favourites.has(item.id) : category===group(item));
      button.hidden = !match || !item.name.toLowerCase().includes(query);
      if (!button.hidden) visible.push(i);
      button.querySelector('small').textContent = (favourites.has(item.id) ? '★ ' : '') + button.dataset.caption;
    });
    $('empty').hidden = !!visible.length;
    $('back').disabled = $('forward').disabled = !visible.length;
    pressed('favourite',favourites.has(show.id));
  }
  $('search').oninput = $('group').onchange = filter;
  $('favourite').onclick = ()=>{
    if (favourites.has(show.id)) favourites.delete(show.id);
    else favourites.add(show.id);
    try { localStorage.setItem('tree.favourites',JSON.stringify([...favourites])); } catch {}
    filter();
  };
  function move(step) {
    let index = visible.indexOf(model.shows.indexOf(show));
    if (index<0 && step<0) index=0;
    choose(visible[(index+step+visible.length)%visible.length]);
  }
  $('back').onclick = ()=>move(-1);
  $('forward').onclick = ()=>move(1);

  // Rotate the six RGB hue sectors, preserving channel extrema before gain.
  function transform(bytes, offset, star, tune) {
    const gain = (star ? tune.star : tune.tree)/100;
    let [r,g,b] = bytes.subarray(offset,offset+3);
    const hi = Math.max(r,g,b), lo = Math.min(r,g,b), d = hi-lo;
    if (!star && tune.hue && d) {
      const sector = hi===r ? (g-b)/d : hi===g ? 2+(b-r)/d : 4+(r-g)/d;
      const h = (sector+12+tune.hue/60)%6;
      const mid = lo+d*(1-Math.abs(h%2-1));
      [r,g,b] = [[hi,mid,lo],[mid,hi,lo],[lo,hi,mid],[lo,mid,hi],[mid,lo,hi],[hi,lo,mid]][Math.floor(h)];
    }
    bytes.set([r,g,b].map(v=>Math.min(255,Math.round(v*gain+1e-10))),offset);
  }
  const adjustments = new Map();
  const defaults = {tree:100,star:100,hue:0};
  function tuneScene() {
    const tune = adjustments.get(show.id) || defaults;
    for (const key of Object.keys(defaults)) {
      $(key+'Tune').value = tune[key];
      $(key+'Value').textContent = tune[key]+(key==='hue'?'°':'%');
    }
    const changed = Object.keys(defaults).some(key=>tune[key]!==defaults[key]);
    $('adjusted').disabled = show.previewOnly || !changed;
    $('restore').disabled = !changed;
    const colours = show.colors.map((hex,i)=>{
      const rgb = Uint8Array.from(hex.match(/../g),v=>parseInt(v,16));
      transform(rgb,0,false,tune);
      return 'rgb('+rgb.join(',')+') '+percent(i/show.colors.length)+' '+percent((i+1)/show.colors.length);
    });
    $('swatches').style.background = 'linear-gradient(to right,'+colours.join(',')+')';
    data = decode(show.frames);
    const totals = {peak:0,sum:0,limited:0,min:1,pwm:0};
    energy = Array.from({length:count},(_,j)=>{
      const row = data.subarray(j*frameSize,(j+1)*frameSize);
      if (changed) for (let k=0;k<frameSize;k+=3) transform(row,k,k===frameSize-3,tune);
      const result = simulate(row);
      totals.peak = Math.max(totals.peak,result.demand);
      totals.sum += result.current;
      totals.limited += Number(result.scale<1);
      totals.min = Math.min(totals.min,result.scale);
      totals.pwm = Math.max(totals.pwm,result.pwm);
      return row.reduce((s,v)=>s+v*v,0);
    });
    $('summary').textContent = 'Simulation · '+totals.peak+' mA peak demand · '+
      Math.round(totals.sum/count)+' mA mean after limiting · '+totals.limited+'/'+count+
      ' frames limited · '+percent(totals.min)+' minimum scale · '+percent(totals.pwm)+' peak star PWM';
    render(Math.floor(position),true);
    waveform();
  }
  for (const key of Object.keys(defaults)) $(key+'Tune').oninput = e=>{
    adjustments.set(show.id,{...(adjustments.get(show.id)||defaults),[key]:e.target.valueAsNumber});
    tuneScene();
  };
  $('restore').onclick = ()=>{adjustments.delete(show.id); tuneScene();};

  let queue = [];
  $('sequence').onclick = ()=>{
    const stages = model.shows.filter(s=>s.sequence===show.sequence && s.stage).sort((a,b)=>a.stage-b.stage);
    queue = stages.map(s=>model.shows.indexOf(s));
    choose(queue.shift(),true);
    play(true);
  };

  function choose(i, sequencing=false) {
    if (!sequencing) queue = [];
    if (show || hashSlug()) setHash(model.shows[i].id);
    show = model.shows[i];
    count = atob(show.frames).length/frameSize;
    loop = !sequencing && !show.once;
    pressed('loop',loop);
    $('title').textContent = show.name+(show.previewOnly?' · Preview only':'');
    $('sequence').hidden = !show.sequence || !model.shows.some(s=>s.sequence===show.sequence && s.stage);
    $('export').disabled = !!show.previewOnly;
    filter();
    if (buttons[i].hidden) {
      $('search').value = $('group').value = '';
      filter();
    }
    const list = $('shows');
    const top = buttons[i].offsetTop;
    if (top<list.scrollTop || top+buttons[i].offsetHeight>list.scrollTop+list.clientHeight)
      list.scrollTop = top;
    buttons.forEach((b,n)=>b.setAttribute('aria-pressed',String(n===i)));
    $('duration').textContent = seconds(count/show.fps);
    $('desc').textContent = show.description;
    $('export').title = 'Download '+show.name+' · 211 × 1 GIF';
    seek.max = count-1;
    position = 0;
    lastTick = performance.now();
    tuneScene();
  }

  function tick(now) {
    position += Math.max(0,now-lastTick)*rate*show.fps/1000;
    lastTick = now;
    if (position >= count && !loop) {
      if (queue.length) {
        choose(queue.shift(),true);
        request = requestAnimationFrame(tick);
      } else goTo(count-1);
      return;
    }
    position %= count;
    render(Math.floor(position));
    request = requestAnimationFrame(tick);
  }
  function play(on) {
    cancelAnimationFrame(request);
    playing = on;
    if (playing) {
      if (frame===count-1 && !loop) {
        position = 0;
        render(0);
      }
      lastTick = performance.now();
      request = requestAnimationFrame(tick);
    }
    const name = playing ? 'Pause' : 'Play';
    $('play').innerHTML = icon(name.toLowerCase());
    $('play').setAttribute('aria-label',name);
    $('play').title = name+' (Space)';
  }
  function goTo(index) {
    play(false);
    position = loop ? (index+count)%count : Math.max(0,Math.min(index,count-1));
    render(position);
  }
  $('prev').onclick = () => goTo(frame-1);
  $('next').onclick = () => goTo(frame+1);
  $('play').onclick = () => play(!playing);
  $('loop').onclick = () => {queue=[]; pressed('loop',loop=!loop);};
  $('speed').onchange = e => {
    lastTick = performance.now();
    rate = Number(e.target.value);
  };
  seek.oninput = () => goTo(seek.valueAsNumber);
  $('reset').onclick = () => tree.reset();
  $('info').onclick = () => $('about').showModal();
  for (const id of ['strip','map']) $(id).onclick = () => {
    mode = id;
    pressed('map',id==='map');
    pressed('strip',id==='strip');
    draw();
  };
  for (const id of ['withTree','wallOnly']) $(id).onclick = () => {
    tree.showWallOnly(id==='wallOnly');
    pressed('withTree',id==='withTree');
    pressed('wallOnly',id==='wallOnly');
    draw();
  };
  let darkRoom = false;
  $('darkRoom').onclick = () => {
    pressed('darkRoom',darkRoom=!darkRoom);
    tree.showDarkRoom(darkRoom);
    draw();
  };
  $('export').onclick = ()=>download(false);
  $('adjusted').onclick = ()=>download(true);
  function download(adjusted) {
    if (show.previewOnly) return;
    const bytes = decode(show.gif);
    if (adjusted) {
      const tune = adjustments.get(show.id);
      for (let i=0;i<256;i++) transform(bytes,13+i*3,i>=model.starStart,tune);
    }
    const file = new Blob([bytes],{type:'image/gif'});
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = show.id+(adjusted?'-adjusted':'')+'.gif';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  };
  document.addEventListener('keydown',e=>{
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || $('about').open) return;
    if (e.target.matches('input,select,textarea,#leds')) return;
    if (e.key==='Escape') selectLed(-1);
    else if (e.key==='ArrowLeft') goTo(frame-1);
    else if (e.key==='ArrowRight') goTo(frame+1);
    else if (e.code==='Space' && !e.target.closest('button')) play(!playing);
    else return;
    e.preventDefault();
  });
  choose(showIndex(hashSlug()));
  play(!matchMedia('(prefers-reduced-motion: reduce)').matches);
  const observer = new ResizeObserver(()=>{draw();waveform();});
  ['tree','leds','wave'].forEach(id=>observer.observe($(id)));
})();
