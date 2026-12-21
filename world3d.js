import * as THREE from "./three.module.min.js";

const SKY_COLORS = {
  intro: 0x111329,
  mode: 0x152044,
  starter: 0x182c43,
  roam: 0x315c52,
  cards: 0x211a43,
  tower: 0x161932,
  battle: 0x24334f,
  loss: 0x241522,
  credits: 0x111329,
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

function material(color, roughness = 0.72) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.08 });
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
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.domElement.className = "world-canvas";
    this.renderer.domElement.setAttribute("aria-label", "RIFTBEASTS 3D world");
    host.append(this.renderer.domElement);

    this.scene.fog = new THREE.Fog(SKY_COLORS.intro, 28, 95);
    this.scene.add(new THREE.HemisphereLight(0xf0fbff, 0x4b4b45, 2.7));
    this.sun = new THREE.DirectionalLight(0xfff3dc, 4.1);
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
      [0x315c42, -72, -72], [0x527e91, 0, -92], [0x74423b, 72, -72], [0x5a3c39, 92, 0],
      [0x73919a, 72, 72], [0x687a42, 0, 92], [0x394f79, -72, 72], [0x3b315d, -92, 0],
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
    this.groundMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.02,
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
      addMesh(tree, new THREE.SphereGeometry(1.3, 10, 8), 0x245b45, [-0.35, 3.15, 0], [scale, scale * 1.2, scale]);
      addMesh(tree, new THREE.SphereGeometry(1.15, 10, 8), 0x39705a, [0.55, 3.45, 0.25], [scale, scale * 1.05, scale]);
      addMesh(tree, new THREE.SphereGeometry(0.95, 10, 8), 0x4a7b5f, [0, 4.2, -0.1], [scale, scale, scale]);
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
    const grassMaterial = new THREE.MeshStandardMaterial({ color: 0x57754a, roughness: 1 });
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

    const cloudMaterial = new THREE.MeshStandardMaterial({
      color: 0xf0f4f3,
      roughness: 1,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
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
      skin: new THREE.MeshStandardMaterial({ color: skin, roughness: 0.62, metalness: 0 }),
      outfit: material(outfit),
      hair: new THREE.MeshStandardMaterial({ color: this.avatar.hair, roughness: 0.86 }),
      dark: material(0x24273d),
      shoe: new THREE.MeshStandardMaterial({ color: 0x171a23, roughness: 0.9 }),
      eye: new THREE.MeshStandardMaterial({ color: 0x241c1c, roughness: 0.35 }),
    };

    const legs = new THREE.Group();
    legs.name = "legs";
    const leftLeg = addMesh(legs, new THREE.CapsuleGeometry(0.2, 1.35, 8, 14), 0x30384f, [-0.3, 1.05, 0], [1, 1, 0.92]);
    const rightLeg = addMesh(legs, new THREE.CapsuleGeometry(0.2, 1.35, 8, 14), 0x30384f, [0.3, 1.05, 0], [1, 1, 0.92]);
    leftLeg.name = "left-leg";
    rightLeg.name = "right-leg";
    player.add(legs);

    addMesh(player, new THREE.CapsuleGeometry(0.52, 1.35, 9, 16), outfit, [0, 2.42, 0], [0.92, 1, 0.67]).material = this.playerMaterials.outfit;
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

    addMesh(player, new THREE.SphereGeometry(0.038, 14, 10), 0x241c1c, [-0.14, 3.75, 0.35], [1, 1, 0.4]).material = this.playerMaterials.eye;
    addMesh(player, new THREE.SphereGeometry(0.038, 14, 10), 0x241c1c, [0.14, 3.75, 0.35], [1, 1, 0.4]).material = this.playerMaterials.eye;
    addMesh(player, new THREE.CapsuleGeometry(0.035, 0.12, 6, 10), 0xb4785f, [0, 3.61, 0.39], [0.65, 1, 0.5], [Math.PI / 2, 0, 0]);
    addMesh(player, new THREE.TorusGeometry(0.11, 0.014, 6, 16, Math.PI), 0x6f423f, [0, 3.47, 0.36], [1, 0.55, 1], [0, 0, Math.PI]);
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
      Earth: [0x78966d, 0xd4b56a],
      Shadow: [0x665386, 0xc3a3e8],
      Fire: [0xc96343, 0xffc25f],
      Ice: [0x8ecbdc, 0xe9ffff],
      Magic: [0x9b78c5, 0xffe99a],
    };
    const [base, accent] = colors[element] || colors.Earth;
    const companion = new THREE.Group();
    addMesh(companion, new THREE.SphereGeometry(0.78, 16, 12), base, [0, 0.84, 0], [1.1, 0.8, 1.2]);
    addMesh(companion, new THREE.SphereGeometry(0.62, 16, 12), base, [0, 1.52, 0.22], [1, 0.92, 0.95]);
    addMesh(companion, new THREE.ConeGeometry(0.25, 0.7, 7), accent, [-0.43, 2.05, 0.2], [1, 1, 1], [0, 0, -0.28]);
    addMesh(companion, new THREE.ConeGeometry(0.25, 0.7, 7), accent, [0.43, 2.05, 0.2], [1, 1, 1], [0, 0, 0.28]);
    addMesh(companion, new THREE.SphereGeometry(0.08, 10, 8), 0xffffff, [-0.2, 1.6, 0.72], [1, 1, 0.4]);
    addMesh(companion, new THREE.SphereGeometry(0.08, 10, 8), 0xffffff, [0.2, 1.6, 0.72], [1, 1, 0.4]);
    addMesh(companion, new THREE.CylinderGeometry(0.18, 0.22, 0.8, 7), base, [-0.48, 0.38, 0.28], [1, 1, 1]);
    addMesh(companion, new THREE.CylinderGeometry(0.18, 0.22, 0.8, 7), base, [0.48, 0.38, 0.28], [1, 1, 1]);
    companion.userData.element = element;
    companion.scale.setScalar(0.82);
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
      const marker = addMesh(group, new THREE.TorusGeometry(0.72, 0.07, 8, 32), color, [0, 1.7, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
      marker.material.emissive = new THREE.Color(color);
      marker.material.emissiveIntensity = 1.2;
      const beacon = addMesh(group, new THREE.CylinderGeometry(0.45, 0.8, 0.28, 18), color, [0, 0.14, 0], [1, 1, 1]);
      beacon.material.transparent = true;
      beacon.material.opacity = 0.58;
      beacon.material.emissive = new THREE.Color(color);
      beacon.material.emissiveIntensity = 0.7;
      this.buildInteractionLandmark(group, point.kind, color);
      group.position.set(...point.position);
      group.userData = { ...point };
      this.world.add(group);
      return { ...point, group, marker, beacon };
    });
    this.onInteraction = onInteraction;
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
      const pack = addMesh(group, new THREE.BoxGeometry(1.05, 1.45, 0.16), 0x332a68, [0, 1.2, 0], [1, 1, 1], [-0.1, 0.2, -0.08]);
      pack.material.emissive = new THREE.Color(color);
      pack.material.emissiveIntensity = 0.28;
      addMesh(group, new THREE.OctahedronGeometry(0.3, 0), color, [0, 1.2, 0.13], [1, 1.4, 0.35]);
    } else if (kind === "tower") {
      addMesh(group, new THREE.CylinderGeometry(0.75, 1.0, 2.3, 7), 0x464a63, [0, 1.15, 0], [1, 1, 1]);
      addMesh(group, new THREE.ConeGeometry(0.9, 0.75, 7), color, [0, 2.68, 0], [1, 1, 1]);
    } else if (kind === "portal") {
      addMesh(group, new THREE.TorusGeometry(0.92, 0.14, 8, 30), color, [0, 1.3, 0], [1, 1, 1]);
      const glow = addMesh(group, new THREE.CircleGeometry(0.78, 30), color, [0, 1.3, 0], [1, 1, 1]);
      glow.material.transparent = true;
      glow.material.opacity = 0.34;
    } else {
      addMesh(group, new THREE.OctahedronGeometry(0.7, 0), color, [0, 1.2, 0], [1, 1.65, 1]);
      addMesh(group, new THREE.CylinderGeometry(0.08, 0.08, 1.6, 7), 0x665c50, [0, 0.8, 0], [1, 1, 1]);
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
    addMesh(npc, new THREE.TorusGeometry(0.1, 0.012, 6, 14, Math.PI), 0x6f423f, [0, 3.36, 0.32], [1, 0.55, 1], [0, 0, Math.PI]);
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
    this.opponents.children.forEach((opponent, index) => {
      opponent.position.y = Math.sin(elapsed * 2.2 + index) * 0.12;
    });
    let nearest = null;
    let nearestDistance = Infinity;
    this.interactionPoints.forEach((point, index) => {
      point.marker.rotation.z += delta * 0.65;
      point.marker.position.y = 1.7 + Math.sin(elapsed * 2.5 + index) * 0.12;
      point.beacon.scale.setScalar(1 + Math.sin(elapsed * 2.2 + index) * 0.08);
      point.group.position.y = terrainHeight(point.group.position.x, point.group.position.z);
      const distance = point.group.position.distanceTo(this.player.position);
      if (distance < 7.5 && distance < nearestDistance) {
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
