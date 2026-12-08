// Builds the 3D library. walk.js moves you around inside it.
//
// All sizes are in metres. x is left (-) and right (+), y is up, and you walk
// toward smaller z:
//
//   z = 16       you start here, in a low passage lined with books
//   z = 0        the passage opens into the tall reading room
//   z = -28      the far wall, with the three doors
//
// Nothing is downloaded. Every texture is painted on a <canvas> below.

const DOORS = [
  { route: "search", x: -5.1, title: "Search", line: "Find a book" },
  { route: "shelf", x: 0, title: "My Shelf", line: "The books you saved" },
  { route: "next", x: 5.1, title: "Read Next", line: "Your next pick" },
];
const DOOR_Z = -28;

// Furniture you can't walk through: [left, right, far z, near z]
const SOLIDS = [
  [2.9, 5.7, -4.4, -2.9],      // front desk
  [-3.5, -1.75, -28, -27.3],   // your bookcase
  [1.95, 3.25, -28, -26.7],    // book stand
];
const TABLE_ROWS = [-8, -12, -16, -20];
for (const z of TABLE_ROWS) {
  SOLIDS.push([2.2, 6.2, z - 0.8, z + 0.8], [-6.2, -2.2, z - 0.8, z + 0.8]);
}

function buildHall() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#1a0e07");
  scene.fog = new THREE.Fog("#3a2010", 18, 75);

  const solid = new THREE.Group(); // everything the polished floor reflects
  scene.add(solid);

  // A random number generator that gives the same "random" numbers every visit.
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const between = (low, high) => low + random() * (high - low);

  // ---------- Painted textures ----------

  function paint(width, height, draw) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext("2d"), width, height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    return texture;
  }

  // Eight shelves of old books, for a 3.2 x 3.2 metre piece of wall.
  const booksTexture = paint(1024, 1024, (g, w, h) => {
    const leather = ["#6b2a1e", "#7d3a22", "#4f2417", "#8a5a30", "#a5763f", "#2f4636", "#26384f", "#5a1f1c", "#c2a878", "#3b2a20", "#74492a", "#2c5348"];
    g.fillStyle = "#120904";
    g.fillRect(0, 0, w, h);
    for (let shelf = 0; shelf < 8; shelf++) {
      const floor = (shelf + 1) * 128 - 10;
      let x = 0;
      while (x < w) {
        // Books come in sets: several in a row that match
        const color = leather[Math.floor(random() * leather.length)];
        const tall = between(78, 108);
        const wide = between(11, 20);
        const bands = random() < 0.65;
        for (let n = Math.ceil(between(1, 8)); n > 0 && x < w; n--) {
          const top = floor - tall + between(-2, 2);
          g.fillStyle = color;
          g.fillRect(x, top, wide - 1.5, floor - top);
          const round = g.createLinearGradient(x, 0, x + wide, 0); // rounds the spine
          round.addColorStop(0, "rgb(0 0 0 / .55)");
          round.addColorStop(0.4, "rgb(255 225 170 / .2)");
          round.addColorStop(1, "rgb(0 0 0 / .6)");
          g.fillStyle = round;
          g.fillRect(x, top, wide - 1.5, floor - top);
          if (bands) {
            g.fillStyle = "rgb(226 184 96 / .6)";
            g.fillRect(x + 1, top + 14, wide - 4, 2);
            g.fillRect(x + 1, top + 34, wide - 4, 2);
            g.fillRect(x + 1, floor - 14, wide - 4, 2);
          }
          x += wide;
        }
        if (random() < 0.12) x += between(6, 20);
      }
      const shade = g.createLinearGradient(0, floor - 118, 0, floor - 50); // shadow under the shelf above
      shade.addColorStop(0, "rgb(0 0 0 / .75)");
      shade.addColorStop(1, "rgb(0 0 0 / 0)");
      g.fillStyle = shade;
      g.fillRect(0, floor - 118, w, 70);
      g.fillStyle = "#5d3519";
      g.fillRect(0, floor, w, 10);
      g.fillStyle = "#93602f";
      g.fillRect(0, floor, w, 2);
    }
  });

  const woodTexture = paint(512, 512, (g, w, h) => {
    g.fillStyle = "#c9ab86";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgb(${random() < 0.5 ? "60 28 8" : "230 170 110"} / ${between(0.03, 0.14)})`;
      g.fillRect(between(0, w), 0, between(1, 5), h);
    }
  });

  const floorTexture = paint(512, 512, (g, w, h) => {
    g.fillStyle = "#4a2f1e";
    g.fillRect(0, 0, w, h);
    const tile = w / 4;
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const tone = between(-12, 12);
        g.fillStyle = `rgb(${122 + tone} ${82 + tone * 0.8} ${56 + tone * 0.6})`;
        g.fillRect(col * tile + 2, row * tile + 2, tile - 4, tile - 4);
      }
    }
  });

  const stoneTexture = paint(512, 512, (g, w, h) => {
    g.fillStyle = "#8f7652";
    g.fillRect(0, 0, w, h);
    for (let row = 0; row < 8; row++) {
      for (let col = -1; col < 4; col++) {
        const tone = between(-10, 10);
        g.fillStyle = `rgb(${196 + tone} ${168 + tone} ${124 + tone})`;
        g.fillRect((col + (row % 2) / 2) * 128 + 1, row * 64 + 1, 126, 62);
      }
    }
  });

  // One square of carved ceiling
  const ceilingTexture = paint(256, 256, (g) => {
    const squares = [[0, "#3a1c0c"], [14, "#8a5528"], [22, "#2a1308"], [44, "#b9893f"], [50, "#4a2410"], [80, "#7a4a22"], [86, "#34180a"]];
    for (const [inset, color] of squares) {
      g.fillStyle = color;
      g.fillRect(inset, inset, 256 - inset * 2, 256 - inset * 2);
    }
    g.fillStyle = "#d2a552";
    for (let i = 0; i < 8; i++) {
      g.beginPath();
      g.arc(128 + Math.cos(i * Math.PI / 4) * 22, 128 + Math.sin(i * Math.PI / 4) * 22, 9, 0, 7);
      g.fill();
    }
  });

  // The sky painted on the ceiling
  const skyTexture = paint(512, 1024, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#8fb4cc");
    sky.addColorStop(0.5, "#b9cbd0");
    sky.addColorStop(1, "#e2bd92");
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 110; i++) {
      const x = between(0, w), y = between(0, h), r = between(30, 110);
      const cloud = g.createRadialGradient(x, y, 0, x, y, r);
      cloud.addColorStop(0, `rgb(${random() < 0.5 ? "255 226 190" : "226 150 112"} / .4)`);
      cloud.addColorStop(1, "rgb(255 220 180 / 0)");
      g.fillStyle = cloud;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });

  // Daylight through small panes
  const paneTexture = paint(256, 384, (g, w, h) => {
    const light = g.createLinearGradient(0, 0, 0, h);
    light.addColorStop(0, "#cfe6f5");
    light.addColorStop(1, "#fff1cf");
    g.fillStyle = light;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#40301f";
    for (let x = 0; x <= w; x += 64) { g.lineWidth = x % 128 ? 4 : 9; g.strokeRect(x, -9, 0, h + 18); }
    for (let y = 0; y <= h; y += 64) { g.lineWidth = 4; g.strokeRect(-9, y, w + 18, 0); }
  });

  const glowTexture = paint(128, 128, (g) => {
    const glow = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    glow.addColorStop(0, "rgb(255 236 190 / 1)");
    glow.addColorStop(0.2, "rgb(255 214 140 / .5)");
    glow.addColorStop(1, "rgb(255 190 100 / 0)");
    g.fillStyle = glow;
    g.fillRect(0, 0, 128, 128);
  });

  // ---------- Materials ----------

  const lit = (color, map = null) => new THREE.MeshLambertMaterial({ color, map });
  const materials = {
    wood: lit("#80583a", woodTexture),
    woodDark: lit("#533826", woodTexture),
    woodLight: lit("#a87c52", woodTexture),
    stone: lit("#c9b391", stoneTexture),
    books: lit("#e6d8c8", booksTexture),
    ceiling: lit("#c0a080", ceilingTexture),
    brass: new THREE.MeshStandardMaterial({ color: "#d9b45b", roughness: 0.35, metalness: 0.55, emissive: "#5a3c10" }),
    paper: lit("#faf4e4"),
    shade: new THREE.MeshLambertMaterial({ color: "#175a3b", emissive: "#0a2e1c", side: THREE.DoubleSide }),
    light: new THREE.MeshBasicMaterial({ color: "#ffedc4", toneMapped: false, fog: false }),
    window: new THREE.MeshBasicMaterial({ map: paneTexture }),
  };
  const glowMaterial = (opacity) => new THREE.MeshBasicMaterial({
    map: glowTexture, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });

  // ---------- Building blocks ----------

  // Hundreds of separate shapes would be slow, so shapes that share a material
  // are collected here and joined into one big shape at the end.
  const pieces = {};
  const place = new THREE.Object3D();
  function add(material, geometry, x, y, z, turnY = 0, turnX = 0) {
    place.position.set(x, y, z);
    place.rotation.set(turnX, turnY, 0, "YXZ");
    place.updateMatrix();
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    flat.applyMatrix4(place.matrix);
    (pieces[material] ||= []).push(flat);
  }

  function joinPieces(group) {
    for (const [name, list] of Object.entries(pieces)) {
      const joined = new THREE.BufferGeometry();
      for (const [key, size] of [["position", 3], ["normal", 3], ["uv", 2]]) {
        const all = new Float32Array(list.reduce((sum, p) => sum + p.attributes[key].array.length, 0));
        let at = 0;
        for (const piece of list) {
          all.set(piece.attributes[key].array, at);
          at += piece.attributes[key].array.length;
        }
        joined.setAttribute(key, new THREE.BufferAttribute(all, size));
      }
      group.add(new THREE.Mesh(joined, materials[name]));
      delete pieces[name];
    }
  }

  // Stretches a texture to a real size, so wood grain is the same size everywhere.
  function scaleTexture(geometry, sizes) {
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const [w, h] = sizes[Math.floor(i / 4)];
      uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h);
    }
    return geometry;
  }

  // A box whose x, y, z is the middle of its bottom face.
  function box(material, x, y, z, w, h, d, turnY = 0) {
    const s = 0.7;
    const sizes = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]].map(([a, b]) => [a * s, b * s]);
    add(material, scaleTexture(new THREE.BoxGeometry(w, h, d), sizes), x, y + h / 2, z, turnY);
  }

  // A flat piece of wall covered in books. Heights should be multiples of 0.4.
  function books(x, y, z, w, h, turnY) {
    const geometry = scaleTexture(new THREE.PlaneGeometry(w, h), [[w / 3.2, h / 3.2]]);
    const shift = random();
    const uv = geometry.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setX(i, uv.getX(i) + shift); // so neighbours differ
    add("books", geometry, x, y + h / 2, z, turnY);
    // Real shelf edges that stick out, so it doesn't look flat
    const inward = 0.05;
    for (let up = 0; up <= h + 0.01; up += 0.8) {
      box("woodLight", x + Math.sin(turnY) * inward, y + up - 0.02, z + Math.cos(turnY) * inward, w, 0.05, 0.1, turnY);
    }
  }

  const arch = (path, x, half, straight) => {
    path.moveTo(x - half, 0);
    path.lineTo(x - half, straight);
    path.absarc(x, straight, half, Math.PI, 0, true);
    path.lineTo(x + half, 0);
    path.lineTo(x - half, 0);
    return path;
  };

  // A wall with arched openings cut in it. Each opening is [x, half width, height of the straight part].
  function wallWithArches(material, width, height, depth, z, openings, scale = 0.4) {
    const shape = new THREE.Shape();
    shape.moveTo(-width / 2, 0);
    shape.lineTo(width / 2, 0);
    shape.lineTo(width / 2, height);
    shape.lineTo(-width / 2, height);
    for (const [x, half, straight] of openings) shape.holes.push(arch(new THREE.Path(), x, half, straight));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 24 });
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * scale, uv.getY(i) * scale);
    add(material, geometry, 0, 0, z - depth);
  }

  // The moulding around an arch
  function archTrim(material, x, z, half, straight, thick, depth) {
    const shape = arch(new THREE.Shape(), x, half + thick, straight);
    shape.holes.push(arch(new THREE.Path(), x, half, straight));
    add(material, new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 24 }), 0, 0, z);
  }

  const glows = []; // [x, y, z] of each lamp, drawn as soft dots of light below

  // ---------- The passage ----------

  for (const side of [-1, 1]) {
    for (let z = 2.4; z < 16; z += 4) books(side * 2.6, 0.4, z, 4, 4.8, -side * Math.PI / 2);
    box("woodDark", side * 2.5, 0, 8, 0.3, 0.4, 16.8);
  }
  books(0, 0.4, 16.4, 5.2, 4.8, Math.PI);
  box("woodDark", 0, 5.1, 8.2, 5.4, 0.2, 16.2);
  for (const z of [13, 9, 5]) {
    wallWithArches("wood", 5.2, 5.2, 0.7, z + 0.35, [[0, 1.85, 2.7]]);
    for (const face of [z + 0.35, z - 0.43]) archTrim("woodLight", 0, face, 1.85, 2.7, 0.2, 0.08);
    for (const side of [-1, 1]) {
      box("woodLight", side * 2.1, 2.6, z, 0.75, 0.16, 0.95);
      box("woodDark", side * 2.1, 0, z, 0.75, 0.35, 0.95);
    }
  }
  for (const z of [11, 7, 3]) {
    add("brass", new THREE.CylinderGeometry(0.015, 0.015, 0.8), 0, 4.75, z);
    add("light", new THREE.SphereGeometry(0.13, 12, 8), 0, 4.3, z);
    glows.push([0, 4.3, z]);
  }

  // ---------- The reading room ----------

  // Near wall, with the arch you come in by
  wallWithArches("stone", 18, 13, 0.6, 0.3, [[0, 1.85, 2.7]]);
  archTrim("wood", 0, -0.4, 1.85, 2.7, 0.35, 0.8);
  books(-5.7, 0.4, -0.45, 5, 4.8, Math.PI);
  books(5.7, 0.4, -0.45, 5, 4.8, Math.PI);

  const bays = [-3.5, -10.5, -17.5, -24.5]; // the middle of each stretch of wall
  for (const side of [-1, 1]) {
    const inward = -side * Math.PI / 2;
    add("stone", scaleTexture(new THREE.PlaneGeometry(28, 13), [[11, 5]]), side * 9, 6.5, -14, inward);
    for (const z of bays) {
      books(side * 8.6, 0.4, z, 7, 4.8, inward);
      books(side * 8.8, 6, z, 7, 2.4, inward);
      // Tall arched window
      const pane = new THREE.ShapeGeometry(arch(new THREE.Shape(), 0, 1.5, 1.9), 24);
      const uv = pane.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3 + 0.5, uv.getY(i) / 3.4);
      add("window", pane, side * 8.94, 8.8, z, inward);
      const frame = arch(new THREE.Shape(), 0, 1.75, 1.9);
      frame.holes.push(arch(new THREE.Path(), 0, 1.5, 1.9));
      add("woodLight", new THREE.ExtrudeGeometry(frame, { depth: 0.2, bevelEnabled: false, curveSegments: 24 }), side * 8.98, 8.8, z, inward);
      box("woodLight", side * 8.85, 8.65, z, 0.4, 0.16, 3.8);
    }
    for (let z = 0; z >= -28; z -= 7) {
      // Columns that hold up the balcony, and the pillars above it
      box("woodDark", side * 7.5, 0, z, 0.75, 0.5, 0.75);
      add("wood", new THREE.CylinderGeometry(0.23, 0.27, 4.4, 16), side * 7.5, 2.7, z);
      box("woodLight", side * 7.5, 4.9, z, 0.75, 0.35, 0.75);
      box("wood", side * 8.7, 5.6, z, 0.6, 7.4, 0.7);
      box("woodLight", side * 8.65, 12.2, z, 0.8, 0.4, 0.9);
    }
    // Balcony
    box("wood", side * 8.1, 5.25, -14, 1.9, 0.35, 28);
    box("woodLight", side * 7.15, 5.2, -14, 0.12, 0.2, 28);
    box("woodLight", side * 7.25, 6.45, -14, 0.16, 0.1, 28);
    for (let z = -0.3; z > -28; z -= 0.28) {
      add("wood", new THREE.CylinderGeometry(0.03, 0.05, 0.9, 5), side * 7.25, 6.03, z);
    }
    // A rolling ladder
    for (const z of [-12.2, -11.6]) add("woodLight", new THREE.BoxGeometry(0.07, 5.2, 0.07), side * 8.1, 2.5, side < 0 ? z : z - 8, 0, 0);
    for (let y = 0.4; y < 5; y += 0.4) box("woodLight", side * 8.1, y, side < 0 ? -11.9 : -19.9, 0.05, 0.05, 0.6);
  }

  // Ceiling: carved squares around a painted sky
  add("ceiling", scaleTexture(new THREE.PlaneGeometry(18, 28), [[9, 14]]), 0, 13, -14, 0, Math.PI / 2);
  for (let z = 0; z >= -28; z -= 7) box("wood", 0, 12.65, z, 18, 0.35, 0.5);
  for (const z of [-10.5, -17.5]) {
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), new THREE.MeshBasicMaterial({ map: skyTexture, color: "#c9b8a4" }));
    sky.rotation.x = Math.PI / 2;
    sky.position.set(0, 12.9, z);
    solid.add(sky);
    for (const side of [-1, 1]) {
      box("brass", side * 3.1, 12.75, z, 0.22, 0.2, 5.4);
      box("brass", 0, 12.75, z + side * 2.6, 6.2, 0.2, 0.22);
    }
  }

  // Chandeliers
  for (const z of [-7, -14, -21]) {
    for (const x of [-4.2, 4.2]) {
      add("brass", new THREE.CylinderGeometry(0.03, 0.03, 4.4, 6), x, 10.8, z);
      for (const [radius, y] of [[0.95, 8.4], [0.6, 8.1], [0.3, 7.85]]) {
        add("brass", new THREE.TorusGeometry(radius, 0.05, 6, 28), x, y, z, 0, Math.PI / 2);
        const bulbs = Math.round(radius * 15);
        for (let i = 0; i < bulbs; i++) {
          const angle = (i / bulbs) * Math.PI * 2;
          add("light", new THREE.SphereGeometry(0.06, 6, 5), x + Math.cos(angle) * radius, y + 0.1, z + Math.sin(angle) * radius);
        }
      }
      glows.push([x, 8.2, z], [x - 0.6, 8.3, z], [x + 0.6, 8.3, z]);
    }
  }

  // A green lamp. x, y, z is where it stands.
  function lamp(x, y, z) {
    add("brass", new THREE.CylinderGeometry(0.1, 0.13, 0.05, 14), x, y + 0.025, z);
    add("brass", new THREE.CylinderGeometry(0.018, 0.018, 0.5, 8), x, y + 0.28, z);
    add("shade", new THREE.CylinderGeometry(0.1, 0.26, 0.18, 18, 1, true), x, y + 0.56, z);
    add("light", new THREE.SphereGeometry(0.07, 10, 8), x, y + 0.5, z);
    glows.push([x, y + 0.45, z]);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), glowMaterial(0.55));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x, y + 0.012, z);
    scene.add(pool);
  }

  // Reading tables and chairs
  for (const z of TABLE_ROWS) {
    for (const side of [-1, 1]) {
      const x = side * 4.2;
      box("woodLight", x, 0.74, z, 3.8, 0.08, 1.3);
      box("wood", x, 0.6, z, 3.5, 0.14, 1.05);
      for (const end of [-1.5, 1.5]) {
        box("woodDark", x + end, 0, z, 0.16, 0.62, 0.9);
        box("woodDark", x + end, 0, z, 0.3, 0.08, 1.1);
      }
      lamp(x - 0.9, 0.82, z);
      lamp(x + 0.9, 0.82, z);
      for (const spot of [-1.35, 0, 1.35]) {
        for (const edge of [-1, 1]) {
          const chairZ = z + edge * 0.85;
          box("woodDark", x + spot, 0.42, chairZ, 0.46, 0.05, 0.44);
          box("woodDark", x + spot, 0.82, chairZ + edge * 0.2, 0.46, 0.16, 0.05);
          for (const leg of [-0.2, 0.2]) {
            box("woodDark", x + spot + leg, 0, chairZ + edge * 0.2, 0.05, 0.95, 0.05);
            box("woodDark", x + spot + leg, 0, chairZ - edge * 0.2, 0.05, 0.44, 0.05);
          }
        }
        // Books left lying on the table
        if (random() < 0.6) {
          const turn = between(-0.6, 0.6);
          box(random() < 0.5 ? "shade" : "woodDark", x + spot + 0.25, 0.82, z + 0.3, 0.26, 0.05, 0.36, turn);
          if (random() < 0.5) box("brass", x + spot + 0.25, 0.87, z + 0.3, 0.22, 0.04, 0.32, turn + 0.4);
        }
      }
    }
  }

  // Front desk, with a lamp, a sign-in book and a bell
  box("wood", 4.3, 0, -3.65, 2.6, 1.05, 1.1);
  box("woodLight", 4.3, 1.05, -3.65, 2.8, 0.08, 1.3);
  for (const x of [3.45, 4.3, 5.15]) box("woodDark", x, 0.2, -3.08, 0.65, 0.65, 0.03);
  for (const z of [-3.95, -3.35]) box("woodDark", 2.99, 0.2, z, 0.03, 0.65, 0.4);
  lamp(5.2, 1.13, -3.75);
  box("paper", 4.2, 1.13, -3.5, 0.6, 0.04, 0.4);
  add("brass", new THREE.SphereGeometry(0.12, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), 3.4, 1.14, -3.4);
  add("brass", new THREE.SphereGeometry(0.03, 8, 6), 3.4, 1.28, -3.4);

  // Globe
  add("shade", new THREE.SphereGeometry(0.5, 24, 16), -4.4, 1.25, -3.6);
  add("brass", new THREE.TorusGeometry(0.58, 0.03, 8, 32), -4.4, 1.25, -3.6, 0.5);
  add("woodDark", new THREE.CylinderGeometry(0.05, 0.35, 0.7, 12), -4.4, 0.35, -3.6);
  SOLIDS.push([-5, -3.8, -4.2, -3]);

  // ---------- The far wall and its doors ----------

  const DOOR_HALF = 1.15, DOOR_STRAIGHT = 2.8;
  wallWithArches("wood", 18, 5.3, 0.6, DOOR_Z, DOORS.map((d) => [d.x, DOOR_HALF, DOOR_STRAIGHT]));
  add("stone", scaleTexture(new THREE.PlaneGeometry(18, 7.8), [[7, 3]]), 0, 9.1, DOOR_Z);
  box("woodLight", 0, 5.2, DOOR_Z + 0.1, 18, 0.25, 0.5);
  books(0, 5.6, DOOR_Z + 0.1, 14.4, 2.4, 0);
  for (const x of [-6, -3.5, 3.5, 6]) box("wood", x, 5.4, DOOR_Z + 0.15, 0.4, 7.4, 0.4);

  // Round window
  const rose = new THREE.CircleGeometry(1.8, 40);
  add("window", rose, 0, 10.4, DOOR_Z + 0.06);
  add("woodLight", new THREE.TorusGeometry(1.85, 0.16, 8, 40), 0, 10.4, DOOR_Z + 0.1);
  add("wood", new THREE.TorusGeometry(0.8, 0.07, 6, 32), 0, 10.4, DOOR_Z + 0.1);
  glows.push([0, 10.4, DOOR_Z + 0.4]);
  // ...and one to match over the arch you came in by
  add("window", new THREE.CircleGeometry(1.8, 40), 0, 9.4, -0.36, Math.PI);
  add("woodLight", new THREE.TorusGeometry(1.85, 0.16, 8, 40), 0, 9.4, -0.4);
  add("wood", new THREE.TorusGeometry(0.8, 0.07, 6, 32), 0, 9.4, -0.4);

  // Paints a brass plate with a title and a smaller line under it.
  function plate(title, line) {
    const texture = paint(768, 224, (g, w, h) => {
      g.fillStyle = "#24150c";
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "#d9b45b";
      g.lineWidth = 8;
      g.strokeRect(10, 10, w - 20, h - 20);
      g.textAlign = "center";
      g.fillStyle = "#f6dd94";
      let size = 112;
      do { g.font = `${size}px "Goudy Bookletter 1911", Georgia, serif`; size -= 6; } while (g.measureText(title).width > w - 70);
      g.fillText(title, w / 2, line ? 118 : 146);
      g.fillStyle = "#faf4e4";
      g.font = '46px "Goudy Bookletter 1911", Georgia, serif';
      if (line) g.fillText(line, w / 2, 184);
    });
    return texture;
  }

  function addPlate(title, line, x, y, z, width, turnY = 0) {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, width * 224 / 768),
      new THREE.MeshBasicMaterial({ map: plate(title, line), fog: false })
    );
    mesh.position.set(x, y, z);
    mesh.rotation.y = turnY;
    scene.add(mesh);
    return mesh;
  }

  // One half of a door. side is -1 for the left leaf, 1 for the right.
  function doorLeaf(side) {
    const half = DOOR_HALF;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0, DOOR_STRAIGHT);
    for (let i = 1; i <= 12; i++) { // follow the arch up to where the leaves meet
      const angle = (i / 12) * Math.PI / 2;
      shape.lineTo(-side * half * (1 - Math.cos(angle)), DOOR_STRAIGHT + half * Math.sin(angle));
    }
    shape.lineTo(-side * half, 0);
    const leaf = new THREE.Group();
    const part = (geometry, material, x, y, z) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      leaf.add(mesh);
    };
    part(new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false }), materials.woodLight, 0, 0, -0.05);
    for (const [y, h] of [[0.65, 0.8], [2, 1.5]]) part(new THREE.BoxGeometry(0.75, h, 0.16), materials.wood, -side * half / 2, y, 0);
    part(new THREE.SphereGeometry(0.07, 12, 8), materials.brass, -side * (half - 0.12), 1.15, 0.12);
    return leaf;
  }

  const doors = DOORS.map((door) => {
    archTrim("woodLight", door.x, DOOR_Z, DOOR_HALF, DOOR_STRAIGHT, 0.25, 0.14);
    for (const side of [-1, 1]) box("woodDark", door.x + side * 1.28, 0, DOOR_Z + 0.1, 0.36, 0.4, 0.3);

    // The bright room beyond
    const beyond = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.6), new THREE.MeshBasicMaterial({ color: "#faf0d4", fog: false, toneMapped: false }));
    beyond.position.set(door.x, 2.3, DOOR_Z - 1.5);
    scene.add(beyond);

    const left = doorLeaf(-1), right = doorLeaf(1);
    left.position.set(door.x - DOOR_HALF, 0, DOOR_Z - 0.15);
    right.position.set(door.x + DOOR_HALF, 0, DOOR_Z - 0.15);
    solid.add(left, right);

    // Light that spills out as it opens
    const spill = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 8), glowMaterial(0));
    spill.rotation.x = -Math.PI / 2;
    spill.position.set(door.x, 0.03, DOOR_Z + 1.5);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(7, 8), glowMaterial(0));
    halo.position.set(door.x, 2.2, DOOR_Z + 0.4);
    scene.add(spill, halo);

    const sign = addPlate(door.title, door.line, door.x, 4.72, DOOR_Z + 0.22, 2.9);
    for (const side of [-1, 1]) glows.push([door.x + side * 1.75, 3.2, DOOR_Z + 0.3]);

    return {
      ...door, open: 0, target: 0, sign,
      swing() {
        left.rotation.y = this.open * 1.75;
        right.rotation.y = -this.open * 1.75;
        spill.material.opacity = this.open * 0.8;
        halo.material.opacity = this.open * 0.45;
      },
    };
  });
  for (const x of [-6.85, -3.35, -1.75, 1.75, 3.35, 6.85]) {
    add("brass", new THREE.CylinderGeometry(0.03, 0.06, 0.3, 8), x, 3, DOOR_Z + 0.25);
    add("light", new THREE.SphereGeometry(0.1, 10, 8), x, 3.2, DOOR_Z + 0.3);
  }

  addPlate("Front desk", "", 4.3, 2.35, -3.65, 1.6);
  for (const x of [3.6, 5]) add("brass", new THREE.CylinderGeometry(0.02, 0.02, 1.2, 6), x, 1.7, -3.68);

  // ---------- Your own books, beside the My Shelf door ----------

  box("woodDark", -2.6, 0, -27.95, 1.5, 3, 0.1);
  for (const x of [-3.35, -1.85]) box("woodLight", x, 0, -27.75, 0.08, 3, 0.5);
  for (const y of [0, 0.75, 1.85, 2.95]) box("woodLight", -2.6, y, -27.75, 1.58, 0.07, 0.52);
  addPlate("Your books", "", -2.6, 0.43, -27.48, 1.3);
  const myBooks = new THREE.Group();
  scene.add(myBooks);

  // Lets go of a group's old pictures, which the browser won't clean up by itself.
  function empty(group) {
    for (const mesh of group.children) {
      mesh.geometry.dispose();
      for (const material of [mesh.material].flat()) {
        material.map?.dispose();
        material.dispose();
      }
    }
    group.clear();
  }

  // list is [{ title, color }], at most 12
  function showBooks(list, signText) {
    empty(myBooks);
    list.forEach((book, i) => {
      const tall = 0.78 + ((book.title.length * 7) % 5) * 0.03;
      const spine = paint(96, 420, (g, w, h) => {
        g.fillStyle = book.color;
        g.fillRect(0, 0, w, h);
        g.fillStyle = "#f6dd94";
        for (const y of [18, h - 22]) g.fillRect(0, y, w, 5);
        g.translate(w / 2, h / 2);
        g.rotate(Math.PI / 2);
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillStyle = book.color === "#d8c39a" ? "#24150c" : "#fff8e6";
        g.font = '44px "Goudy Bookletter 1911", Georgia, serif';
        let text = book.title;
        while (g.measureText(text).width > 350 && text.length > 4) text = text.slice(0, -2).trimEnd() + "…";
        g.fillText(text, 0, 0);
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, tall, 0.3), new THREE.MeshBasicMaterial({ map: spine, color: "#dccbb0" }));
      mesh.position.set(-3.17 + (i % 6) * 0.228, (i < 6 ? 1.92 : 0.82) + tall / 2, -27.72);
      myBooks.add(mesh);
    });
    const sign = doors[1].sign.material;
    sign.map.dispose();
    sign.map = plate("My Shelf", signText);
  }

  // ---------- Your next pick, on a stand beside the Read Next door ----------

  box("woodDark", 2.6, 0, -27.3, 0.7, 0.1, 0.6);
  box("wood", 2.6, 0.1, -27.3, 0.16, 1, 0.16);
  add("woodLight", new THREE.BoxGeometry(1, 1.3, 0.06), 2.6, 1.6, -27.32, 0, -0.3);
  const stand = new THREE.Group();
  stand.position.set(2.6, 1.6, -27.25);
  stand.rotation.x = -0.3;
  scene.add(stand);
  glows.push([2.6, 2.6, -27.4]);

  function putOnStand(texture) {
    empty(stand);
    stand.add(new THREE.Mesh(new THREE.PlaneGeometry(0.78, 1.17), new THREE.MeshBasicMaterial({ map: texture, color: "#e8dcc6" })));
  }

  let pickUrl = null;
  function showPick(book) {
    const url = book?.coverId ? `https://covers.openlibrary.org/b/id/${book.coverId}-M.jpg` : "";
    const wanted = book ? book.key + url : "";
    if (wanted === pickUrl) return;
    pickUrl = wanted;
    // A plain cloth cover first. The real one replaces it if it loads.
    putOnStand(paint(256, 384, (g, w, h) => {
      g.fillStyle = book ? "#1f5a3f" : "#faf4e4";
      g.fillRect(0, 0, w, h);
      if (!book) return;
      g.strokeStyle = "#d9b45b";
      g.lineWidth = 5;
      g.strokeRect(14, 14, w - 28, h - 28);
      g.fillStyle = "#faf4e4";
      g.font = '30px "Goudy Bookletter 1911", Georgia, serif';
      let line = "", y = 80;
      for (const word of book.title.split(" ")) {
        if (line && g.measureText(`${line} ${word}`).width > w - 64) { g.fillText(line, 32, y); line = ""; y += 38; }
        line = line ? `${line} ${word}` : word;
        if (y > h - 60) return;
      }
      g.fillText(line, 32, y, w - 64);
    }));
    if (!url) return;
    new THREE.TextureLoader().load(url, (texture) => {
      if (pickUrl !== wanted) return texture.dispose();
      texture.colorSpace = THREE.SRGBColorSpace;
      putOnStand(texture);
    });
  }
  showPick(null);

  // ---------- Finish the solid things, then add floor and light ----------

  joinPieces(solid);

  const floor = new THREE.Mesh(
    scaleTexture(new THREE.PlaneGeometry(18, 48), [[6, 16]]),
    new THREE.MeshStandardMaterial({ map: floorTexture, roughness: 0.45, transparent: true, opacity: 0.8 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -7;
  scene.add(floor);
  for (const x of [-2, 2]) { // pale lines that lead you to the doors
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 24), new THREE.MeshLambertMaterial({ color: "#b89b6c" }));
    line.rotation.x = -Math.PI / 2;
    line.position.set(x, 0.01, -14);
    scene.add(line);
  }

  // The shine on the floor is a trick: a second, upside-down room under see-through tiles.
  const reflection = solid.clone();
  reflection.scale.y = -1;
  scene.add(reflection);
  const doorCount = DOORS.length * 2;
  const leaves = solid.children.filter((c) => c.isGroup).slice(0, doorCount);
  const leafCopies = reflection.children.filter((c) => c.isGroup).slice(0, doorCount);

  scene.add(new THREE.HemisphereLight("#fff0da", "#80644a", 1.0));
  for (const [x, y, z, power] of [[0, 4, 9, 20], [0, 7.5, -5, 48], [0, 7.5, -15, 48], [0, 5.5, -23, 34]]) {
    const bulb = new THREE.PointLight("#ffdcab", power, 30, 1.7);
    bulb.position.set(x, y, z);
    scene.add(bulb);
  }

  const dots = (positions, size, opacity) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions.flat(), 3));
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({
      map: glowTexture, size, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    }));
    scene.add(points);
    return points;
  };
  dots(glows, 1.5, 0.6);

  // Sunbeams from the left windows. Each is a few thin sheets that fade out near the floor.
  for (const z of bays) {
    for (const shift of [-0.9, 0, 0.9]) {
      const beam = new THREE.BufferGeometry();
      beam.setAttribute("position", new THREE.Float32BufferAttribute([-8.9, 11.8, 0, -8.9, 8.9, 0, -1, 0, 0, 3, 0, 0], 3));
      beam.setAttribute("color", new THREE.Float32BufferAttribute([0.022, 0.019, 0.013, 0.022, 0.019, 0.013, 0, 0, 0, 0, 0, 0], 3));
      beam.setIndex([0, 1, 2, 0, 2, 3]);
      const mesh = new THREE.Mesh(beam, new THREE.MeshBasicMaterial({
        vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      }));
      mesh.position.z = z + shift;
      scene.add(mesh);
    }
  }

  // Dust in the light
  const dust = dots(Array.from({ length: 220 }, () => [between(-7, 5), between(0.5, 9), between(-27, -1)]), 0.07, 0.7);

  // ---------- Things you can click ----------

  const targets = [];
  function clickable(action, x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d));
    mesh.position.set(x, y, z);
    mesh.updateMatrixWorld();
    mesh.userData.action = action;
    targets.push(mesh); // not added to the scene, so it's never seen
  }
  for (const door of DOORS) clickable(door.route, door.x, 2.6, DOOR_Z, 3, 5.2, 0.6);
  clickable("shelf", -2.6, 1.5, -27.7, 1.6, 3, 0.6);
  clickable("next", 2.6, 1.3, -27.3, 1.1, 2.4, 0.7);
  clickable("front-desk", 4.3, 1.35, -3.65, 2.8, 2.7, 1.3);

  return {
    scene, doors, targets, showBooks, showPick,
    dropReflection() { reflection.visible = false; floor.material.opacity = 1; },
    update(time, step) {
      dust.position.y = Math.sin(time / 6) * 0.4;
      dust.position.x = Math.sin(time / 9) * 0.5;
      for (const door of doors) {
        door.open += (door.target - door.open) * Math.min(1, step * 3);
        door.swing();
      }
      leaves.forEach((leaf, i) => { leafCopies[i].rotation.y = leaf.rotation.y; });
    },
  };
}
