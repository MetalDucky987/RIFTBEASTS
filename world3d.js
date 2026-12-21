import * as THREE from "./three.module.min.js";

const SKY_COLORS = {
  intro: 0x253b77,
  mode: 0x7ebce4,
  starter: 0x85c9df,
  roam: 0x8dd3ec,
  cards: 0x625a9e,
  tower: 0x52668e,
  battle: 0x83b8dc,
  loss: 0x4a365a,
  credits: 0x253b77,
};

const GROUND_COLORS = {
  intro: 0x151735,
  mode: 0x263b52,
  starter: 0x405b4d,
  roam: 0x416548,
  cards: 0x302958,
  tower: 0x34354c,
  battle: 0x66705a,
  loss: 0x281b2c,
  credits: 0x14162d,
};

const toonGradient = new THREE.DataTexture(
  new Uint8Array([45, 95, 165, 225, 255]),
  5,
  1,
  THREE.RedFormat,
);
toonGradient.needsUpdate = true;
toonGradient.magFilter = THREE.NearestFilter;
toonGradient.minFilter = THREE.NearestFilter;

function material(color, roughness = 0.72) {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonGradient });
}

function terrainHeight(x, z) {
  const rolling =
    Math.sin(x * 0.038) * 2.5 +
    Math.cos(z * 0.031) * 2.2 +
    Math.sin((x + z) * 0.021) * 2.8;
  const ridge = Math.max(0, Math.cos(x * 0.018 + 1.2) * Math.sin(z * 0.015 - 0.7)) * 5;
  const valley = -Math.exp(-((x * x + z * z) / 950)) * 1.4;
  return rolling + ridge + valley;
}

function elementNameFromColor(color) {
  const normalized = Number(color);
  const mapping = {
    0xff876d: "Fire", 0xff6b78: "Dragon", 0x70d9ff: "Ice",
    0x78dea4: "Nature", 0xffd66b: "Storm", 0xb99cff: "Cosmic",
  };
  return mapping[normalized] || "Earth";
}

function addMesh(group, geometry, color, position, scale, rotation = [0, 0, 0]) {
  const mesh = new THREE.Mesh(geometry, material(color));
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addOutline(root, thickness = 1.035) {
  const outlines = new THREE.Group();
  root.children.forEach((child) => {
    if (!child.isMesh || child.material?.transparent) return;
    const outline = new THREE.Mesh(
      child.geometry,
      new THREE.MeshBasicMaterial({ color: 0x171b2d, side: THREE.BackSide }),
    );
    outline.position.copy(child.position);
    outline.rotation.copy(child.rotation);
    outline.scale.copy(child.scale).multiplyScalar(thickness);
    outlines.add(outline);
  });
  root.add(outlines);
  root.userData.outlineGroup = outlines;
}

export class RiftWorld {
  constructor(host) {
    this.host = host;
    this.currentType = "intro";
    this.keys = new Set();
    this.playerVelocity = new THREE.Vector3();
    this.avatar = {
      name: "Hero",
      skin: "#c78f66",
      hairStyle: "Short",
      hair: "#38271f",
      outfit: "#5d74d8",
      starter: "Earth",
    };
    this.disposed = false;
    this.clock = new THREE.Clock();
    this.cameraYaw = 0;
    this.cameraPitch = 0.48;
    this.cameraDistance = 15;
    this.pointer = null;
    this.interactionPoints = [];
    this.activeInteraction = null;
    this.onInteraction = () => {};
    this.mapPoints = [];
    this.mapBounds = 44;
    this.mapEnabled = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(52, 1, 0.1, 180);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.7));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.domElement.className = "world-canvas";
    this.renderer.domElement.setAttribute("aria-label", "RIFTBEASTS 3D world");
    host.append(this.renderer.domElement);

    this.scene.fog = new THREE.Fog(SKY_COLORS.intro, 55, 175);
    this.scene.add(new THREE.HemisphereLight(0xcceeff, 0x677f78, 2.9));
    this.sun = new THREE.DirectionalLight(0xfff8dc, 3.5);
    this.sun.position.set(-18, 28, 14);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.left = -35;
    this.sun.shadow.camera.right = 35;
    this.sun.shadow.camera.top = 35;
    this.sun.shadow.camera.bottom = -35;
    this.scene.add(this.sun);

    this.world = new THREE.Group();
    this.scene.add(this.world);
    this.buildTerrain();
    this.buildDecor();
    this.player = this.createPlayer();
    this.world.add(this.player);
    this.companion = this.createCompanion(this.avatar.starter);
    this.companion.position.set(2.2, 0, 1.2);
    this.world.add(this.companion);
    this.buildBattleFigures();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    this.bindControls();
    this.resize();
    this.setScene("intro");
    this.animate();
  }

  buildTerrain() {
    this.groundGeometry = new THREE.PlaneGeometry(260, 260, 128, 128);
    this.groundGeometry.rotateX(-Math.PI / 2);
    const position = this.groundGeometry.attributes.position;
    const colors = [];
    const regionPalette = [
      [0x4e9c62, -72, -72], [0x9ad8ee, 0, -92], [0xb85d50, 72, -72], [0xb44e40, 92, 0],
      [0xa9dce8, 72, 72], [0x9ac75d, 0, 92], [0x6687d8, -72, 72], [0x6c4f9f, -92, 0],
    ];
    for (let index = 0; index < position.count; index += 1) {
      const x = position.getX(index);
      const z = position.getZ(index);
      const y = terrainHeight(x, z);
      position.setY(index, y);
      const color = new THREE.Color(0x000000);
      let weightTotal = 0;
      regionPalette.forEach(([hex, regionX, regionZ]) => {
        const distanceSquared = (x - regionX) ** 2 + (z - regionZ) ** 2;
        const weight = Math.exp(-distanceSquared / 3600);
        color.add(new THREE.Color(hex).multiplyScalar(weight));
        weightTotal += weight;
      });
      color.multiplyScalar(1 / Math.max(weightTotal, 0.0001));
      const rockTint = Math.max(0, Math.min(1, (y - 2.5) / 7));
      color.lerp(new THREE.Color(0x68645f), rockTint * 0.7);
      const detail = 0.9 + ((Math.sin(x * 0.22) + Math.cos(z * 0.19)) * 0.04);
      color.multiplyScalar(detail);
      colors.push(color.r, color.g, color.b);
    }
    this.groundGeometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    this.groundGeometry.computeVertexNormals();
    this.groundMaterial = new THREE.MeshToonMaterial({
      vertexColors: true,
      gradientMap: toonGradient,
    });
    this.ground = new THREE.Mesh(this.groundGeometry, this.groundMaterial);
    this.ground.receiveShadow = true;
    this.world.add(this.ground);

    this.rift = new THREE.Group();
    this.rift.position.set(0, 8, -27);
    addMesh(this.rift, new THREE.TorusGeometry(6, 0.34, 12, 64), 0x70d9ff, [0, 0, 0], [1, 1, 1]);
    addMesh(this.rift, new THREE.TorusGeometry(4.8, 0.22, 12, 64), 0xb99cff, [0, 0, 0], [1, 1, 1], [0, 0, Math.PI / 4]);
    const core = addMesh(this.rift, new THREE.CircleGeometry(3.7, 48), 0x8ee7ff, [0, 0, 0], [1, 1, 1]);
    core.material.transparent = true;
    core.material.opacity = 0.34;
    core.material.emissive = new THREE.Color(0x8ee7ff);
    core.material.emissiveIntensity = 2;
    this.world.add(this.rift);
  }

  buildDecor() {
    this.decor = new THREE.Group();
    this.world.add(this.decor);
    let seed = 1234567;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let index = 0; index < 115; index += 1) {
      const side = index % 2 === 0 ? -1 : 1;
      const x = side * (8 + random() * 105);
      const z = -110 + random() * 220;
      const y = terrainHeight(x, z);
      const scale = 0.55 + random() * 1.2;
      const tree = new THREE.Group();
      addMesh(tree, new THREE.CylinderGeometry(0.22, 0.42, 2.8, 9), 0x4f3d31, [0, 1.4, 0], [scale, scale, scale]);
      addMesh(tree, new THREE.SphereGeometry(1.3, 10, 8), 0x4aa85d, [-0.35, 3.15, 0], [scale, scale * 1.2, scale]);
      addMesh(tree, new THREE.SphereGeometry(1.15, 10, 8), 0x68bf68, [0.55, 3.45, 0.25], [scale, scale * 1.05, scale]);
      addMesh(tree, new THREE.SphereGeometry(0.95, 10, 8), 0x86d37a, [0, 4.2, -0.1], [scale, scale, scale]);
      tree.position.set(x, y, z);
      tree.rotation.y = random() * Math.PI * 2;
      this.decor.add(tree);
    }

    for (let index = 0; index < 48; index += 1) {
      const x = (random() - 0.5) * 220;
      const z = (random() - 0.5) * 220;
      const crystal = addMesh(
        this.decor,
        new THREE.OctahedronGeometry(0.35 + random() * 0.65, 0),
        index % 2 ? 0xb99cff : 0x70d9ff,
        [x, terrainHeight(x, z) + 1, z],
        [1, 1.8, 1],
        [0, random() * Math.PI, 0],
      );
      crystal.material.emissive = new THREE.Color(index % 2 ? 0x5a3d8c : 0x245b70);
      crystal.material.emissiveIntensity = 0.65;
    }

    for (let index = 0; index < 75; index += 1) {
      const x = (random() - 0.5) * 230;
      const z = (random() - 0.5) * 230;
      const scale = 0.6 + random() * 2.5;
      const rock = addMesh(
        this.decor,
        new THREE.DodecahedronGeometry(scale, 1),
        0x696863,
        [x, terrainHeight(x, z) + scale * 0.35, z],
        [1, 0.65, 0.9],
        [random(), random() * Math.PI, random()],
      );
      rock.material.roughness = 1;
    }

    const grassGeometry = new THREE.ConeGeometry(0.075, 0.72, 3);
    grassGeometry.translate(0, 0.36, 0);
    const grassMaterial = material(0x70b45d);
    const grass = new THREE.InstancedMesh(grassGeometry, grassMaterial, 900);
    const grassTransform = new THREE.Object3D();
    for (let index = 0; index < 900; index += 1) {
      const x = (random() - 0.5) * 235;
      const z = (random() - 0.5) * 235;
      grassTransform.position.set(x, terrainHeight(x, z), z);
      grassTransform.rotation.y = random() * Math.PI * 2;
      const scale = 0.55 + random() * 0.9;
      grassTransform.scale.set(scale, scale, scale);
      grassTransform.updateMatrix();
      grass.setMatrixAt(index, grassTransform.matrix);
    }
    grass.instanceMatrix.needsUpdate = true;
    grass.receiveShadow = true;
    this.decor.add(grass);

    const cloudMaterial = new THREE.MeshToonMaterial({
      color: 0xf0f4f3,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      gradientMap: toonGradient,
    });
    this.clouds = new THREE.Group();
    for (let cloudIndex = 0; cloudIndex < 12; cloudIndex += 1) {
      const cloud = new THREE.Group();
      for (let puffIndex = 0; puffIndex < 5; puffIndex += 1) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(2.5 + random() * 2.2, 12, 8), cloudMaterial);
        puff.scale.set(1.8, 0.62, 1);
        puff.position.set((puffIndex - 2) * 3.2, random() * 1.2, random() * 1.2);
        cloud.add(puff);
      }
      cloud.position.set((random() - 0.5) * 250, 32 + random() * 20, (random() - 0.5) * 250);
      this.clouds.add(cloud);
    }
    this.world.add(this.clouds);
  }

  createPlayer() {
    const player = new THREE.Group();
    player.name = "player";
    const skin = new THREE.Color(this.avatar.skin);
    const outfit = new THREE.Color(this.avatar.outfit);
    this.playerMaterials = {
      skin: material(skin),
      outfit: material(outfit),
      hair: material(this.avatar.hair),
      dark: material(0x24273d),
      shoe: material(0x171a23),
      eye: material(0x241c1c),
      eyeWhite: material(0xfaf7ef),
      leather: material(0x3b2a24),
    };

    const legs = new THREE.Group();
    legs.name = "legs";
    const leftLeg = addMesh(legs, new THREE.CapsuleGeometry(0.2, 1.35, 8, 14), 0x30384f, [-0.3, 1.05, 0], [1, 1, 0.92]);
    const rightLeg = addMesh(legs, new THREE.CapsuleGeometry(0.2, 1.35, 8, 14), 0x30384f, [0.3, 1.05, 0], [1, 1, 0.92]);
    leftLeg.name = "left-leg";
    rightLeg.name = "right-leg";
    player.add(legs);

    addMesh(player, new THREE.CapsuleGeometry(0.52, 1.35, 9, 16), outfit, [0, 2.42, 0], [0.92, 1, 0.67]).material = this.playerMaterials.outfit;
    addMesh(player, new THREE.TorusGeometry(0.46, 0.055, 8, 24), 0x3b2a24, [0, 1.98, 0], [1.1, 1.1, 0.7], [Math.PI / 2, 0, 0]).material = this.playerMaterials.leather;
    addMesh(player, new THREE.BoxGeometry(0.13, 1.48, 0.05), 0xd4b56a, [0, 2.38, 0.38], [1, 1, 1], [0, 0, 0.04]);
    addMesh(player, new THREE.BoxGeometry(0.68, 0.36, 0.12), 0x2b3448, [0, 2.18, 0.35], [1, 1, 1]);
    addMesh(player, new THREE.SphereGeometry(0.42, 28, 20), skin, [0, 3.68, 0], [0.85, 1.02, 0.84]).material = this.playerMaterials.skin;
    addMesh(player, new THREE.CapsuleGeometry(0.14, 1.1, 8, 14), outfit, [-0.63, 2.42, 0], [1, 1, 0.9], [0, 0, -0.1]).material = this.playerMaterials.outfit;
    addMesh(player, new THREE.CapsuleGeometry(0.14, 1.1, 8, 14), outfit, [0.63, 2.42, 0], [1, 1, 0.9], [0, 0, 0.1]).material = this.playerMaterials.outfit;
    addMesh(player, new THREE.SphereGeometry(0.16, 16, 12), skin, [-0.66, 1.8, 0], [1, 1, 1]).material = this.playerMaterials.skin;
    addMesh(player, new THREE.SphereGeometry(0.16, 16, 12), skin, [0.66, 1.8, 0], [1, 1, 1]).material = this.playerMaterials.skin;
    addMesh(player, new THREE.CapsuleGeometry(0.18, 0.42, 8, 14), 0x171a23, [-0.3, 0.25, 0.11], [1.08, 0.62, 1.38]).material = this.playerMaterials.shoe;
    addMesh(player, new THREE.CapsuleGeometry(0.18, 0.42, 8, 14), 0x171a23, [0.3, 0.25, 0.11], [1.08, 0.62, 1.38]).material = this.playerMaterials.shoe;
    this.hairGroup = new THREE.Group();
    player.add(this.hairGroup);
    this.buildHair();

    [-0.14, 0.14].forEach((eyeX) => {
      addMesh(player, new THREE.SphereGeometry(0.052, 14, 10), 0xf2eee8, [eyeX, 3.75, 0.345], [1, 0.72, 0.3]).material = this.playerMaterials.eyeWhite;
      addMesh(player, new THREE.SphereGeometry(0.025, 12, 8), 0x241c1c, [eyeX, 3.75, 0.375], [1, 1, 0.45]).material = this.playerMaterials.eye;
      addMesh(player, new THREE.CapsuleGeometry(0.012, 0.2, 5, 8), 0x392721, [eyeX, 3.86, 0.36], [1, 1, 0.5], [0, 0, Math.PI / 2 + (eyeX < 0 ? 0.08 : -0.08)]);
    });
    addMesh(player, new THREE.CapsuleGeometry(0.035, 0.12, 6, 10), 0xb4785f, [0, 3.61, 0.39], [0.65, 1, 0.5], [Math.PI / 2, 0, 0]);
    addMesh(player, new THREE.TorusGeometry(0.11, 0.014, 6, 16, Math.PI), 0x6f423f, [0, 3.47, 0.36], [1, 0.55, 1], [0, 0, Math.PI]);
    addMesh(player, new THREE.SphereGeometry(0.15, 18, 12), 0xf4a8a8, [-0.25, 3.56, 0.32], [1.3, 0.48, 0.3]);
    addMesh(player, new THREE.SphereGeometry(0.15, 18, 12), 0xf4a8a8, [0.25, 3.56, 0.32], [1.3, 0.48, 0.3]);
    addOutline(player, 1.045);
    player.scale.setScalar(0.9);
    return player;
  }

  buildHair() {
    this.hairGroup.clear();
    const style = this.avatar.hairStyle;
    if (style === "Long") {
      addMesh(this.hairGroup, new THREE.SphereGeometry(0.46, 24, 18), this.avatar.hair, [0, 3.86, -0.1], [1.02, 0.82, 1.04]).material = this.playerMaterials.hair;
      addMesh(this.hairGroup, new THREE.CapsuleGeometry(0.33, 1.05, 9, 16), this.avatar.hair, [0, 3.15, -0.39], [1, 1, 0.54]).material = this.playerMaterials.hair;
    } else if (style === "Spiked") {
      for (let index = 0; index < 7; index += 1) {
        addMesh(
          this.hairGroup,
          new THREE.ConeGeometry(0.18, 0.7, 6),
          this.avatar.hair,
          [-0.48 + index * 0.16, 4.0 + (index % 2) * 0.1, 0],
          [1, 1, 1],
          [0, 0, (3 - index) * 0.12],
        ).material = this.playerMaterials.hair;
      }
    } else if (style === "Bun") {
      addMesh(this.hairGroup, new THREE.SphereGeometry(0.45, 24, 18), this.avatar.hair, [0, 3.91, -0.08], [1.02, 0.68, 1.02]).material = this.playerMaterials.hair;
      addMesh(this.hairGroup, new THREE.SphereGeometry(0.23, 18, 14), this.avatar.hair, [0, 4.25, -0.08], [1, 1, 1]).material = this.playerMaterials.hair;
    } else {
      addMesh(this.hairGroup, new THREE.SphereGeometry(0.45, 24, 18), this.avatar.hair, [0, 3.91, -0.08], [1.03, 0.64, 1.02]).material = this.playerMaterials.hair;
    }
  }

  createCompanion(element) {
    const colors = {
      Earth: [0x78966d, 0xd4b56a, 0x354c38],
      Shadow: [0x665386, 0xc3a3e8, 0x30263f],
      Fire: [0xc96343, 0xffc25f, 0x57262b],
      Ice: [0x8ecbdc, 0xe9ffff, 0x456c82],
      Nature: [0x5e9a62, 0xb9e39a, 0x294b38],
      Storm: [0x5e79b7, 0xffed77, 0x283b6a],
      Cosmic: [0x7d67a7, 0x8ff4ff, 0x2e2454],
      Dragon: [0xb14f5d, 0xffad68, 0x5f2736],
      Magic: [0x9b78c5, 0xffe99a, 0x4b386d],
    };
    const [base, accent, dark] = colors[element] || colors.Earth;
    const companion = new THREE.Group();
    const hide = material(base);
    addMesh(companion, new THREE.CapsuleGeometry(0.58, 0.8, 10, 20), base, [0, 0.8, -0.08], [1.1, 1, 1.28]).material = hide;
    addMesh(companion, new THREE.SphereGeometry(0.52, 24, 18), base, [0, 1.5, 0.3], [1, 0.9, 0.96]).material = hide;
    addMesh(companion, new THREE.SphereGeometry(0.28, 20, 14), dark, [0, 1.3, 0.77], [1, 0.7, 0.55]);
    addMesh(companion, new THREE.SphereGeometry(0.06, 14, 10), 0x11131c, [0, 1.27, 1.03], [1, 0.7, 0.55]);
    [-1, 1].forEach((side) => {
      addMesh(companion, new THREE.SphereGeometry(0.12, 16, 12), 0xf7f5ed, [side * 0.2, 1.58, 0.74], [1, 1.05, 0.45]);
      addMesh(companion, new THREE.SphereGeometry(0.066, 14, 10), accent, [side * 0.2, 1.58, 0.81], [1, 1, 0.45]);
      addMesh(companion, new THREE.SphereGeometry(0.025, 12, 8), 0xffffff, [side * 0.2 - 0.018, 1.62, 0.845], [1, 1, 0.35]);
      addMesh(companion, new THREE.CapsuleGeometry(0.1, 0.72, 8, 14), dark, [side * 0.42, 0.38, 0.26], [1, 1, 1], [0.08, 0, side * -0.03]);
      addMesh(companion, new THREE.CapsuleGeometry(0.1, 0.72, 8, 14), dark, [side * 0.42, 0.38, -0.4], [1, 1, 1], [-0.08, 0, side * 0.03]);
      addMesh(companion, new THREE.ConeGeometry(0.22, 0.74, 10), accent, [side * 0.37, 1.94, 0.24], [1, 1, 1], [0, 0, side * -0.25]);
    });
    const tail = addMesh(companion, new THREE.CapsuleGeometry(0.11, 1.0, 8, 16), base, [0, 0.85, -1.0], [1, 1, 1], [Math.PI / 2.7, 0, 0]);
    tail.material = hide;
    for (let index = 0; index < 3; index += 1) {
      addMesh(companion, new THREE.ConeGeometry(0.13, 0.36, 8), accent, [0, 1.02 + index * 0.17, -0.76 + index * 0.15], [1, 1, 1], [-Math.PI / 2.8, 0, 0]);
    }
    if (["Dragon", "Shadow", "Storm"].includes(element)) {
      [-1, 1].forEach((side) => {
        const wing = addMesh(
          companion,
          new THREE.ConeGeometry(0.8, 1.65, 4),
          accent,
          [side * 0.76, 1.05, -0.38],
          [0.92, 1, 0.18],
          [-0.15, 0, side * -0.88],
        );
        wing.material = new THREE.MeshToonMaterial({
          color: accent,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          gradientMap: toonGradient,
        });
      });
    } else if (element === "Ice") {
      for (let index = 0; index < 7; index += 1) {
        const crystal = addMesh(
          companion,
          new THREE.OctahedronGeometry(0.1, 0),
          accent,
          [Math.sin(index * 2.4) * 0.45, 0.95 + (index % 3) * 0.22, Math.cos(index * 2.4) * 0.48],
          [0.55, 2.1, 0.55],
        );
        crystal.material.emissive = new THREE.Color(accent);
        crystal.material.emissiveIntensity = 0.5;
      }
    } else if (element === "Fire") {
      for (let index = 0; index < 5; index += 1) {
        const flame = addMesh(
          companion,
          new THREE.ConeGeometry(0.12, 0.55, 7),
          accent,
          [(index - 2) * 0.12, 1.22 + (index % 2) * 0.13, -0.78],
          [1, 1, 1],
          [-Math.PI / 2.5, 0, 0],
        );
        flame.material.emissive = new THREE.Color(0xff6638);
        flame.material.emissiveIntensity = 1.1;
      }
    } else {
      for (let index = 0; index < 14; index += 1) {
        const angle = index / 14 * Math.PI * 2;
        addMesh(
          companion,
          new THREE.ConeGeometry(0.045, 0.26, 5),
          accent,
          [Math.sin(angle) * 0.48, 1.82 + Math.sin(index * 2) * 0.08, 0.2 + Math.cos(angle) * 0.45],
          [1, 1, 1],
          [Math.cos(angle) * 0.35, 0, Math.sin(angle) * 0.35],
        );
      }
    }
    companion.userData.animateTail = tail;
    companion.userData.element = element;
    companion.scale.setScalar(0.9);
    addOutline(companion, 1.05);
    return companion;
  }

  buildBattleFigures() {
    this.opponents = new THREE.Group();
    for (let index = 0; index < 3; index += 1) {
      const opponent = this.createCompanion(["Shadow", "Fire", "Ice"][index]);
      opponent.scale.multiplyScalar(1.12);
      opponent.position.set(-6 + index * 6, 0, -9);
      opponent.rotation.y = Math.PI;
      this.opponents.add(opponent);
    }
    this.opponents.visible = false;
    this.world.add(this.opponents);
  }

  bindControls() {
    window.addEventListener("keydown", (event) => {
      if (event.target.matches("input, textarea, select")) return;
      this.keys.add(event.key.toLowerCase());
      if (event.key.toLowerCase() === "e" && this.activeInteraction) {
        event.preventDefault();
        this.onInteraction(this.activeInteraction);
      }
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) event.preventDefault();
    });
    window.addEventListener("keyup", (event) => this.keys.delete(event.key.toLowerCase()));
    window.addEventListener("blur", () => {
      this.keys.clear();
    });
    this.renderer.domElement.addEventListener("pointerdown", (event) => {
      this.pointer = { x: event.clientX, y: event.clientY, id: event.pointerId };
      this.renderer.domElement.setPointerCapture(event.pointerId);
    });
    this.renderer.domElement.addEventListener("pointermove", (event) => {
      if (!this.pointer || event.pointerId !== this.pointer.id) return;
      this.cameraYaw -= (event.clientX - this.pointer.x) * 0.008;
      this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + (event.clientY - this.pointer.y) * 0.006, 0.18, 0.95);
      this.pointer.x = event.clientX;
      this.pointer.y = event.clientY;
    });
    this.renderer.domElement.addEventListener("pointerup", () => {
      this.pointer = null;
    });
    this.renderer.domElement.addEventListener("wheel", (event) => {
      event.preventDefault();
      this.cameraDistance = THREE.MathUtils.clamp(this.cameraDistance + event.deltaY * 0.012, 7, 27);
    }, { passive: false });
  }

  updateAvatar(config) {
    this.avatar = { ...this.avatar, ...config };
    this.playerMaterials.skin.color.set(this.avatar.skin);
    this.playerMaterials.outfit.color.set(this.avatar.outfit);
    this.playerMaterials.hair.color.set(this.avatar.hair);
    this.buildHair();
    if (this.companion?.userData.element !== this.avatar.starter) {
      this.world.remove(this.companion);
      this.companion = this.createCompanion(this.avatar.starter);
      this.world.add(this.companion);
    }
  }

  setScene(type) {
    this.currentType = type;
    const sky = SKY_COLORS[type] || SKY_COLORS.mode;
    this.scene.background = new THREE.Color(sky);
    this.scene.fog.color.setHex(sky);
    this.opponents.visible = type === "battle";
    this.decor.visible = !["cards", "credits", "battle"].includes(type);
    this.rift.visible = ["intro", "mode", "starter", "credits"].includes(type);
    this.player.position.set(0, 0, type === "battle" ? 8 : 7);
    this.cameraYaw = type === "starter" ? Math.PI : Math.PI;
    this.player.rotation.y = type === "starter" ? 0 : Math.PI;
    this.companion.position.set(2.2, 0, 8.2);
    this.host.dataset.scene = type;
  }

  setInteractionPoints(points, onInteraction) {
    this.interactionPoints.forEach((point) => this.world.remove(point.group));
    this.interactionPoints = points.map((point) => {
      const group = new THREE.Group();
      const color = point.color || 0x70d9ff;
      const marker = this.createInteractionGlow(group, color);
      this.buildInteractionLandmark(group, point.kind, color);
      group.position.set(...point.position);
      group.userData = { ...point };
      this.world.add(group);
      const roamingOrigin = group.position.clone();
      return { ...point, group, marker, roamingOrigin, roamingPhase: point.position[0] * 0.11 + point.position[2] * 0.07 };
    });
    this.onInteraction = onInteraction;
  }

  createInteractionGlow(group, color) {
    const marker = new THREE.Group();
    for (let index = 0; index < 7; index += 1) {
      const angle = index * Math.PI * 2 / 7;
      const spark = addMesh(
        marker,
        new THREE.OctahedronGeometry(0.055 + (index % 2) * 0.035, 0),
        color,
        [Math.cos(angle) * 1.15, 2.2 + (index % 2) * 0.3, Math.sin(angle) * 1.15],
        [1, 1.4, 1],
      );
      spark.material.emissive = new THREE.Color(color);
      spark.material.emissiveIntensity = 1.8;
    }
    group.add(marker);
    return marker;
  }

  configureMinimap(points, bounds = 44, enabled = true) {
    this.mapPoints = points.map((point) => ({
      key: point.key,
      label: point.mapLabel || point.label,
      color: point.color || 0x70d9ff,
      position: [...point.position],
      kind: point.kind,
    }));
    this.mapBounds = bounds;
    this.mapEnabled = enabled;
    this.host.dataset.mapMarkers = String(this.mapPoints.length);
    this.host.dispatchEvent(new CustomEvent("mapchange", {
      detail: {
        enabled,
        points: this.mapPoints,
        bounds,
        player: [this.player.position.x, this.player.position.z],
        yaw: this.cameraYaw - this.player.rotation.y,
      },
    }));
  }

  buildInteractionLandmark(group, kind, color) {
    if (kind === "trainer") {
      const npc = this.createNpc(color);
      group.add(npc);
    } else if (kind === "cards") {
      addMesh(group, new THREE.BoxGeometry(2.6, 0.12, 1.2), 0x5b3b29, [0, 0.72, 0], [1, 1, 1]);
      addMesh(group, new THREE.BoxGeometry(0.13, 0.85, 0.13), 0x412d22, [-1.05, 0.35, -0.42], [1, 1, 1]);
      addMesh(group, new THREE.BoxGeometry(0.13, 0.85, 0.13), 0x412d22, [1.05, 0.35, -0.42], [1, 1, 1]);
      addMesh(group, new THREE.BoxGeometry(0.13, 0.85, 0.13), 0x412d22, [-1.05, 0.35, 0.42], [1, 1, 1]);
      addMesh(group, new THREE.BoxGeometry(0.13, 0.85, 0.13), 0x412d22, [1.05, 0.35, 0.42], [1, 1, 1]);
      for (let index = 0; index < 5; index += 1) {
        addMesh(group, new THREE.BoxGeometry(0.32, 0.48, 0.06), index % 2 ? color : 0x332a68, [-0.85 + index * 0.42, 1.0, 0.15], [1, 1, 1], [-0.15, 0, -0.12 + index * 0.05]);
      }
      const trader = this.createNpc(color);
      trader.scale.setScalar(0.72);
      trader.position.set(0, 0.8, -0.9);
      group.add(trader);
    } else if (kind === "tower") {
      addMesh(group, new THREE.CylinderGeometry(1.2, 1.55, 3.8, 12), 0x515367, [0, 1.9, 0], [1, 1, 1]);
      addMesh(group, new THREE.ConeGeometry(1.5, 1.0, 12), color, [0, 4.25, 0], [1, 1, 1]);
      addMesh(group, new THREE.BoxGeometry(0.42, 1.8, 0.24), 0x171827, [0, 0.9, 1.16], [1, 1, 1]);
      [-0.65, 0.65].forEach((x) => addMesh(group, new THREE.BoxGeometry(0.28, 0.48, 0.22), color, [x, 2.5, 1.12], [1, 1, 1]));
    } else if (kind === "portal") {
      addMesh(group, new THREE.CylinderGeometry(0.38, 0.52, 3.2, 12), 0x5b5d64, [-1.3, 1.6, 0], [1, 1, 1], [0, 0, -0.05]);
      addMesh(group, new THREE.CylinderGeometry(0.38, 0.52, 3.2, 12), 0x5b5d64, [1.3, 1.6, 0], [1, 1, 1], [0, 0, 0.05]);
      addMesh(group, new THREE.TorusGeometry(1.3, 0.2, 10, 30, Math.PI), 0x676972, [0, 2.75, 0], [1, 1, 1]);
      const glow = addMesh(group, new THREE.CircleGeometry(1.08, 32), color, [0, 1.52, 0], [1, 1.25, 1]);
      glow.material.transparent = true;
      glow.material.opacity = 0.25;
      glow.material.emissive = new THREE.Color(color);
      glow.material.emissiveIntensity = 1.4;
    } else if (kind === "creature") {
      const creature = this.createCompanion(elementNameFromColor(color));
      creature.scale.setScalar(0.94);
      group.add(creature);
    } else if (kind === "tracker") {
      addMesh(group, new THREE.BoxGeometry(1.35, 0.55, 0.85), 0x5c4030, [0, 0.3, 0], [1, 1, 1]);
      addMesh(group, new THREE.CylinderGeometry(0.04, 0.04, 1.15, 8), 0x30343c, [0.2, 0.85, -0.1], [1, 1, 1], [0, 0, -0.6]);
      addMesh(group, new THREE.TorusGeometry(0.26, 0.035, 8, 20), 0xcaa85f, [0.5, 1.3, -0.1], [1, 1, 1], [Math.PI / 2, 0, 0]);
      for (let index = 0; index < 5; index += 1) {
        addMesh(group, new THREE.SphereGeometry(0.08, 10, 7), 0x8b6848, [-0.7 + index * 0.32, 0.62 + (index % 2) * 0.08, 0.28], [1.3, 0.5, 1]);
      }
    } else {
      addMesh(group, new THREE.CylinderGeometry(0.32, 0.42, 1.2, 10), 0x695440, [0, 0.6, 0], [1, 1, 1]);
      addMesh(group, new THREE.SphereGeometry(0.48, 18, 12), 0x4f7e4f, [0, 1.35, 0], [1.2, 0.65, 1.2]);
    }
  }

  createNpc(color) {
    const npc = new THREE.Group();
    const coat = new THREE.Color(color).multiplyScalar(0.62);
    addMesh(npc, new THREE.CapsuleGeometry(0.18, 1.25, 8, 14), 0x30384f, [-0.26, 1.0, 0], [1, 1, 0.9]);
    addMesh(npc, new THREE.CapsuleGeometry(0.18, 1.25, 8, 14), 0x30384f, [0.26, 1.0, 0], [1, 1, 0.9]);
    addMesh(npc, new THREE.CapsuleGeometry(0.48, 1.25, 9, 16), coat, [0, 2.3, 0], [0.9, 1, 0.64]);
    addMesh(npc, new THREE.CapsuleGeometry(0.13, 1.0, 8, 14), coat, [-0.6, 2.25, 0], [1, 1, 0.9], [0, 0, -0.1]);
    addMesh(npc, new THREE.CapsuleGeometry(0.13, 1.0, 8, 14), coat, [0.6, 2.25, 0], [1, 1, 0.9], [0, 0, 0.1]);
    addMesh(npc, new THREE.SphereGeometry(0.38, 24, 18), 0xc99470, [0, 3.52, 0], [0.86, 1.04, 0.84]);
    addMesh(npc, new THREE.SphereGeometry(0.39, 20, 14), 0x30231f, [0, 3.76, -0.08], [1, 0.7, 1]);
    addMesh(npc, new THREE.SphereGeometry(0.035, 12, 8), 0x211b1b, [-0.13, 3.58, 0.31], [1, 1, 0.4]);
    addMesh(npc, new THREE.SphereGeometry(0.035, 12, 8), 0x211b1b, [0.13, 3.58, 0.31], [1, 1, 0.4]);
    addMesh(npc, new THREE.CapsuleGeometry(0.16, 0.52, 8, 14), coat, [0, 2.9, 0], [1, 1, 0.85], [0, 0, 0]);
    addMesh(npc, new THREE.BoxGeometry(0.88, 0.24, 0.18), 0x322920, [0, 2.04, 0.36], [1, 1, 1]);
    addMesh(npc, new THREE.TorusGeometry(0.1, 0.012, 6, 14, Math.PI), 0x6f423f, [0, 3.36, 0.32], [1, 0.55, 1], [0, 0, Math.PI]);
    addMesh(npc, new THREE.SphereGeometry(0.12, 18, 12), 0xf4a8a8, [-0.24, 3.43, 0.28], [1.25, 0.45, 0.25]);
    addMesh(npc, new THREE.SphereGeometry(0.12, 18, 12), 0xf4a8a8, [0.24, 3.43, 0.28], [1.25, 0.45, 0.25]);
    addOutline(npc, 1.04);
    return npc;
  }

  clearInteractions() {
    this.interactionPoints.forEach((point) => this.world.remove(point.group));
    this.interactionPoints = [];
    this.activeInteraction = null;
    this.mapEnabled = false;
    this.host.dispatchEvent(new CustomEvent("mapchange", { detail: { enabled: false } }));
  }

  teleport(position) {
    this.player.position.set(position[0], terrainHeight(position[0], position[2]), position[2]);
    this.companion.position.set(position[0] + 2.2, terrainHeight(position[0] + 2.2, position[2] + 1.2), position[2] + 1.2);
  }

  setBattle(playerPet, enemyPet) {
    this.avatar.starter = playerPet?.element || this.avatar.starter;
    this.world.remove(this.companion);
    this.companion = this.createCompanion(playerPet?.element || this.avatar.starter);
    this.world.add(this.companion);
    this.opponents.clear();
    const opponent = this.createCompanion(enemyPet?.element || "Shadow");
    opponent.position.set(0, 0, -8);
    opponent.rotation.y = 0;
    opponent.scale.setScalar(1.18);
    this.opponents.add(opponent);
    this.opponents.visible = true;
    this.companion.position.set(2.2, 0, 8.2);
  }

  resize() {
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  updatePlayer(delta) {
    const inputX = (this.isDown("d", "arrowright") ? 1 : 0) - (this.isDown("a", "arrowleft") ? 1 : 0);
    const inputForward = (this.isDown("w", "arrowup") ? 1 : 0) - (this.isDown("s", "arrowdown") ? 1 : 0);
    const moving = inputX !== 0 || inputForward !== 0;
    if (moving) {
      const angle = Math.atan2(inputX, inputForward) + this.cameraYaw;
      const target = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle)).normalize();
      this.playerVelocity.lerp(target.multiplyScalar(7.2), Math.min(1, delta * 9));
      this.player.rotation.y = THREE.MathUtils.lerp(this.player.rotation.y, angle, Math.min(1, delta * 12));
      this.player.position.addScaledVector(this.playerVelocity, delta);
      const mapLimit = Math.max(34, this.mapBounds - 8);
      this.player.position.x = THREE.MathUtils.clamp(this.player.position.x, -mapLimit, mapLimit);
      this.player.position.z = THREE.MathUtils.clamp(this.player.position.z, -mapLimit, mapLimit);
      this.player.position.y = terrainHeight(this.player.position.x, this.player.position.z);
      const legs = this.player.getObjectByName("legs");
      legs.children[0].rotation.x = Math.sin(performance.now() * 0.012) * 0.55;
      legs.children[1].rotation.x = -legs.children[0].rotation.x;
    } else {
      this.playerVelocity.multiplyScalar(Math.max(0, 1 - delta * 8));
      const legs = this.player.getObjectByName("legs");
      legs.children.forEach((leg) => {
        leg.rotation.x *= 0.8;
      });
    }

    this.player.position.y = terrainHeight(this.player.position.x, this.player.position.z);
    const companionOffset = new THREE.Vector3(2.2, 0, 1.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.player.rotation.y);
    const companionTarget = this.player.position.clone().add(companionOffset);
    companionTarget.y = terrainHeight(companionTarget.x, companionTarget.z);
    this.companion.position.lerp(companionTarget, Math.min(1, delta * 3.5));
    this.companion.rotation.y = this.player.rotation.y;
  }

  playRiftOrbCapture({ shakes = 3, success = false, duration = 2600 } = {}, onComplete) {
    if (this.captureOrb) {
      this.world.remove(this.captureOrb);
      this.captureOrb = null;
    }
    const orb = new THREE.Group();
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 28, 20),
      new THREE.MeshPhysicalMaterial({
        color: 0x70d9ff,
        roughness: 0.22,
        metalness: 0.22,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
      }),
    );
    orb.add(shell);
    const ring = addMesh(orb, new THREE.TorusGeometry(0.39, 0.07, 10, 32), 0xb99cff, [0, 0, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    ring.material.emissive = new THREE.Color(0xb99cff);
    ring.material.emissiveIntensity = 1.2;
    const core = addMesh(orb, new THREE.CircleGeometry(0.12, 24), 0xf7f5ff, [0, 0, 0.34], [1, 1, 1]);
    core.material.emissive = new THREE.Color(0xf7f5ff);
    const startPosition = this.player.position.clone().add(new THREE.Vector3(-1.2, 2.5, 0));
    orb.position.copy(startPosition);
    this.world.add(orb);
    this.captureOrb = orb;

    const start = performance.now();
    const target = new THREE.Vector3(0, terrainHeight(0, -8) + 1.4, -8);
    const animate = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      if (progress < 0.42) {
        const throwProgress = progress / 0.42;
        orb.position.lerpVectors(startPosition, target, throwProgress);
        orb.position.y += Math.sin(throwProgress * Math.PI) * 0.8;
        orb.rotation.x += 0.28;
        orb.rotation.z += 0.34;
      } else if (progress < 0.9) {
        const shakeProgress = (progress - 0.42) / 0.48;
        orb.position.copy(target);
        orb.rotation.z = Math.sin(shakeProgress * Math.PI * 2 * shakes) * 0.28;
        ring.rotation.z += 0.08;
        ring.material.emissiveIntensity = 1 + Math.sin(shakeProgress * Math.PI * 2 * shakes) * 0.8;
      } else {
        orb.position.copy(target);
        orb.scale.setScalar(success ? 1 + Math.sin((progress - 0.9) * 10 * Math.PI) * 0.16 : 0.7 + progress * 0.3);
      }
      if (progress < 1) requestAnimationFrame(animate);
      else {
        this.world.remove(orb);
        this.captureOrb = null;
        onComplete();
      }
    };
    requestAnimationFrame(animate);
  }

  isDown(...keys) {
    return keys.some((key) => this.keys.has(key));
  }

  updateCamera(delta) {
    const distance = this.currentType === "battle" ? 19 : this.cameraDistance;
    const target = this.player.position.clone();
    target.y += 2.25;
    const verticalDistance = Math.sin(this.cameraPitch) * distance;
    const horizontalDistance = Math.cos(this.cameraPitch) * distance;
    const desired = target.clone().add(new THREE.Vector3(
      -Math.sin(this.cameraYaw) * horizontalDistance,
      verticalDistance,
      -Math.cos(this.cameraYaw) * horizontalDistance,
    ));
    desired.y = Math.max(desired.y, terrainHeight(desired.x, desired.z) + 2.5);
    this.camera.position.lerp(desired, Math.min(1, delta * 4));
    this.camera.lookAt(target);
  }

  animate() {
    if (this.disposed) return;
    requestAnimationFrame(() => this.animate());
    const delta = Math.min(this.clock.getDelta(), 0.1);
    const elapsed = this.clock.elapsedTime;
    this.updatePlayer(delta);
    this.updateCamera(delta);
    this.rift.rotation.z += delta * 0.18;
    this.rift.position.y = 8 + Math.sin(elapsed * 1.4) * 0.3;
    if (this.clouds) this.clouds.position.x = Math.sin(elapsed * 0.01) * 8;
    this.companion.position.y = terrainHeight(this.companion.position.x, this.companion.position.z) + Math.sin(elapsed * 3) * 0.08;
    if (this.companion.userData.animateTail) {
      this.companion.userData.animateTail.rotation.z = Math.sin(elapsed * 3.5) * 0.12;
    }
    this.opponents.children.forEach((opponent, index) => {
      opponent.position.y = Math.sin(elapsed * 2.2 + index) * 0.12;
    });
    let nearest = null;
    let nearestDistance = Infinity;
    this.interactionPoints.forEach((point, index) => {
      if (point.roaming) {
        const angle = elapsed * point.speed + point.roamingPhase;
        const radius = 7.5 + (index % 3) * 2.2;
        point.group.position.x = point.roamingOrigin.x + Math.sin(angle) * radius;
        point.group.position.z = point.roamingOrigin.z + Math.cos(angle) * radius;
        point.group.position.y = terrainHeight(point.group.position.x, point.group.position.z)
          + (point.flying ? 4.5 + Math.sin(elapsed * 2 + index) * 1.1 : 0);
        point.group.rotation.y = angle + Math.PI / 2;
      }
      point.marker.rotation.z += delta * 0.65;
      point.marker.position.y = Math.sin(elapsed * 2.5 + index) * 0.12;
      if (!point.roaming) point.group.position.y = terrainHeight(point.group.position.x, point.group.position.z);
      const distance = point.group.position.distanceTo(this.player.position);
      if (distance < 9 && distance < nearestDistance) {
        nearest = point;
        nearestDistance = distance;
      }
    });
    const previousKey = this.activeInteraction?.key;
    this.activeInteraction = nearest;
    if (previousKey !== nearest?.key) {
      this.host.dispatchEvent(new CustomEvent("interactionchange", {
        detail: nearest ? { label: nearest.label, key: nearest.key } : null,
      }));
    }
    if (this.mapEnabled) {
      this.host.dataset.playerX = this.player.position.x.toFixed(1);
      this.host.dataset.playerZ = this.player.position.z.toFixed(1);
      this.host.dispatchEvent(new CustomEvent("mapmove", {
        detail: {
          player: [this.player.position.x, this.player.position.z],
          yaw: this.player.rotation.y,
          activeKey: this.activeInteraction?.key || null,
          points: this.mapPoints,
          bounds: this.mapBounds,
        },
      }));
    }
    this.renderer.render(this.scene, this.camera);
  }
}
