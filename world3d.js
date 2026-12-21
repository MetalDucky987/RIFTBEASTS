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
    this.touchKeys = new Set();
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
    this.renderer.domElement.className = "world-canvas";
    this.renderer.domElement.setAttribute("aria-label", "RIFTBEASTS 3D world");
    host.append(this.renderer.domElement);

    this.scene.fog = new THREE.Fog(SKY_COLORS.intro, 28, 95);
    this.scene.add(new THREE.HemisphereLight(0xd9f4ff, 0x17213a, 2.2));
    this.sun = new THREE.DirectionalLight(0xfff1d5, 3.2);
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
    this.groundMaterial = material(GROUND_COLORS.intro, 0.95);
    this.ground = new THREE.Mesh(new THREE.CircleGeometry(125, 96), this.groundMaterial);
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.world.add(this.ground);

    const pathMaterial = material(0x756d68, 1);
    this.path = new THREE.Mesh(new THREE.PlaneGeometry(8, 235), pathMaterial);
    this.path.rotation.x = -Math.PI / 2;
    this.path.position.y = 0.015;
    this.path.position.z = -3;
    this.path.receiveShadow = true;
    this.world.add(this.path);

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
    const regions = [
      [[-72, -72], 0x315c42], [[0, -92], 0x527e91], [[72, -72], 0x74423b], [[92, 0], 0x5a3c39],
      [[72, 72], 0x73919a], [[0, 92], 0x687a42], [[-72, 72], 0x394f79], [[-92, 0], 0x3b315d],
    ];
    regions.forEach(([[x, z], color], regionIndex) => {
      const region = new THREE.Mesh(
        new THREE.CircleGeometry(30, 48),
        material(color, 1),
      );
      region.rotation.x = -Math.PI / 2;
      region.position.set(x, 0.012 + regionIndex * 0.0001, z);
      region.receiveShadow = true;
      this.decor.add(region);
      for (let pathIndex = 0; pathIndex < 3; pathIndex += 1) {
        const angle = pathIndex * Math.PI * 2 / 3 - Math.PI / 2;
        const path = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 34), material(0x766e63, 1));
        path.rotation.x = -Math.PI / 2;
        path.rotation.z = -angle;
        path.position.set(x + Math.cos(angle) * 8.5, 0.025, z + Math.sin(angle) * 8.5);
        this.decor.add(path);
      }
    });
    for (let index = 0; index < 74; index += 1) {
      const side = index % 2 === 0 ? -1 : 1;
      const x = side * (8 + random() * 105);
      const z = -110 + random() * 220;
      const scale = 0.7 + random() * 1.3;
      const tree = new THREE.Group();
      addMesh(tree, new THREE.CylinderGeometry(0.22, 0.38, 2.3, 7), 0x604536, [0, 1.15, 0], [scale, scale, scale]);
      addMesh(tree, new THREE.ConeGeometry(1.55, 3.8, 8), 0x245b4d, [0, 3.15, 0], [scale, scale, scale]);
      addMesh(tree, new THREE.ConeGeometry(1.25, 3.1, 8), 0x39705a, [0, 4.1, 0], [scale, scale, scale]);
      tree.position.set(x, 0, z);
      tree.rotation.y = random() * Math.PI * 2;
      this.decor.add(tree);
    }

    for (let index = 0; index < 48; index += 1) {
      const crystal = addMesh(
        this.decor,
        new THREE.OctahedronGeometry(0.35 + random() * 0.65, 0),
        index % 2 ? 0xb99cff : 0x70d9ff,
        [(random() - 0.5) * 220, 0.6, (random() - 0.5) * 220],
        [1, 1.8, 1],
        [0, random() * Math.PI, 0],
      );
      crystal.material.emissive = new THREE.Color(index % 2 ? 0x5a3d8c : 0x245b70);
      crystal.material.emissiveIntensity = 0.65;
    }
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
    };

    const legs = new THREE.Group();
    legs.name = "legs";
    const leftLeg = addMesh(legs, new THREE.CapsuleGeometry(0.22, 1.1, 4, 8), 0x262d42, [-0.32, 0.95, 0], [1, 1, 1]);
    const rightLeg = addMesh(legs, new THREE.CapsuleGeometry(0.22, 1.1, 4, 8), 0x262d42, [0.32, 0.95, 0], [1, 1, 1]);
    leftLeg.name = "left-leg";
    rightLeg.name = "right-leg";
    player.add(legs);

    addMesh(player, new THREE.CapsuleGeometry(0.62, 1.25, 5, 10), outfit, [0, 2.05, 0], [1, 1, 0.8]).material = this.playerMaterials.outfit;
    addMesh(player, new THREE.SphereGeometry(0.56, 20, 16), skin, [0, 3.55, 0], [1, 1.02, 0.96]).material = this.playerMaterials.skin;
    addMesh(player, new THREE.CapsuleGeometry(0.16, 1.0, 4, 8), outfit, [-0.77, 2.06, 0], [1, 1, 1], [0, 0, -0.12]).material = this.playerMaterials.outfit;
    addMesh(player, new THREE.CapsuleGeometry(0.16, 1.0, 4, 8), outfit, [0.77, 2.06, 0], [1, 1, 1], [0, 0, 0.12]).material = this.playerMaterials.outfit;
    this.hairGroup = new THREE.Group();
    player.add(this.hairGroup);
    this.buildHair();

    addMesh(player, new THREE.SphereGeometry(0.055, 10, 8), 0x151827, [-0.19, 3.62, 0.48], [1, 1, 0.5]);
    addMesh(player, new THREE.SphereGeometry(0.055, 10, 8), 0x151827, [0.19, 3.62, 0.48], [1, 1, 0.5]);
    addMesh(player, new THREE.TorusGeometry(0.16, 0.025, 6, 12, Math.PI), 0x6f423f, [0, 3.4, 0.5], [1, 0.6, 1], [0, 0, Math.PI]);
    player.scale.setScalar(0.9);
    return player;
  }

  buildHair() {
    this.hairGroup.clear();
    const style = this.avatar.hairStyle;
    if (style === "Long") {
      addMesh(this.hairGroup, new THREE.SphereGeometry(0.58, 18, 14), this.avatar.hair, [0, 3.73, -0.15], [1.08, 1.1, 1.08]).material = this.playerMaterials.hair;
      addMesh(this.hairGroup, new THREE.CapsuleGeometry(0.48, 1.05, 5, 10), this.avatar.hair, [0, 3.15, -0.42], [1, 1, 0.55]).material = this.playerMaterials.hair;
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
      addMesh(this.hairGroup, new THREE.SphereGeometry(0.57, 18, 12), this.avatar.hair, [0, 3.77, -0.1], [1.02, 0.76, 1.02]).material = this.playerMaterials.hair;
      addMesh(this.hairGroup, new THREE.SphereGeometry(0.32, 14, 10), this.avatar.hair, [0, 4.2, -0.08], [1, 1, 1]).material = this.playerMaterials.hair;
    } else {
      addMesh(this.hairGroup, new THREE.SphereGeometry(0.57, 18, 12), this.avatar.hair, [0, 3.78, -0.1], [1.03, 0.72, 1.02]).material = this.playerMaterials.hair;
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
      this.touchKeys.clear();
    });
    this.renderer.domElement.addEventListener("pointerdown", (event) => {
      this.pointer = { x: event.clientX, id: event.pointerId };
      this.renderer.domElement.setPointerCapture(event.pointerId);
    });
    this.renderer.domElement.addEventListener("pointermove", (event) => {
      if (!this.pointer || event.pointerId !== this.pointer.id) return;
      this.cameraYaw -= (event.clientX - this.pointer.x) * 0.008;
      this.pointer.x = event.clientX;
    });
    this.renderer.domElement.addEventListener("pointerup", () => {
      this.pointer = null;
    });
    document.querySelectorAll("[data-move]").forEach((button) => {
      const key = button.dataset.move;
      const start = (event) => {
        event.preventDefault();
        this.touchKeys.add(key);
      };
      const stop = (event) => {
        event.preventDefault();
        this.touchKeys.delete(key);
      };
      button.addEventListener("pointerdown", start);
      button.addEventListener("pointerup", stop);
      button.addEventListener("pointercancel", stop);
      button.addEventListener("pointerleave", stop);
    });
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
    const ground = GROUND_COLORS[type] || GROUND_COLORS.mode;
    this.scene.background = new THREE.Color(sky);
    this.scene.fog.color.setHex(sky);
    this.groundMaterial.color.setHex(ground);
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
      addMesh(group, new THREE.CapsuleGeometry(0.42, 1.1, 5, 10), 0x59617b, [0, 1.1, 0], [1, 1, 0.72]);
      addMesh(group, new THREE.SphereGeometry(0.38, 14, 10), 0xc99470, [0, 2.05, 0], [1, 1, 1]);
      addMesh(group, new THREE.ConeGeometry(0.42, 0.28, 12), color, [0, 2.44, 0], [1, 1, 1]);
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

  clearInteractions() {
    this.interactionPoints.forEach((point) => this.world.remove(point.group));
    this.interactionPoints = [];
    this.activeInteraction = null;
    this.mapEnabled = false;
    this.host.dispatchEvent(new CustomEvent("mapchange", { detail: { enabled: false } }));
  }

  teleport(position) {
    this.player.position.set(...position);
    this.companion.position.set(position[0] + 2.2, position[1], position[2] + 1.2);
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

    const companionTarget = this.player.position.clone().add(new THREE.Vector3(2.2, 0, 1.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.player.rotation.y));
    this.companion.position.lerp(companionTarget, Math.min(1, delta * 3.5));
    this.companion.rotation.y = this.player.rotation.y;
  }

  isDown(...keys) {
    return keys.some((key) => this.keys.has(key) || this.touchKeys.has(key));
  }

  updateCamera(delta) {
    const distance = this.currentType === "battle" ? 18 : 14;
    const target = this.player.position.clone();
    target.y = 2.25;
    const desired = target.clone().add(new THREE.Vector3(
      -Math.sin(this.cameraYaw) * distance,
      this.currentType === "battle" ? 9 : 8,
      -Math.cos(this.cameraYaw) * distance,
    ));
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
    this.companion.position.y = Math.sin(elapsed * 3) * 0.08;
    this.opponents.children.forEach((opponent, index) => {
      opponent.position.y = Math.sin(elapsed * 2.2 + index) * 0.12;
    });
    let nearest = null;
    let nearestDistance = Infinity;
    this.interactionPoints.forEach((point, index) => {
      point.marker.rotation.z += delta * 0.65;
      point.marker.position.y = 1.7 + Math.sin(elapsed * 2.5 + index) * 0.12;
      point.beacon.scale.setScalar(1 + Math.sin(elapsed * 2.2 + index) * 0.08);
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
