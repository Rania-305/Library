// Walking around the 3D library that hall.js builds.
//
// app.js uses: Walk.show(), Walk.hide(), Walk.showBooks() and Walk.showPick().
// If 3D won't run, or someone's device asks for less motion, you get the drawn
// room from index.html instead.

const Walk = (() => {
  const EYE_HEIGHT = 1.7;
  const SPEED = 4.2;        // metres per second
  const FAST_SPEED = 7.5;   // holding Shift
  const BODY = 0.35;        // how close you can get to furniture
  const KEYS = {
    KeyW: "ahead", ArrowUp: "ahead", KeyS: "back", ArrowDown: "back",
    KeyA: "left", KeyD: "right", ArrowLeft: "turnLeft", ArrowRight: "turnRight",
    ShiftLeft: "fast", ShiftRight: "fast",
  };

  const home = document.getElementById("view-home");
  const layer = document.getElementById("walk");
  const canvas = document.getElementById("walk-canvas");
  const flash = document.getElementById("walk-flash");
  const lessMotion = matchMedia("(prefers-reduced-motion: reduce)");

  const held = {};          // which keys are down
  const me = { x: 0, z: 14.8, yaw: 0, pitch: 0.04, stride: 0 };
  let hall, renderer, camera, ray;
  let visible = false;      // is the landing page open?
  let leaving = false;      // already going through a door?
  let broken = false;       // 3D doesn't work here
  let loading = null;
  let route = [];           // places to walk to, after a click
  let onArrive = null;      // what to do when we get there
  let stuckFor = 0;
  let lastBooks = [], lastSign = "The books you saved", lastPick = null; // may arrive before the hall is ready

  // ---------- Which room: 3D or drawn? ----------

  function wants3D() {
    if (broken) return false;
    let choice = null;
    try { choice = localStorage.getItem("library-room"); } catch { /* storage is blocked */ }
    return choice ? choice === "walk" : !lessMotion.matches;
  }

  function choose(room) {
    try { localStorage.setItem("library-room", room); } catch { /* it just won't be remembered */ }
    show();
  }

  // The drawn room takes over if 3D fails.
  function giveUp(error) {
    console.warn("The 3D library can't run here, so showing the drawn room.", error);
    broken = true;
    document.getElementById("walk-on").hidden = true;
    if (visible) show();
  }

  function loadThree() {
    if (window.THREE) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "vendor/three.min.js";
      script.onload = resolve;
      script.onerror = () => reject(new Error("vendor/three.min.js didn't load"));
      document.head.append(script);
    });
  }

  async function build() {
    await loadThree();
    // The signs are painted once, so their font has to be ready first.
    await document.fonts.load('40px "Goudy Bookletter 1911"').catch(() => {});
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.3;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    camera = new THREE.PerspectiveCamera(65, 1, 0.1, 90);
    camera.rotation.order = "YXZ";
    ray = new THREE.Raycaster();
    hall = buildHall();
    if (matchMedia("(pointer: coarse)").matches) hall.dropReflection(); // easier on phones
    hall.showBooks(lastBooks, lastSign);
    hall.showPick(lastPick);
    canvas.addEventListener("webglcontextlost", () => giveUp(new Error("The graphics card stopped")));
    resize();
  }

  // ---------- Opening and closing the landing page ----------

  // cameFrom is the page you were just on, or undefined.
  function show(cameFrom) {
    visible = true;
    leaving = false;
    stop();
    const walking = wants3D();
    home.classList.toggle("walking", walking);
    layer.hidden = !walking;
    if (!walking) return;

    if (cameFrom) {
      // Stand in front of the doors, where you can see all three
      const door = DOORS.find((d) => d.route === cameFrom);
      Object.assign(me, { x: door ? door.x * 0.25 : 0, z: -18.5, yaw: 0, pitch: 0.04 });
      layer.classList.add("moved");
    }
    loading ||= build().catch(giveUp);
    loading.then(() => {
      if (broken) return;
      for (const door of hall.doors) door.open = door.target = 0;
      resize();
      layer.classList.add("ready");
      startDrawing();
    });
  }

  function hide() {
    visible = false;
    stop();
  }

  function stop() {
    for (const key in held) held[key] = false;
    route = [];
    onArrive = null;
  }

  function leave(page) {
    if (leaving) return;
    leaving = true;
    if (lessMotion.matches) { location.hash = page; return; }
    flash.classList.add("on");
    setTimeout(() => {
      location.hash = page;
      flash.classList.remove("on");
    }, 400);
  }

  function ringBell() {
    stop();
    document.getElementById("login-dialog").showModal();
  }

  // ---------- Walking ----------

  function blocked(x, z) {
    if (z > 16) return true;
    if (z > -0.8) return Math.abs(x) > 1.45;                  // the passage
    if (Math.abs(x) > 6.7) return true;                       // the side columns
    if (z < DOOR_Z + 0.5 && !hall.doors.some((d) => Math.abs(x - d.x) < 0.8 && d.open > 0.35)) return true;
    return SOLIDS.some(([left, right, far, near]) => x > left - BODY && x < right + BODY && z > far - BODY && z < near + BODY);
  }

  // Tries each direction separately, so you slide along things instead of sticking.
  function move(dx, dz) {
    const before = { x: me.x, z: me.z };
    if (!blocked(me.x + dx, me.z)) me.x += dx;
    if (!blocked(me.x, me.z + dz)) me.z += dz;
    const went = Math.hypot(me.x - before.x, me.z - before.z);
    me.stride += went;
    if (went > 0.001) layer.classList.add("moved");
    return went;
  }

  // The way to a door: out from between the tables, up the aisle, then across.
  function walkTo(page) {
    const door = DOORS.find((d) => d.route === page);
    route = [];
    if (me.z < -0.8 && me.z > -22 && Math.abs(me.x) > 1.8) {
      const gap = [-2, -6, -10, -14, -18, -22].reduce((a, b) => (Math.abs(b - me.z) < Math.abs(a - me.z) ? b : a));
      route.push([me.x, gap], [0, gap]);
    }
    if (me.z > -22) route.push([0, Math.min(me.z, -1)], [0, -22]);
    route.push([door.x, -25.5], [door.x, DOOR_Z - 1]);
    onArrive = null;
    stuckFor = 0;
  }

  function walkToDesk() {
    route = me.z > -0.8 ? [[0, -2]] : me.z < -5 ? [[0, me.z], [0, -5]] : [];
    route.push([1.9, -3.4]);
    onArrive = ringBell;
    stuckFor = 0;
  }

  // Turns gently toward a direction, the short way around.
  function turnToward(yaw, amount) {
    const difference = Math.atan2(Math.sin(yaw - me.yaw), Math.cos(yaw - me.yaw));
    me.yaw += difference * Math.min(1, amount);
  }

  function step(seconds) {
    const ahead = (held.ahead ? 1 : 0) - (held.back ? 1 : 0);
    const across = (held.right ? 1 : 0) - (held.left ? 1 : 0);
    me.yaw += ((held.turnLeft ? 1 : 0) - (held.turnRight ? 1 : 0)) * 1.9 * seconds;

    if (ahead || across) {
      route = [];
      onArrive = null;
      const distance = (held.fast ? FAST_SPEED : SPEED) * seconds / Math.hypot(ahead, across);
      const sin = Math.sin(me.yaw), cos = Math.cos(me.yaw);
      move((-sin * ahead + cos * across) * distance, (-cos * ahead - sin * across) * distance);
    } else if (route.length) {
      const [x, z] = route[0];
      const dx = x - me.x, dz = z - me.z;
      const far = Math.hypot(dx, dz);
      const distance = Math.min(far, 5.5 * seconds);
      if (far < 0.15) {
        route.shift();
        if (!route.length && onArrive) onArrive();
      } else {
        if (far > 0.6) turnToward(Math.atan2(-dx, -dz), seconds * 3.5);
        me.pitch += (0.04 - me.pitch) * Math.min(1, seconds * 2);
        const went = move(dx / far * distance, dz / far * distance);
        stuckFor = went < distance * 0.2 ? stuckFor + seconds : 0;
        // Doors take a moment to open, so wait a little before giving up.
        if (stuckFor > 1.5) stop();
      }
    }

    for (const door of hall.doors) {
      const near = Math.hypot(door.x - me.x, DOOR_Z - me.z) < 4.2;
      door.target = near ? 1 : 0;
      if (me.z < DOOR_Z + 0.1 && Math.abs(me.x - door.x) < 1) leave(door.route);
    }

    layer.classList.toggle("at-desk", nearDesk());
  }

  function nearDesk() {
    return me.x > 0.5 && me.z < -1 && me.z > -6.5;
  }

  // ---------- Drawing ----------

  let drawing = false, lastTime = 0, slowFrames = 0;

  function startDrawing() {
    if (drawing) return;
    drawing = true;
    lastTime = performance.now();
    requestAnimationFrame(frame);
  }

  function frame(now) {
    if (!visible || broken || !home.classList.contains("walking")) {
      drawing = false; // costs nothing while you're on another page
      return;
    }
    const seconds = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;
    if (!leaving && !document.querySelector("dialog[open]")) step(seconds);
    hall.update(now / 1000, seconds);

    const bob = lessMotion.matches ? 0 : Math.sin(me.stride * 3.2) * 0.03;
    camera.position.set(me.x, EYE_HEIGHT + bob, me.z);
    camera.rotation.set(me.pitch, me.yaw, 0);
    renderer.render(hall.scene, camera);

    // On a slow computer, draw less sharply and skip the floor's reflection.
    slowFrames = seconds > 0.04 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames > 40) {
      slowFrames = -100000; // only once
      hall.dropReflection();
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1) * 0.8);
      resize();
    }
    requestAnimationFrame(frame);
  }

  function resize() {
    if (!renderer) return;
    const width = layer.clientWidth, height = layer.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = width < height ? 82 : 65; // tall phones need a wider view
    camera.updateProjectionMatrix();
  }
  addEventListener("resize", resize);

  // ---------- Keyboard ----------

  addEventListener("keydown", (event) => {
    if (!visible || layer.hidden || !hall || document.querySelector("dialog[open]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return; // leave browser shortcuts alone
    if (event.code === "KeyE" && nearDesk()) { event.preventDefault(); ringBell(); return; }
    const action = KEYS[event.code];
    if (!action) return;
    held[action] = true;
    if (event.code.startsWith("Arrow")) event.preventDefault();
  });
  addEventListener("keyup", (event) => { if (KEYS[event.code]) held[KEYS[event.code]] = false; });
  addEventListener("blur", stop);

  // ---------- Mouse and touch: drag to look, click to go ----------

  let drag = null;

  function pointAt(event) {
    const area = canvas.getBoundingClientRect();
    const spot = new THREE.Vector2(
      ((event.clientX - area.left) / area.width) * 2 - 1,
      1 - ((event.clientY - area.top) / area.height) * 2
    );
    ray.setFromCamera(spot, camera);
    return ray.intersectObjects(hall.targets)[0]?.object.userData.action;
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (!hall || drag) return;
    canvas.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: 0 };
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!hall) return;
    if (!drag) {
      canvas.style.cursor = pointAt(event) ? "pointer" : "grab";
      return;
    }
    if (event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    drag.x = event.clientX;
    drag.y = event.clientY;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved < 8) return; // a shaky click isn't a drag
    canvas.style.cursor = "grabbing";
    me.yaw += dx * 0.004;
    me.pitch = Math.max(-0.9, Math.min(0.9, me.pitch + dy * 0.003));
  });

  canvas.addEventListener("pointerup", (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const clicked = drag.moved < 8;
    drag = null;
    if (!clicked || leaving) return;
    const action = pointAt(event);
    if (action === "front-desk") walkToDesk();
    else if (action) walkTo(action);
    else {
      // Walk to that spot on the floor
      const spot = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
      if (spot) { stop(); stuckFor = 1; route = [[spot.x, spot.z]]; }
    }
  });
  canvas.addEventListener("pointercancel", () => { drag = null; });

  // ---------- Buttons ----------

  document.getElementById("walk-off").addEventListener("click", () => {
    choose("drawing");
    document.getElementById("walk-on").focus();
  });
  document.getElementById("walk-on").addEventListener("click", () => {
    choose("walk");
    document.getElementById("walk-off").focus();
  });

  return {
    show,
    hide,
    showBooks(books, sign) {
      lastBooks = books;
      lastSign = sign;
      if (hall) hall.showBooks(books, sign);
    },
    showPick(book) {
      lastPick = book;
      if (hall) hall.showPick(book);
    },
    isWalking: () => home.classList.contains("walking"),
    place: (x, z, yaw = 0, pitch = 0.04) => Object.assign(me, { x, z, yaw, pitch }), // handy in the console
    where: () => ({ ...me }),
  };
})();
