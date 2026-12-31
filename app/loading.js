'use strict';

const sizes = {"main.dart.js":3757699,"canvaskit/canvaskit.wasm":7284602,"canvaskit/chromium/canvaskit.wasm":5428806,"assets/packages/flutter_scene/flutter_scene_generated/opengl_es/material.physical.cd85c4c6.shaderbundle":2283720,"assets/packages/flutter_scene/flutter_scene_generated/opengl_es/shaderbundle.base.9b7be096.shaderbundle":1711264};

const byId = (id) => document.getElementById(id);
const wait = byId('wait');
const tape = wait.querySelector('.tape');
const room = wait.querySelector('.room');
const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, value); } catch { } };

const states = {
  building: ['Montando o quarto', ''],
  slow: ['Abrindo o Cabe?', 'A primeira vez demora mais. Pode deixar esta aba aberta.'],
  error: ['O Cabe? não terminou de abrir', 'Confira a internet e tente de novo.', 'Tentar de novo', 'error'],
  flat: ['Este navegador não mostra o 3D', 'Atualize o navegador ou abra o Cabe? em outro, como Chrome, Edge, Firefox ou Safari.', 'Baixar o Cabe?', 'flat'],
};

function show(name) {
  const [title, more, act, state = name === 'building' ? 'building' : 'loading'] = states[name];
  byId('title').textContent = title;
  if (name === 'building' && !tape.hidden) setTape(1);
  if (name !== 'building') byId('more').textContent = more;
  wait.dataset.state = state;
  const button = byId('act');
  button.hidden = !act || (name === 'flat' && iphone);
  if (act) {
    button.textContent = act;
    button.href = name === 'error' ? location.href : '/#baixar';
  }
}

const received = {};
let lastArrival = Date.now();

function arrived(url, bytes) {
  lastArrival = Date.now();
  const name = Object.keys(sizes).find((each) => url.split('?')[0].endsWith(each));
  if (!name) return;
  received[name] = Math.min(bytes, sizes[name]);
  draw();
}

function draw() {
  const engine = Object.keys(received).find((name) => name.endsWith('.wasm'))
    ?? (navigator.userAgentData ? 'canvaskit/chromium/canvaskit.wasm' : 'canvaskit/canvaskit.wasm');
  const needed = Object.keys(sizes).filter((name) => !name.endsWith('.wasm') || name === engine);
  const total = needed.reduce((sum, name) => sum + sizes[name], 0);
  if (!total) return;
  const part = needed.reduce((sum, name) => sum + (received[name] ?? 0), 0) / total;
  tape.hidden = false;
  setTape(part);
  if (part >= 1 && wait.dataset.state === 'loading') show('building');
}

function setTape(part) {
  const percent = Math.floor(part * 100);
  tape.querySelector('.blade').style.setProperty('--at', part);
  tape.querySelector('.case').textContent = percent + '%';
  tape.setAttribute('aria-valuenow', percent);
}

function watchDownloads() {
  const plain = window.fetch.bind(window);
  window.fetch = async (input, options) => {
    const response = await plain(input, options);
    const url = response.url;
    if (!response.ok || !response.body) return response;
    let bytes = 0;
    const counted = response.body.pipeThrough(new TransformStream({
      transform(chunk, controller) {
        bytes += chunk.byteLength;
        arrived(url, bytes);
        controller.enqueue(chunk);
      },
    }));
    return new Response(counted, { status: response.status, statusText: response.statusText, headers: response.headers });
  };
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) arrived(entry.name, entry.decodedBodySize);
  }).observe({ type: 'resource', buffered: true });
}

window.closeSplash = () => {
  if (wait.classList.contains('gone')) return;
  write('cabe.opened', '1');
  wait.classList.add('gone');
  setTimeout(() => wait.remove(), 250);
};

window.savePng = (png, fileName) => {
  const link = document.createElement('a');
  link.href = png;
  link.download = fileName;
  link.click();
};

window.keepPhoto = (png) => {
  const image = new Image();
  image.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(image.width, window.photoWidth ?? 720);
    canvas.height = Math.round(image.height * canvas.width / image.width);
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    write('cabe.photo', canvas.toDataURL('image/webp', 0.85));
  };
  image.src = png;
};

function offerAndroid() {
  if (!/Android/.test(navigator.userAgent) || read('cabe.noBanner')) return;
  const banner = byId('android');
  banner.hidden = false;
  document.documentElement.style.setProperty('--top', '48px');
  banner.querySelector('button').onclick = () => {
    write('cabe.noBanner', '1');
    banner.hidden = true;
    document.documentElement.style.setProperty('--top', '0px');
  };
}

/* The first opening holds the page while the graphics programs are built. Built here beforehand, on a canvas of its
   own and without asking for the result, they are found ready by the engine and the page keeps answering. */
async function prepareGraphics() {
  const gl = document.createElement('canvas').getContext('webgl2');
  const parallel = gl && gl.getExtension('KHR_parallel_shader_compile');
  if (!parallel) return;
  const reply = await fetch('programs.json?v=1798746249882');
  if (!reply.ok) return;
  const programs = await reply.json();
  const pending = programs.map((each) => {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, each.v], [gl.FRAGMENT_SHADER, each.f]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    for (const [at, name] of each.a) gl.bindAttribLocation(program, at, name);
    gl.linkProgram(program);
    return program;
  });
  await new Promise((done) => {
    const look = () => pending.every((p) => gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR)) ? done() : requestAnimationFrame(look);
    look();
  });
}

/* The picture ends before the shadow of the room does. Only what is faint is faded near the edges, so nothing of the
   room itself is lost, also in a picture kept from an earlier visit. */
function showRoom(source) {
  const image = new Image();
  image.onload = () => {
    const canvas = document.createElement('canvas');
    const { width, height } = image;
    canvas.width = width;
    canvas.height = height;
    const paint = canvas.getContext('2d');
    paint.drawImage(image, 0, 0);
    const picture = paint.getImageData(0, 0, width, height);
    const reach = width * 0.09;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const at = (y * width + x) * 4 + 3;
        const near = Math.min(x, width - 1 - x, height - 1 - y);
        if (near < reach && picture.data[at] < 64) picture.data[at] *= near / reach;
      }
    }
    paint.putImageData(picture, 0, 0);
    room.src = canvas.toDataURL();
    room.hidden = false;
  };
  image.src = source;
}

function start() {
  offerAndroid();
  const photo = read('cabe.photo');
  const returning = read('cabe.opened') !== null;
  if (photo || !returning) {
    showRoom(photo ?? 'first-room.webp');
  }
  if (!document.createElement('canvas').getContext('webgl2')) {
    show('flat');
    return;
  }
  watchDownloads();
  window.graphicsReady = prepareGraphics().catch(() => {});
  // Said over whatever the title says by then, as long as the room is not on screen.
  if (!returning) {
    setTimeout(() => {
      if (wait.isConnected && (wait.dataset.state === 'loading' || wait.dataset.state === 'building')) {
        byId('more').textContent = states.slow[1];
      }
    }, 8000);
  }
  const script = document.createElement('script');
  script.src = 'flutter_bootstrap.js?v=1798746249882';
  script.onerror = () => show('error');
  document.body.append(script);
  const guard = setInterval(() => {
    if (!wait.isConnected || window.appStarted) return clearInterval(guard);
    if (Date.now() - lastArrival > 30000) show('error');
  }, 1000);
}

window.addEventListener('flutter-first-frame', () => {
  window.appStarted = true;
  if (wait.isConnected) show('building');
});

start();
