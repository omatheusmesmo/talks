/*
 * O computador vivo dos slides: um emulador de NES em Java, compilado para WebAssembly, com um jogo próprio.
 *
 * Um slide liga a máquina com data-machine="play | step | beam | trace". Os controles são atributos data-*
 * descritos no AGENTS.md. A máquina é uma só: cada slide recebe um cartucho novo, então o que a plateia
 * quebrou em um slide não chega no próximo.
 */
(() => {
  const BASE = new URL("selfmat-nes/", document.currentScript.src).href;
  const PT = document.documentElement.lang.startsWith("pt");
  const say = (pt, en) => (PT ? pt : en);

  const ORDER = { INSERT: 0, FRAMES: 1, PRESS: 2, STEP: 3, DOTS: 4, POKE: 5, PATCH: 6, FOLLOW: 7, GO_TO: 9, NAME: 10 };
  const STATE = { PC: 0, A: 1, X: 2, Y: 3, SP: 4, FLAGS: 5, LINE: 6, DOT: 7, CYCLES: 8, CRASHED: 10, MOMENTS: 16, VARIABLES: 32 };
  const VARIABLES_START = 0x10;
  const PICTURE = 1;
  const SOUND = 2;
  const MEMORY = 4;
  const PAD = { a: 1, left: 64, right: 128 };
  const WIDTH = 256;
  const HEIGHT = 240;
  const FRAME_MS = 1000 / 60.0988;
  const DOTS_PER_FRAME = 341 * 262;
  const DOTS_PER_MS = 5369.318;
  const SAMPLE_RATE = 44100;
  const PROGRAM = 0xc000;
  const SLOW_MOTION = 120;

  const speakerView = /receiver|postMessageEvents/i.test(location.search);
  const colors = [];
  const pixels = new Uint8Array(WIDTH * HEIGHT);
  const wave = new Float32Array(2048);
  let memory = "";
  let game;
  let order;
  let slide;
  let mode;
  let playing = false;
  let loud = false;
  let pad = 0;
  let padConnected = true;
  let cyclesBefore = 0;
  let lastCycles = 0;
  let pace = 0;
  let debt = 0;
  let lastTime = 0;
  let beamDots = 0;
  let landing;
  let audio;
  let audioTime = 0;
  const timeouts = [];
  const heat = new Float32Array(2048);

  const all = (selector) => (slide ? [...slide.querySelectorAll(selector)] : []);
  const hex = (value, size = 2) => value.toString(16).toUpperCase().padStart(size, "0");
  const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const number = (value, digits = 0) =>
    value.toLocaleString(PT ? "pt-BR" : "en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });

  /* ---------- A conversa com o Java ---------- */

  const page = {
    order: [0, 0, 0],
    colors,
    state: new Float64Array(64),
    text: "",
    ready(callback) {
      order = callback;
      if (game) start();
    },
    rows(text) {
      for (let at = 0; at < text.length; at += 1 + WIDTH / 2) {
        let pixel = text.charCodeAt(at) * WIDTH;
        for (let i = 1; i <= WIDTH / 2; i++) {
          const pair = text.charCodeAt(at + i);
          pixels[pixel++] = pair & 63;
          pixels[pixel++] = pair >> 6;
        }
      }
    },
    sound(text) {
      hear(text);
    },
    memory(text) {
      for (let i = 0; i < text.length; i++) {
        if (memory && text.charCodeAt(i) !== memory.charCodeAt(i)) heat[i] = 1;
      }
      memory = text;
    },
  };
  globalThis.machinePage = page;

  function send(what, a = 0, b = 0) {
    page.order[0] = what;
    page.order[1] = a;
    page.order[2] = b;
    order({});
    const cycles = page.state[STATE.CYCLES];
    if (cycles < lastCycles) cyclesBefore += lastCycles;
    lastCycles = cycles;
  }

  const variable = (address) => page.state[STATE.VARIABLES + address - VARIABLES_START];
  const crashed = () => page.state[STATE.CRASHED] === 1;

  function insertCartridge() {
    send(ORDER.INSERT);
    send(ORDER.PRESS, 0);
    send(ORDER.FRAMES, 45, PICTURE | MEMORY);
    heat.fill(0);
    padConnected = true;
    debt = 0;
    all("[data-plug]").forEach((plug) => plug.setAttribute("aria-pressed", "true"));
    all("[data-byte], [data-ram]").forEach(showByte);
  }

  /* ---------- Som ---------- */

  function wakeAudio() {
    audio ??= new AudioContext({ sampleRate: SAMPLE_RATE });
    audio.resume();
  }

  const audible = () => audio && (playing || loud) && mode === "play";

  function hear(text) {
    const samples = new Float32Array(text.length);
    for (let i = 0; i < text.length; i++) samples[i] = (text.charCodeAt(i) - 8192) / 8192;
    if (samples.length >= wave.length) {
      wave.set(samples.subarray(samples.length - wave.length));
    } else {
      wave.copyWithin(0, samples.length);
      wave.set(samples, wave.length - samples.length);
    }
    if (!audible() || !samples.length) return;
    const now = audio.currentTime;
    if (audioTime > now + 0.25) return;
    if (audioTime < now) audioTime = now + 0.05;
    const buffer = audio.createBuffer(1, samples.length, SAMPLE_RATE);
    buffer.copyToChannel(samples, 0);
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.destination);
    source.start(audioTime);
    audioTime += buffer.duration;
  }

  /* ---------- Quem joga: uma pessoa, ou o fantasma enquanto ninguém joga ---------- */

  function ghost() {
    const [x, y, seedX] = [variable(0x10), variable(0x11), variable(0x17)];
    const distance = seedX - x - 4;
    let buttons = Math.abs(distance) > 3 ? (distance > 0 ? PAD.right : PAD.left) : 0;
    if (y === 0xb0 && Math.abs(distance) < 40 && variable(0x16) % 16 < 4) buttons |= PAD.a;
    return buttons;
  }

  function pressButtons() {
    const buttons = !padConnected ? 0 : playing ? pad : ghost();
    send(ORDER.PRESS, buttons);
  }

  function setPlaying(value) {
    playing = value;
    pad = 0;
    all(".crt").forEach((crt) => crt.classList.toggle("playing", value));
  }

  const KEYS = { ArrowLeft: PAD.left, ArrowRight: PAD.right, ArrowUp: PAD.a, " ": PAD.a, z: PAD.a, x: PAD.a };

  function onKey(event, down) {
    if (!playing) return;
    if (event.key === "Escape") {
      if (down) setPlaying(false);
    } else {
      const button = KEYS[event.key] ?? KEYS[event.key.toLowerCase()];
      if (!button) return;
      pad = down ? pad | button : pad & ~button;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  addEventListener("keydown", (event) => onKey(event, true), true);
  addEventListener("keyup", (event) => onKey(event, false), true);

  /* ---------- Desenho ---------- */

  function paintScreen(canvas) {
    const context = canvas.getContext("2d");
    const image = context.createImageData(WIDTH, HEIGHT);
    const beam = canvas.dataset.screen === "beam";
    const end = beam ? Math.max(0, page.state[STATE.LINE]) * WIDTH + Math.min(WIDTH, page.state[STATE.DOT]) : Infinity;
    const words = new Uint32Array(image.data.buffer);
    for (let i = 0; i < pixels.length; i++) {
      const color = colors[pixels[i]] ?? 0;
      const shade = i <= end ? 1 : 0.13;
      words[i] = 0xff000000 | ((color & 255) * shade) << 16 | ((color >> 8 & 255) * shade) << 8 | (color >> 16) * shade;
    }
    context.putImageData(image, 0, 0);
    if (beam && end < pixels.length) {
      context.fillStyle = "#fff";
      context.fillRect((end % WIDTH) - 2, Math.floor(end / WIDTH) - 1, 4, 3);
    }
  }

  function paintMemory(canvas) {
    const context = canvas.getContext("2d");
    const [cell, columns] = [canvas.width / 64, 64];
    const [cold, warm, hot] = [token("--panel"), token("--lilac"), token("--crema")];
    context.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < 2048; i++) {
      const [x, y] = [(i % columns) * cell, Math.floor(i / columns) * cell];
      const layer = (color, alpha) => {
        context.globalAlpha = alpha;
        context.fillStyle = color;
        context.fillRect(x + 1, y + 1, cell - 2, cell - 2);
      };
      layer(cold, 1);
      const value = memory.charCodeAt(i) || 0;
      if (value) layer(warm, 0.15 + (value / 255) * 0.45);
      if (heat[i] > 0.02) layer(hot, heat[i]);
      heat[i] *= 0.9;
    }
    context.globalAlpha = 1;
  }

  function paintWave(canvas) {
    const context = canvas.getContext("2d");
    const { width, height } = canvas;
    let from = 0;
    while (from < 900 && !(wave[from] <= 0 && wave[from + 1] > 0)) from++;
    context.clearRect(0, 0, width, height);
    context.strokeStyle = token("--crema");
    context.lineWidth = 4;
    context.beginPath();
    const shown = 1100;
    for (let i = 0; i < shown; i++) context.lineTo((i / shown) * width, height / 2 - Math.max(-0.46, Math.min(0.46, wave[from + i] * 3)) * height);
    context.stroke();
  }

  function paintCpu() {
    const { state } = page;
    all("[data-register]").forEach((cell) => {
      const name = cell.dataset.register;
      const value = state[STATE[name]];
      const text = name === "FLAGS" ? value.toString(2).padStart(8, "0") : hex(value, name === "PC" ? 4 : 2);
      cell.classList.toggle("changed", cell.textContent !== text);
      if (cell.textContent !== text) cell.textContent = text;
    });
    all("[data-listing]").forEach((list) => {
      let now = game.listing.findIndex(([address]) => address === state[STATE.PC]);
      if (now < 0) now = 0;
      const first = Math.max(0, now - 3);
      list.innerHTML = game.listing
        .slice(first, first + Number(list.dataset.listing))
        .map(([address, code, pt, en], i) => {
          const line = `${hex(address, 4)}  ${code.padEnd(16)}`;
          const comment = say(pt, en);
          return first + i === now
            ? `<b class="now">${line}</b><b>${comment}</b>`
            : `${line}<span>${comment}</span>`;
        })
        .join("\n");
    });
  }

  function paint() {
    all("canvas[data-screen]").forEach(paintScreen);
    all("canvas[data-memory]").forEach(paintMemory);
    all("canvas[data-wave]").forEach(paintWave);
    if (memory) all("[data-ram]").forEach(showByte);
    if (mode === "step") paintCpu();
    all("[data-cycles]").forEach((cell) => (cell.textContent = number(cyclesBefore + lastCycles)));
    all("[data-variable]").forEach((cell) => {
      const [address, format] = cell.dataset.variable.split(" ");
      const value = variable(parseInt(address, 16));
      cell.textContent = format === "signed" ? value - (value > 127 ? 256 : 0) : value;
    });
    all("[data-beam]").forEach((cell) => {
      cell.textContent = `${say("linha", "line")} ${Math.max(0, page.state[STATE.LINE])}, ${say("ponto", "dot")} ${page.state[STATE.DOT]}`;
    });
    all(".crt").forEach((crt) => {
      crt.classList.toggle("crashed", crashed());
      if (crashed()) crt.dataset.crash = `${say("O computador travou.", "The computer crashed.")}\n${page.text}`;
    });
  }

  /* ---------- O tempo ---------- */

  function advance(elapsed, time) {
    if (crashed()) return;
    if (mode === "play") {
      debt = Math.min(debt + elapsed / FRAME_MS, 4);
      const frames = Math.floor(debt);
      if (!frames) return;
      debt -= frames;
      const listening = audible() || slide.querySelector("[data-wave]");
      pressButtons();
      send(ORDER.FRAMES, frames, PICTURE | (listening ? SOUND : 0) | (slide.querySelector("[data-memory], [data-ram]") ? MEMORY : 0));
    } else if (mode === "step" && pace) {
      debt = Math.min(debt + (elapsed / 1000) * pace, pace / 10 + 1);
      const steps = Math.floor(debt);
      if (steps) {
        debt -= steps;
        pressButtons();
        send(ORDER.STEP, steps);
      }
    } else if (mode === "trace" && time > landing) {
      debt = Math.min(debt + elapsed / FRAME_MS, 4);
      const frames = Math.floor(debt);
      debt -= frames;
      if (frames) send(ORDER.FRAMES, frames, PICTURE);
    } else if (mode === "beam" && pace) {
      beamDots += (elapsed / 1000 / pace) * DOTS_PER_FRAME;
      const dots = Math.min(Math.floor(beamDots), DOTS_PER_FRAME * 2);
      beamDots -= Math.floor(beamDots);
      pressButtons();
      if (dots) send(ORDER.DOTS, dots);
    }
  }

  function tick(time) {
    requestAnimationFrame(tick);
    const elapsed = Math.min(time - lastTime, 100);
    lastTime = time;
    if (!mode) return;
    advance(elapsed, time);
    paint();
  }

  /* ---------- Controles dos slides ---------- */

  const offsets = (row) => row.dataset.byte.split(" ").map((name) => game.symbols[name]);
  const patched = new Map();

  function byteValue(row) {
    if (row.dataset.ram) return memory.charCodeAt(parseInt(row.dataset.ram, 16)) || 0;
    const [address] = offsets(row);
    return patched.get(address) ?? page.cartridge[16 + address - PROGRAM];
  }

  function showByte(row) {
    row.querySelector("output").textContent = hex(byteValue(row));
  }

  function changeByte(row, difference) {
    const value = (byteValue(row) + difference) & 255;
    if (row.dataset.ram) {
      const address = parseInt(row.dataset.ram, 16);
      send(ORDER.POKE, address, value);
      memory = memory.slice(0, address) + String.fromCharCode(value) + memory.slice(address + 1);
      heat[address] = 1;
    } else {
      offsets(row).forEach((address) => {
        patched.set(address, value);
        send(ORDER.PATCH, address, value);
      });
    }
    showByte(row);
  }

  function buildByteRow(row) {
    const step = parseInt(row.dataset.step ?? "1", 16);
    const button = (text, label, difference) => {
      const key = document.createElement("button");
      key.type = "button";
      key.textContent = text;
      key.setAttribute("aria-label", `${label}: ${row.firstElementChild.textContent}`);
      key.addEventListener("click", () => changeByte(row, difference));
      return key;
    };
    row.append(button("-", say("diminuir", "decrease"), -step), document.createElement("output"), button("+", say("aumentar", "increase"), step));
  }

  const PLUGS = {
    picture: (on) => send(ORDER.POKE, 0x2001, on ? 0x1e : 0),
    sound: (on) => send(ORDER.POKE, 0x4015, on ? 0x0f : 0),
    clock: (on) => send(ORDER.POKE, 0x2000, on ? 0x90 : 0x10),
    pad: (on) => (padConnected = on),
  };

  const ACTIONS = {
    reset: () => {
      patched.clear();
      insertCartridge();
      if (mode === "step") send(ORDER.GO_TO, game.symbols.read_pad);
    },
    step: () => {
      setPace(0);
      send(ORDER.STEP, 1);
    },
    pace: (value) => setPace(Number(value)),
    goto: (name) => {
      setPace(0);
      send(ORDER.STEP, 1);
      send(ORDER.GO_TO, game.symbols[name]);
    },
    sound: (_, button) => {
      loud = !loud;
      button.setAttribute("aria-pressed", String(loud));
    },
    follow: followPress,
    measure: measureSpeed,
    crash: () => {
      send(ORDER.PATCH, game.symbols.main, 0x02);
    },
  };

  function setPace(value) {
    pace = value;
    debt = 0;
    all("[data-action='pace']").forEach((key) => key.setAttribute("aria-pressed", String(Number(key.value) === value)));
  }

  function followPress() {
    insertCartridge();
    send(ORDER.FOLLOW, game.symbols.next_button, game.symbols.heartbeat);
    clearTimeouts();
    const moments = all("[data-moment]");
    const wait = (moment) => 300 + (page.state[STATE.MOMENTS + moment] / DOTS_PER_MS) * SLOW_MOTION;
    landing = performance.now() + wait(moments.length - 1);
    clearMoments();
    moments.forEach((cell) => {
      const ms = page.state[STATE.MOMENTS + Number(cell.dataset.moment)] / DOTS_PER_MS;
      timeouts.push(setTimeout(() => {
        cell.textContent = `${number(ms, 1)} ms`;
        cell.closest("li").classList.add("on");
      }, wait(Number(cell.dataset.moment))));
    });
  }

  function clearTimeouts() {
    timeouts.splice(0).forEach(clearTimeout);
  }

  function clearMoments() {
    all("[data-moment]").forEach((cell) => {
      cell.textContent = "";
      cell.closest("li").classList.remove("on");
    });
  }

  function measureSpeed(_, button) {
    const cell = slide.querySelector("[data-speed]");
    button.disabled = true;
    cell.textContent = "...";
    setTimeout(() => {
      const before = performance.now();
      let frames = 0;
      while (performance.now() - before < 700) {
        send(ORDER.FRAMES, 30, 0);
        frames += 30;
      }
      const speed = (frames * FRAME_MS) / (performance.now() - before);
      cell.textContent = `${number(speed, 1)}x`;
      button.disabled = false;
    }, 50);
  }

  function onClick(event) {
    if (!order || !mode) return;
    const crt = event.target.closest(".crt");
    const key = event.target.closest("button");
    if (key?.dataset.action) ACTIONS[key.dataset.action](key.value, key);
    if (key?.dataset.plug) {
      const on = key.getAttribute("aria-pressed") !== "true";
      key.setAttribute("aria-pressed", String(on));
      PLUGS[key.dataset.plug](on);
    }
    if (crt && crashed()) {
      ACTIONS.reset();
    } else if (crt && mode === "play") {
      setPlaying(true);
      pad |= PAD.a;
      setTimeout(() => (pad &= ~PAD.a), 120);
    } else if (playing) {
      setPlaying(false);
    }
    const map = event.target.closest("canvas[data-memory]");
    if (map) pokeMap(map, event);
    if (key) key.blur();
  }

  function pokeMap(map, event) {
    const box = map.getBoundingClientRect();
    const column = Math.floor(((event.clientX - box.left) / box.width) * 64);
    const row = Math.floor(((event.clientY - box.top) / box.height) * 32);
    const address = row * 64 + column;
    const value = Math.floor(Math.random() * 256);
    send(ORDER.POKE, address, value);
    heat[address] = 1;
    all("[data-poked]").forEach((cell) => (cell.textContent = `$${hex(address, 4)} = $${hex(value)}`));
  }

  /* ---------- Um byte, muitos significados ---------- */

  function buildMeanings(box) {
    let value = Number(box.dataset.meanings);
    const bits = box.querySelector("[data-bits]");
    const keys = Array.from({ length: 8 }, (_, i) => {
      const key = document.createElement("button");
      key.type = "button";
      key.addEventListener("click", () => {
        value ^= 128 >> i;
        show();
      });
      bits.append(key);
      return key;
    });
    const cell = (name) => box.querySelector(`[data-as="${name}"]`);
    function show() {
      keys.forEach((key, i) => {
        const on = Boolean(value & (128 >> i));
        key.textContent = on ? "1" : "0";
        key.setAttribute("aria-pressed", String(on));
        key.setAttribute("aria-label", `bit ${7 - i}: ${key.textContent}`);
      });
      cell("number").textContent = value;
      cell("java").textContent = value > 127 ? value - 256 : value;
      cell("letter").textContent = value > 32 && value < 127 ? String.fromCharCode(value) : "·";
      cell("dots").replaceChildren(...keys.map((key) => {
        const dot = document.createElement("i");
        dot.className = key.getAttribute("aria-pressed") === "true" ? "on" : "";
        return dot;
      }));
      if (!order) return;
      cell("color").style.background = `#${hex(colors[value & 63], 6)}`;
      send(ORDER.NAME, value);
      cell("instruction").textContent = /^\w{3}$/.test(page.text) ? page.text : "·";
    }
    box.show = show;
    show();
  }

  /* ---------- Entrar e sair de um slide ---------- */

  function enter(section) {
    if (playing) setPlaying(false);
    document.activeElement?.blur?.();
    slide = section;
    loud = false;
    all("[data-action='sound']").forEach((key) => key.setAttribute("aria-pressed", "false"));
    mode = order && section?.dataset.machine;
    if (!mode) return;
    patched.clear();
    insertCartridge();
    setPace(Number(section.dataset.pace ?? 0));
    if (mode === "step") send(ORDER.GO_TO, game.symbols.read_pad);
    all("[data-meanings]").forEach((box) => box.show());
    landing = Infinity;
    clearTimeouts();
    clearMoments();
    paint();
  }

  function start() {
    document.documentElement.classList.add("machine-ready");
    addEventListener("pointerdown", wakeAudio);
    addEventListener("keydown", wakeAudio);
    document.addEventListener("click", onClick);
    Reveal.on("slidechanged", (event) => enter(event.currentSlide));
    const begin = () => {
      enter(Reveal.getCurrentSlide());
      requestAnimationFrame(tick);
    };
    if (Reveal.isReady()) begin();
    else Reveal.on("ready", begin);
  }

  async function load() {
    document.querySelectorAll("[data-byte], [data-ram]").forEach(buildByteRow);
    document.querySelectorAll("[data-meanings]").forEach(buildMeanings);
    if (speakerView || location.protocol === "file:") return;
    const [cartridge, details] = await Promise.all([fetch(`${BASE}piu.nes`), fetch(`${BASE}piu.json`)]);
    page.cartridge = new Uint8Array(await cartridge.arrayBuffer());
    game = await details.json();
    const script = document.createElement("script");
    script.src = `${BASE}machine.js`;
    document.head.append(script);
  }

  load().catch((failure) => console.warn("live machine unavailable", failure));
})();
