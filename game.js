"use strict";

import { RiftWorld } from "./world3d.js";

const screen = document.querySelector("#screen");
const worldHost = document.querySelector("#world-3d");
const interactionPrompt = document.querySelector("#interaction-prompt");
const miniMap = document.querySelector("#mini-map");
const miniMapCanvas = document.querySelector("#mini-map-canvas");
const miniMapArea = document.querySelector("#mini-map-area");
const miniMapContext = miniMapCanvas.getContext("2d");
let riftWorld = null;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function showWorldHub() {
  setView(`
    <div class="world-hud">
      <div class="world-title">
        <p class="eyebrow">The Rift Kingdom</p>
        <h2>Explore and interact</h2>
        <p>Walk to a glowing landmark, then press <kbd>E</kbd>.</p>
      </div>
      <div class="world-objectives">
        <span>Champion Trial</span>
        <span>Free Roam</span>
        <span>Card Market</span>
        <span>Rift Tower</span>
      </div>
    </div>
  `);
  riftWorld.setScene("mode");
  riftWorld.teleport([0, 0, 8]);
  const hubPoints = [
    { key: "story", label: "Talk to the Rift Champion guide", kind: "trainer", color: 0x70d9ff, position: [-11, 0, -3] },
    { key: "free", label: "Explore the wild biomes", kind: "portal", color: 0x78dea4, position: [11, 0, -3] },
    { key: "cards", label: "Open the Rifter Card Market", kind: "cards", color: 0xffd66b, position: [-8, 0, 15] },
    { key: "tower", label: "Enter the Rift Tower", kind: "tower", color: 0xb99cff, position: [8, 0, 15] },
  ];
  riftWorld.setInteractionPoints(hubPoints, handleWorldInteraction);
  riftWorld.configureMinimap(hubPoints, 44);
  miniMapArea.textContent = "Rift Hub";
}

function handleWorldInteraction(point) {
  state.mode = point.key;
  if (point.key === "story") {
    prepareCreatedTeam();
    startBattle();
  } else if (point.key === "free") {
    prepareCreatedTeam();
    showFreeRoam();
  } else if (point.key === "cards") {
    showCardOpener();
  } else if (point.key === "tower") {
    prepareCreatedTeam();
    state.towerFloor = 1;
    startTowerBattle();
  }
}

const elementIcons = {
  Earth: "◆",
  Shadow: "◐",
  Fire: "♨",
  Ice: "❉",
  Nature: "♧",
  Storm: "ϟ",
  Cosmic: "✦",
  Dragon: "♞",
};

const starters = [
  { name: "Pebble Pup", element: "Earth", health: 100 },
  { name: "Nocturne Bat", element: "Shadow", health: 100 },
  { name: "Cinder Fox", element: "Fire", health: 100 },
  { name: "Frost Sprite", element: "Ice", health: 100 },
];

const campaign = [
  {
    name: "Rook Stonevale",
    title: "Peakstone Trial",
    intro: "The mountain trail is my territory. Your rifters will need to prove their courage!",
    badge: "Peakstone Badge",
    enemies: [{ name: "Granite Tortoise", element: "Earth", health: 120 }],
  },
  {
    name: "Vesper Night",
    title: "Umbral Trial",
    intro: "Let the shadows introduce themselves. Can you see through the darkness?",
    badge: "Umbral Badge",
    enemies: [{ name: "Gloam Gecko", element: "Shadow", health: 125 }, { name: "Moonlit Moth", element: "Shadow", health: 125 }],
  },
  {
    name: "Blaze Emberfall",
    title: "Ember Trial",
    intro: "My team is all heat and heart. Ready to face the flames?",
    badge: "Ember Badge",
    enemies: [{ name: "Cinderling", element: "Fire", health: 135 }, { name: "Ashen Phoenix", element: "Fire", health: 145 }],
  },
  {
    name: "Cryonox Vale",
    title: "Frostfire Peak",
    intro: "I am the last trainer of the peak. My rifters command both frost and flame!",
    badge: "Frostfire Badge",
    enemies: [
      { name: "Glacial Hare", element: "Ice", health: 160 },
      { name: "Snowflare Fox", element: "Ice", health: 160 },
      { name: "Caldera Dragon", element: "Dragon", health: 190 },
    ],
  },
  {
    name: "Sylva Greenwatch",
    title: "Hidden Rift - Wildwood",
    intro: "The sunlit wilds answer every root I command.",
    badge: "Wildwood Badge",
    enemies: [{ name: "Verdant Stag", element: "Nature", health: 205 }, { name: "Worldroot Colossus", element: "Nature", health: 235 }],
  },
  {
    name: "Tempest Roe",
    title: "Hidden Rift - Stormfront",
    intro: "The clouds above the islands are mine to command.",
    badge: "Stormfront Badge",
    enemies: [{ name: "Stormray", element: "Storm", health: 220 }, { name: "Cataclysm Eagle", element: "Storm", health: 250 }],
  },
  {
    name: "Orion Void",
    title: "Hidden Rift - Celestial",
    intro: "Cross the final rift and face the cosmos.",
    badge: "Celestial Badge",
    enemies: [{ name: "Orbitwing", element: "Cosmic", health: 240 }, { name: "Darkstar Sovereign", element: "Cosmic", health: 280 }],
  },
];

const state = {
  playerName: "Hero",
  mode: "story",
  heroHealth: 100,
  heroMaxHealth: 100,
  heroAttack: 18,
  potions: 3,
  riftOrbs: 10,
  team: [],
  activeIndex: 0,
  badges: [],
  campaignIndex: 0,
  enemyIndex: 0,
  enemies: [],
  battleLog: "",
  reduction: 0,
  trainerName: "Trainer",
  trainerTitle: "Battle",
  enemyDamageBonus: 0,
  towerFloor: 1,
  cardBinder: {},
  capturedInBattle: null,
  replay: false,
  defeatedVillains: [],
  freeBiomeName: null,
  badgeAttackElements: [],
  heroDefence: 4,
  armor: 0,
  introTimer: null,
  attackFx: null,
  switchFx: null,
  playerMoveReduction: 0,
  avatar: {
    name: "Hero",
    skin: "#c78f66",
    hairStyle: "Short",
    hair: "#38271f",
    outfit: "#5d74d8",
    starter: "Earth",
  },
};

function clonePet(pet) {
  return { ...pet, maxHealth: pet.health, attackUsed: false };
}

function renderRifterPortrait(petName, element, className = "") {
  const name = String(petName || "Mystic Rifter").toLowerCase();
  const seed = [...name].reduce((total, character) => total + character.charCodeAt(0), 0);
  const variant = seed % 4;
  const hornTilt = variant % 2 === 0 ? -1 : 1;
  const accent = ["#e6c06a", "#d9b8ff", "#81d9c2", "#f39a79"][variant];
  const mark = ["banded", "speckled", "striped", "crowned"][variant];
  let creature = "mystic rifter";
  let art = "";
  let base = "#7f75ad";

  if (name.includes("pup") || name.includes("hound") || name.includes("dog") || name.includes("phizzy")) {
    creature = name.includes("phizzy") ? "Hungarian Vizsla" : name.includes("hound") ? "rift hound" : "elemental pup";
    base = name.includes("phizzy") ? "#c78a4f" : element === "Ice" ? "#a9ced5" : element === "Fire" ? "#b85f45" : "#806a58";
    art = `
      <g class="portrait-breath">
        <path d="M34 60 18 25l39 22ZM126 60l16-35-39 22Z" fill="${base}" stroke="${accent}" stroke-width="3"/>
        <path d="M40 71q40-55 80 0-3 62-40 67-37-5-40-67Z" fill="${base}" stroke="${accent}" stroke-width="3"/>
        <ellipse cx="80" cy="103" rx="37" ry="31" fill="#ead4b2"/>
        <path d="M48 64q32-24 64 0M61 68q19-12 38 0" fill="none" stroke="#f4e7ca" stroke-width="3" opacity=".7"/>
        <ellipse cx="80" cy="119" rx="19" ry="15" fill="#3a2c28"/>
        <ellipse cx="80" cy="108" rx="8" ry="6" fill="#20171b"/>
        <circle cx="62" cy="79" r="5" fill="#171827"/><circle cx="98" cy="79" r="5" fill="#171827"/>
        <circle cx="62" cy="79" r="2" fill="${accent}"/><circle cx="98" cy="79" r="2" fill="${accent}"/>
        <path d="M72 119q8 8 16 0" fill="none" stroke="#e9bd91" stroke-width="3"/>
      </g>`;
  } else if (name.includes("bat")) {
    creature = "greater night bat";
    base = "#4f4568";
    art = `
      <g class="portrait-flap">
        <path d="M76 78Q42 16 7 49q18 25 45 28-35 13-31 54 32-15 54-41Z" fill="${base}" stroke="#b89ed3" stroke-width="3"/>
        <path d="M84 78q34-62 69-29-18 25-45 28 35 13 31 54-32-15-54-41Z" fill="${base}" stroke="#b89ed3" stroke-width="3"/>
        <path d="M40 81q18 9 27 24M120 81q-18 9-27 24" fill="none" stroke="#d7c7ef" stroke-width="2"/>
      </g>
      <path d="M58 53 45 20l26 24ZM102 53l13-33-26 24Z" fill="#715b85" stroke="#b89ed3" stroke-width="3"/>
      <ellipse cx="80" cy="82" rx="24" ry="40" fill="#625377"/>
      <path d="M57 82h46M80 43v78" stroke="#88729b" stroke-width="2" opacity=".7"/>
      <circle cx="70" cy="75" r="5" fill="#bdf8ff"/><circle cx="90" cy="75" r="5" fill="#bdf8ff"/>`;
  } else if (name.includes("fox") || name.includes("hare") || name.includes("lynx")) {
    creature = name.includes("fox") ? "alert fox" : name.includes("hare") ? "moon hare" : "tundra lynx";
    base = name.includes("hare") ? "#bde1e8" : name.includes("lynx") ? "#77859c" : "#c96c49";
    art = `
      <g class="portrait-breath">
        <path d="M43 64 27 18l43 34ZM117 64l16-46-43 34Z" fill="${base}" stroke="${accent}" stroke-width="3"/>
        <path d="M49 54 37 29l23 22ZM111 54l12-25-23 22Z" fill="#30283a" opacity=".75"/>
        <path d="M80 38q-49 10-48 58 2 35 48 43 46-8 48-43-1-48-48-58Z" fill="${base}" stroke="#f1d2b1" stroke-width="2"/>
        <path d="M80 78q-34 19-25 46 25 16 50 0 9-27-25-46Z" fill="#f1dfc8"/>
        <path d="M61 77q19-14 38 0M80 79v25" fill="none" stroke="#3b2b32" stroke-width="3"/>
        <ellipse cx="80" cy="116" rx="8" ry="6" fill="#241a20"/>
        <circle cx="62" cy="79" r="4" fill="#18192a"/><circle cx="98" cy="79" r="4" fill="#18192a"/>
        <path d="M45 131q35 16 70 0" fill="none" stroke="${accent}" stroke-width="5"/>
        <path d="M31 99q49 18 98 0" fill="none" stroke="${accent}" stroke-width="2" opacity=".65"/>
      </g>`;
  } else if (name.includes("dragon") || name.includes("wyrm") || name.includes("drake") || name.includes("serpent")) {
    creature = name.includes("serpent") ? "rift serpent" : "armored dragon";
    base = element === "Ice" ? "#72bdd2" : element === "Fire" ? "#bb4d3f" : element === "Dragon" ? "#8c4e67" : "#667b91";
    art = `
      <g class="portrait-flap">
        <path d="M58 76 8 42l25 62 44 5ZM102 76l50-34-25 62-44 5Z" fill="${base}" stroke="${accent}" stroke-width="4"/>
        <path d="M30 96 12 78l35 4ZM130 96l18-18-35 4Z" fill="${accent}" opacity=".8"/>
      </g>
      <g class="portrait-breath">
        <path d="M40 133q31-62 40-96 9 34 40 96Z" fill="${base}" stroke="${accent}" stroke-width="3"/>
        <path d="M80 37 80 18M80 18l-13 14M80 18l13 14" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round"/>
        <path d="M57 76 43 55l25 10ZM103 76l14-21-25 10Z" fill="${base}" stroke="${accent}" stroke-width="3"/>
        <circle cx="67" cy="81" r="5" fill="#fff1a8"/><circle cx="93" cy="81" r="5" fill="#fff1a8"/>
        <circle cx="67" cy="81" r="2" fill="#2b1d27"/><circle cx="93" cy="81" r="2" fill="#2b1d27"/>
        <path d="M63 105h34M68 119h24M60 91l40 0" fill="none" stroke="${accent}" stroke-width="2"/>
        <g fill="${accent}" opacity=".9">
          <path d="M80 55l-10 9 10 9 10-9Z"/><path d="M80 78l-12 10 12 10 12-10Z"/><path d="M80 103l-13 10 13 12 13-12Z"/>
        </g>
      </g>`;
  } else if (name.includes("tortoise") || name.includes("beetle") || name.includes("crawler") || name.includes("crab")) {
    creature = name.includes("beetle") ? "armored beetle" : name.includes("crab") ? "rift crab" : "earth tortoise";
    base = "#6e8064";
    art = `
      <g class="portrait-breath">
        <ellipse cx="80" cy="95" rx="61" ry="47" fill="${base}" stroke="${accent}" stroke-width="4"/>
        <ellipse cx="80" cy="95" rx="43" ry="33" fill="#8d9d73"/>
        <path d="M80 62v66M48 95h64M59 68l42 54M101 68 59 122" fill="none" stroke="#4f6147" stroke-width="4"/>
        <path d="M42 82q-24-13-30 12 16 15 35 10ZM118 82q24-13 30 12-16 15-35 10Z" fill="#75866a" stroke="${accent}" stroke-width="3"/>
        <ellipse cx="125" cy="96" rx="27" ry="21" fill="#7e926f" stroke="${accent}" stroke-width="3"/>
        <circle cx="136" cy="91" r="4" fill="#dffcff"/><circle cx="116" cy="91" r="4" fill="#dffcff"/>
        <path d="M30 122l-12 18M130 122l12 18" stroke="#4f6147" stroke-width="7" stroke-linecap="round"/>
      </g>`;
  } else if (name.includes("moth") || name.includes("butterfly") || name.includes("wing")) {
    creature = "luminous prism moth";
    base = "#8071a7";
    art = `
      <g class="portrait-flap">
        <path d="M76 83Q38 20 7 51q22 16 41 31-36 7-27 49 32-9 55-38Z" fill="${base}" stroke="${accent}" stroke-width="3"/>
        <path d="M84 83q38-63 69-32-22 16-41 31 36 7 27 49-32-9-55-38Z" fill="${base}" stroke="${accent}" stroke-width="3"/>
        <circle cx="38" cy="78" r="10" fill="#dffcff" opacity=".68"/><circle cx="122" cy="78" r="10" fill="#dffcff" opacity=".68"/>
      </g>
      <ellipse cx="80" cy="82" rx="20" ry="43" fill="#554c70"/>
      <path d="M63 49q17-36 34 0M58 46l-12-22M102 46l12-22" fill="none" stroke="${accent}" stroke-width="3"/>
      <circle cx="71" cy="72" r="4" fill="#dffcff"/><circle cx="89" cy="72" r="4" fill="#dffcff"/>`;
  } else if (name.includes("eagle") || name.includes("owl") || name.includes("hawk") || name.includes("bird") || name.includes("ray")) {
    creature = name.includes("owl") ? "storm owl" : name.includes("ray") ? "storm ray" : "crest eagle";
    base = "#7180a0";
    art = `
      <g class="portrait-flap">
        <path d="M72 76Q34 26 5 55l65 50ZM88 76q38-50 67-21l-65 50Z" fill="${base}" stroke="${accent}" stroke-width="3"/>
        <path d="M35 69l35 20M125 69l-35 20" stroke="#d7e5f3" stroke-width="3" opacity=".7"/>
      </g>
      <ellipse cx="80" cy="82" rx="38" ry="50" fill="${base}" stroke="${accent}" stroke-width="3"/>
      <path d="M62 96l18 29 18-29Z" fill="#e0b45c" stroke="#ffe69a" stroke-width="2"/>
      <circle cx="67" cy="69" r="5" fill="#dffcff"/><circle cx="93" cy="69" r="5" fill="#dffcff"/>`;
  } else if (name.includes("stag") || name.includes("deer") || name.includes("gazelle") || name.includes("lion")) {
    creature = name.includes("lion") ? "thornmane lion" : "wildwood stag";
    base = "#9a7652";
    art = `
      <g class="portrait-breath">
        <path d="M56 62q-33 17-28 65h104q5-48-28-65Z" fill="${base}" stroke="${accent}" stroke-width="3"/>
        <ellipse cx="80" cy="57" rx="32" ry="36" fill="#ad8a61"/>
        <path d="M57 38Q34 28 41 8M103 38q23-10 16-30M48 24q-24-8-18-24M112 24q24-8 18-24" fill="none" stroke="${accent}" stroke-width="7" stroke-linecap="round"/>
        <path d="M53 65q27-15 54 0M80 45v72" stroke="#d7bd8a" stroke-width="2" opacity=".65"/>
        <circle cx="67" cy="55" r="4" fill="#171827"/><circle cx="93" cy="55" r="4" fill="#171827"/>
      </g>`;
  } else if (name.includes("phoenix") || name.includes("solar") || name.includes("infernal")) {
    creature = "solar phoenix";
    base = "#d85d3d";
    art = `
      <g class="portrait-flap">
        <path d="M74 88Q38 72 10 24q28 8 43 39-5-41 27-58-5 55 0 83ZM86 88q36-16 64-64-28 8-43 39 5-41-27-58 5 55 0 83Z" fill="${base}" stroke="${accent}" stroke-width="3"/>
      </g>
      <path d="M80 27q29 37 13 72-6 19-13 37-7-18-13-37-16-35 13-72Z" fill="#ed8b4b" stroke="#ffd46c" stroke-width="3"/>
      <circle cx="80" cy="76" r="5" fill="#fff3a6"/>`;
  } else if (name.includes("colossus") || name.includes("titan") || name.includes("guardian") || name.includes("sovereign") || name.includes("emperor")) {
    creature = "ancient rift colossus";
    base = "#677487";
    art = `
      <g class="portrait-breath">
        <path d="M42 134 27 72l34-35h38l34 35-15 62Z" fill="${base}" stroke="${accent}" stroke-width="4"/>
        <path d="M58 64 80 23l22 41-22 21Z" fill="#8f9baa" stroke="${accent}" stroke-width="3"/>
        <path d="M43 92h74M51 112h58M80 65v69" stroke="#bac3c9" stroke-width="3" opacity=".55"/>
        <circle cx="68" cy="67" r="6" fill="${accent}"/><circle cx="92" cy="67" r="6" fill="${accent}"/>
        <path d="M48 134 23 116l-9 30 34 14ZM112 134l25-18 9 30-34 14Z" fill="#596678" stroke="${accent}" stroke-width="3"/>
      </g>`;
  } else if (name.includes("badger")) {
    creature = "stone badger";
    base = "#8a7a67";
    art = `
      <g class="portrait-breath">
        <ellipse cx="80" cy="91" rx="57" ry="42" fill="${base}" stroke="${accent}" stroke-width="4"/>
        <ellipse cx="80" cy="82" rx="43" ry="48" fill="#b1a58f"/>
        <path d="M39 70q41-28 82 0M52 49l28 24 28-24M47 78l33 12 33-12" fill="none" stroke="#363b43" stroke-width="9"/>
        <circle cx="63" cy="82" r="4" fill="#171827"/><circle cx="97" cy="82" r="4" fill="#171827"/>
        <ellipse cx="80" cy="103" rx="11" ry="8" fill="#2c2a30"/>
      </g>`;
  } else if (name.includes("fox") === false && name.includes("sprite")) {
    creature = "elemental sprite";
    base = "#8da9c4";
    art = `
      <g class="portrait-breath">
        <circle cx="80" cy="76" r="44" fill="${base}" stroke="${accent}" stroke-width="4"/>
        <path d="M80 20 96 52 128 68 96 84 80 132 64 84 32 68 64 52Z" fill="${base}" opacity=".78"/>
        <circle cx="67" cy="70" r="5" fill="#effcff"/><circle cx="93" cy="70" r="5" fill="#effcff"/>
      </g>`;
  }

  const palette = {
    Earth: ["#78a27d", "#b49a67", "#4d6646"], Shadow: ["#7565a0", "#3e365d", "#bba3dc"],
    Fire: ["#ff9868", "#8f3f43", "#fff0a1"], Ice: ["#9eddeb", "#5479a5", "#efffff"],
    Nature: ["#76b783", "#4f7057", "#b9e39a"], Storm: ["#78aee8", "#4d64a1", "#f5dd76"],
    Cosmic: ["#b38de0", "#5e51a1", "#8ff4ff"], Dragon: ["#d66c66", "#7e3f54", "#ffd08a"],
    Magic: ["#d59b55", "#f0e0bd", "#fff2a6"],
  };
  const colors = palette[element] || palette.Cosmic;
  const elementalEffect = element === "Ice"
    ? `<g class="element-effect ice-effect" fill="#dffcff"><path d="M24 52l7 12 12-4-7 12 8 10-13-2-7 11-1-13-13-4 12-6Z"/><path d="M136 116l5 9 9-3-5 9 6 8-10-2-5 8-1-10-10-3 9-5Z"/></g>`
    : element === "Fire"
      ? `<g class="element-effect fire-effect" fill="#ffb14d"><path d="M27 117q18-13 15-35 17 15 12 35-7 18-27 13ZM133 117q-18-13-15-35-17 15-12 35 7 18 27 13Z"/></g>`
      : element === "Nature"
        ? `<g class="element-effect" fill="#87d89a"><path d="M21 68q23-20 34 2-18 20-34-2ZM139 68q-23-20-34 2 18 20 34-2Z"/></g>`
        : element === "Storm"
          ? `<g class="element-effect" fill="#f5dd76"><path d="M24 88l19-24-8 20 15 3-25 30 7-25Z"/><path d="M136 88l-19-24 8 20-15 3 25 30-7-25Z"/></g>`
          : element === "Cosmic"
            ? `<g class="element-effect" fill="#bdf8ff"><circle cx="25" cy="70" r="3"/><circle cx="135" cy="70" r="3"/><circle cx="38" cy="128" r="2"/><circle cx="122" cy="128" r="2"/></g>`
            : element === "Shadow"
              ? `<g class="element-effect" fill="#c2a5ec" opacity=".7"><path d="M18 80q30-34 58-2-28 12-58 2ZM142 80q-30-34-58-2 28 12 58 2Z"/></g>`
              : `<g class="element-effect" fill="${accent}"><circle cx="24" cy="90" r="4"/><circle cx="136" cy="90" r="4"/></g>`;
  const markings = mark === "striped"
    ? `<path d="M44 68l72 24M47 91l66-24M45 114l70-24" stroke="${accent}" stroke-width="2" opacity=".48"/>`
    : mark === "banded"
      ? `<path d="M48 68q32 14 64 0M44 96q36 16 72 0M48 122q32 12 64 0" fill="none" stroke="${accent}" stroke-width="3" opacity=".5"/>`
      : mark === "speckled"
        ? `<g fill="${accent}" opacity=".7"><circle cx="54" cy="64" r="2"/><circle cx="106" cy="68" r="2"/><circle cx="59" cy="110" r="2"/><circle cx="101" cy="104" r="2"/><circle cx="80" cy="54" r="2"/></g>`
        : `<path d="M80 22l8 12-8 12-8-12Z" fill="${accent}" opacity=".82"/>`;
  const creatureId = `${creature.replace(/\s/g, "-")}-${seed}`;
  return `
    <svg class="rifter-portrait ${className}" viewBox="0 0 160 160" role="img" aria-label="${petName}, ${creature}">
      <defs>
        <radialGradient id="portraitGlow-${creatureId}"><stop stop-color="${colors[0]}" stop-opacity=".72"/><stop offset=".65" stop-color="${colors[1]}" stop-opacity=".28"/><stop offset="1" stop-color="${colors[2]}" stop-opacity=".06"/></radialGradient>
        <filter id="portraitGlowFilter-${creatureId}"><feGaussianBlur stdDeviation="2.2" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <circle cx="80" cy="80" r="72" fill="url(#portraitGlow-${creatureId})" stroke="${colors[0]}" stroke-width="2" stroke-opacity=".7" filter="url(#portraitGlowFilter-${creatureId})"/>
      ${art}
      ${markings}
      ${elementalEffect}
    </svg>`;
}

function getEmbeddedPortraitArt(pet) {
  const fullPortrait = renderRifterPortrait(pet.name, pet.element);
  return fullPortrait
    .replace(/^.*?<svg[^>]*>/, "")
    .replace(/<\/svg>$/, "");
}

function setView(html) {
  if (riftWorld) riftWorld.clearInteractions();
  interactionPrompt.hidden = true;
  const stageType = inferSceneType(html);
  const battleView = html.includes("battle-layout") || html.includes("pokemon-battle");
  screen.innerHTML = `
    <div class="view game-view ${stageType === "battle" ? "battle-mode-layout" : ""}">
      ${battleView ? "" : renderScene(stageType)}
      <div class="game-content">${html}</div>
    </div>
  `;
  screen.prepend(worldHost, interactionPrompt, miniMap);
  if (riftWorld) riftWorld.setScene(stageType);
}

function inferSceneType(html) {
  if (html.includes("battle-layout") || html.includes("pokemon-battle")) return "battle";
  if (html.includes("LOSS") || html.includes("loss-card")) return "loss";
  if (html.includes("CREDITS") || html.includes("credits-card")) return "credits";
  if (html.includes("RIFTER BINDER") || html.includes("CARD OPENER") || html.includes("pack opened")) return "cards";
  if (html.includes("battle-grid") || html.includes("BEGIN BATTLE") || html.includes("Tower Floor")) return "battle";
  if (html.includes("FREE ROAM") || html.includes("biome") || html.includes("Wilderness") || html.includes("FREE ROAM ENCOUNTER")) return "roam";
  if (html.includes("CHOOSE A GAME MODE")) return "starter";
  if (html.includes("CHOOSE YOUR STARTER RIFTER")) return "mode";
  if (html.includes("THE RIFT OPENS") || html.includes("RIFTBEASTS") || html.includes("BERTIE STUDIOS")) return "intro";
  return state.mode === "tower" ? "tower" : state.mode === "free" ? "roam" : state.mode === "cards" ? "cards" : "starter";
}

function renderScene(type) {
  const scenes = {
    intro: `
      <div class="scene-art scene-intro" role="img" aria-label="The RIFTBEASTS rift opening above the mountain kingdom">
        <svg viewBox="0 0 960 260" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="introSky" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#11183d"/><stop offset=".55" stop-color="#2d1d56"/><stop offset="1" stop-color="#090a18"/></linearGradient>
            <radialGradient id="introRift"><stop stop-color="#effcff"/><stop offset=".18" stop-color="#70d9ff"/><stop offset=".48" stop-color="#9d78ff"/><stop offset="1" stop-color="#9d78ff" stop-opacity="0"/></radialGradient>
          </defs>
          <rect width="960" height="260" fill="url(#introSky)"/>
          <circle cx="480" cy="112" r="92" fill="url(#introRift)" opacity=".78"/>
          <path d="M355 260 470 90 545 260Z" fill="#15162e"/>
          <path d="M0 260 180 132 300 260ZM710 260 820 148 960 260Z" fill="#10112a"/>
          <g fill="#e9f8ff" opacity=".8"><circle cx="118" cy="62" r="2"/><circle cx="250" cy="44" r="1.5"/><circle cx="702" cy="52" r="2"/><circle cx="852" cy="76" r="1.5"/></g>
        </svg>
      </div>`,
    mode: `
      <div class="scene-art scene-mode" role="img" aria-label="Animated battle between a highly detailed ice dragon and fire dragon">
        <svg viewBox="0 0 960 260" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="modeSky" x1="0" y1="0" x2="0" y2="1">
              <stop stop-color="#091b38"/><stop offset=".48" stop-color="#17152f"/><stop offset="1" stop-color="#090a18"/>
            </linearGradient>
            <linearGradient id="iceScale" x1="0" y1="0" x2="1" y2="1">
              <stop stop-color="#e9fdff"/><stop offset=".32" stop-color="#86d4ed"/><stop offset=".68" stop-color="#3f83b3"/><stop offset="1" stop-color="#173856"/>
            </linearGradient>
            <linearGradient id="fireScale" x1="0" y1="0" x2="1" y2="1">
              <stop stop-color="#fff0a1"/><stop offset=".28" stop-color="#ffb14d"/><stop offset=".68" stop-color="#d94d2d"/><stop offset="1" stop-color="#74202d"/>
            </linearGradient>
            <linearGradient id="iceWing" x1="0" y1="0" x2="1" y2="1">
              <stop stop-color="#dfffff" stop-opacity=".95"/><stop offset=".58" stop-color="#75b9d8" stop-opacity=".82"/><stop offset="1" stop-color="#315978" stop-opacity=".9"/>
            </linearGradient>
            <linearGradient id="fireWing" x1="0" y1="0" x2="1" y2="1">
              <stop stop-color="#ffef8a" stop-opacity=".95"/><stop offset=".58" stop-color="#ff7a42" stop-opacity=".86"/><stop offset="1" stop-color="#7e1f38" stop-opacity=".95"/>
            </linearGradient>
            <radialGradient id="frostAura"><stop stop-color="#dffcff"/><stop offset=".35" stop-color="#70d9ff" stop-opacity=".8"/><stop offset="1" stop-color="#70d9ff" stop-opacity="0"/></radialGradient>
            <radialGradient id="flameAura"><stop stop-color="#fff7a7"/><stop offset=".35" stop-color="#ff7a42" stop-opacity=".82"/><stop offset="1" stop-color="#ff4b2d" stop-opacity="0"/></radialGradient>
            <filter id="sceneGlow"><feGaussianBlur stdDeviation="5" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
          </defs>

          <rect width="960" height="260" fill="url(#modeSky)"/>
          <circle cx="480" cy="142" r="116" fill="#9f86ff" opacity=".08"/>
          <ellipse cx="480" cy="242" rx="438" ry="22" fill="#050713"/>

          <path d="M0 220 132 158l74 52 88-82 94 132H0Z" fill="#11172c"/>
          <path d="M960 220 832 158l-74 52-88-82-94 132h384Z" fill="#11172c"/>
          <path d="M0 238 145 176l90 49 98-42 82 77H0ZM960 238 815 176l-90 49-98-42-82 77h415Z" fill="#17172c"/>
          <g fill="#eefcff" opacity=".72">
            <circle cx="92" cy="48" r="1.8"/><circle cx="185" cy="72" r="1.2"/><circle cx="314" cy="36" r="1.7"/>
            <circle cx="674" cy="42" r="1.4"/><circle cx="801" cy="66" r="1.8"/><circle cx="894" cy="38" r="1.2"/>
          </g>

          <g class="ice-dragon">
            <circle cx="205" cy="132" r="110" fill="url(#frostAura)" opacity=".48"/>
            <g fill="#e8fbff" stroke="#a8dcf0" stroke-width="2" opacity=".9">
              <path d="M111 73 99 34l30 33ZM142 62l-3-38 27 43ZM174 53l7-42 16 46ZM205 53l23-35 2 47Z"/>
              <path d="M191 176l-18 48-21 12 12-50ZM220 171l-2 52-25 15 13-58ZM252 154l12 48 31 23-42-12Z"/>
            </g>
            <path d="M58 177q-42-72 12-118 38-31 89-4 37 20 29 58-5 29-54 42Z" fill="url(#iceWing)" stroke="#d7fbff" stroke-width="3"/>
            <path d="M87 166 30 100l83 35 38-80-20 92 73-25-85 62Z" fill="none" stroke="#aef1ff" stroke-width="2" opacity=".62"/>
            <path d="M173 188q-7-55 26-87 31-30 76-7 26 14 31 42l-23 37-68 15Z" fill="url(#iceScale)" stroke="#bfefff" stroke-width="3"/>
            <path d="M220 135q25-39 69-28 34 9 45 41-12 30-49 42-54 1-65-55Z" fill="#79b8d5" stroke="#d8fbff" stroke-width="3"/>
            <path d="M257 119 295 82l29 46-30 25Z" fill="#9bd4e8"/>
            <path d="M292 119q31-15 49 7-13 23-42 21Z" fill="#b9e7ef" stroke="#eaffff" stroke-width="2"/>
            <path d="M300 125q18 28 38 8-7 26-34 21Z" fill="#173856" stroke="#dffaff" stroke-width="2"/>
            <g fill="#efffff">
              <path d="M305 143l-7 12 14-8ZM315 145l-5 15 13-12ZM326 145l-3 15 12-14Z"/>
            </g>
            <path d="M328 128l21 7-18 7Z" fill="#dffaff"/>
            <circle cx="310" cy="122" r="5" fill="#efffff" filter="url(#sceneGlow)"/>
            <circle cx="312" cy="122" r="2" fill="#36d9ff"/>
            <path d="M264 101l-8-26 22 18ZM296 101l8-33 11 38ZM233 112l-20-24 30 16Z" fill="#c9f2ff" stroke="#eaffff" stroke-width="2"/>
            <path d="M259 102 239 70l20 3ZM292 92l15-43 3 46ZM233 112l-29-15 31-2Z" fill="#efffff" stroke="#91cfe2" stroke-width="2"/>
            <path d="M220 138q-37-24-61-5-18 14-14 38 21 25 50 5Z" fill="#699fb8"/>
            <path d="M199 159l-23 12 12-21M215 150l-31-4 25-13M232 146l-26-24 35 8" fill="#d7f8ff" stroke="#d7f8ff" stroke-width="2"/>
            <path d="M178 187l-32 28-44 7 49-28ZM222 194l-19 39-35 8 28-46ZM271 183l18 36 31 10-24-43Z" fill="#58a0bd" stroke="#aeeaff" stroke-width="2"/>
            <g fill="#d5f7ff">
              <path d="M176 180l-12-12 17 5ZM194 169l-15-13 20 5ZM239 126l-12-14 18 7ZM251 172l-12-16 18 8Z"/>
            </g>
            <g stroke="#dffaff" stroke-width="2" opacity=".8">
              <path d="M181 137q43 12 80 43"/><path d="M197 125q39 13 67 38"/><path d="M188 154q43 16 78 42"/>
            </g>
          </g>

          <g class="fire-dragon">
            <circle cx="745" cy="132" r="112" fill="url(#flameAura)" opacity=".5"/>
            <g fill="#ffb45c" stroke="#ff7a42" stroke-width="2" opacity=".95">
              <path d="M849 73l12-39-30 33ZM818 62l3-38-27 43ZM786 53l-7-42-16 46ZM755 53l-23-35-2 47Z"/>
              <path d="M769 176l18 48 21 12-12-50ZM740 171l2 52 25 15-13-58ZM708 154l-12 48-31 23 42-12Z"/>
            </g>
            <path d="M902 177q42-72-12-118-38-31-89-4-37 20-29 58 5 29 54 42Z" fill="url(#fireWing)" stroke="#ffc66b" stroke-width="3"/>
            <path d="M873 166 930 100l-83 35-38-80 20 92-73-25 85 62Z" fill="none" stroke="#ffb54e" stroke-width="2" opacity=".7"/>
            <path d="M787 188q7-55-26-87-31-30-76-7-26 14-31 42l23 37 68 15Z" fill="url(#fireScale)" stroke="#ffba65" stroke-width="3"/>
            <path d="M740 135q-25-39-69-28-34 9-45 41 12 30 49 42 54 1 65-55Z" fill="#c65b3e" stroke="#ffd06d" stroke-width="3"/>
            <path d="M703 119l-38-37-29 46 30 25Z" fill="#df7650"/>
            <path d="M668 119q-31-15-49 7 13 23 42 21Z" fill="#df8a57" stroke="#ffd87a" stroke-width="2"/>
            <path d="M660 125q-18 28-38 8 7 26 34 21Z" fill="#341321" stroke="#ffd87a" stroke-width="2"/>
            <g fill="#ffe7a3">
              <path d="M655 143l7 12-14-8ZM645 145l5 15-13-12ZM634 145l3 15-12-14Z"/>
            </g>
            <path d="M632 128l-21 7 18 7Z" fill="#ffb64d"/>
            <circle cx="650" cy="122" r="5" fill="#fff0a0" filter="url(#sceneGlow)"/>
            <circle cx="648" cy="122" r="2" fill="#ff3d20"/>
            <path d="M696 101l8-26-22 18ZM664 101l-8-33-11 38ZM727 112l20-24-30 16Z" fill="#e89555" stroke="#ffd172" stroke-width="2"/>
            <path d="M701 102l20-32-20 3ZM668 92l-15-43-3 46ZM727 112l29-15-31-2Z" fill="#ffb45c" stroke="#8f2f32" stroke-width="2"/>
            <path d="M740 138q37-24 61-5 18 14 14 38-21 25-50 5Z" fill="#a9443c"/>
            <path d="M761 159l23 12-12-21M745 150l31-4-25-13M728 146l26-24-35 8" fill="#ffb15b" stroke="#ffb15b" stroke-width="2"/>
            <path d="M782 187l32 28 44 7-49-28ZM738 194l19 39 35 8-28-46ZM689 183l-18 36-31 10 24-43Z" fill="#9f3b38" stroke="#ff9a4d" stroke-width="2"/>
            <g fill="#ffd06a">
              <path d="M784 180l12-12-17 5ZM766 169l15-13-20 5ZM721 126l12-14-18 7ZM709 172l12-16-18 8Z"/>
            </g>
            <g stroke="#ffb04f" stroke-width="2" opacity=".8">
              <path d="M779 137q-43 12-80 43"/><path d="M763 125q-39 13-67 38"/><path d="M772 154q-43 16-78 42"/>
            </g>
          </g>

          <g class="dragon-clash" filter="url(#sceneGlow)">
            <ellipse cx="480" cy="132" rx="52" ry="38" fill="#f7f8ff" opacity=".18"/>
            <path d="M480 82q-24 38-5 50-35 8-23 36 26-14 28-30 2 16 28 30 12-28-23-36 19-12-5-50Z" fill="#fff7c7"/>
            <path d="M480 92q-12 26-3 36-18 8-12 24 15-9 15-20 0 11 15 20 6-16-12-24 9-10-3-36Z" fill="#70d9ff"/>
          </g>

          <g class="ice-breath">
            <path d="M347 130q55-20 94 2" fill="none" stroke="#dffcff" stroke-width="7" stroke-linecap="round" opacity=".78"/>
            <path d="M362 148q55-18 82 2" fill="none" stroke="#70d9ff" stroke-width="3" stroke-linecap="round"/>
            <g fill="#dffcff"><circle cx="383" cy="125" r="3"/><circle cx="405" cy="137" r="2"/><circle cx="425" cy="129" r="3"/></g>
          </g>
          <g class="fire-breath">
            <path d="M613 130q-55-20-94 2" fill="none" stroke="#fff08a" stroke-width="7" stroke-linecap="round" opacity=".82"/>
            <path d="M598 148q-55-18-82 2" fill="none" stroke="#ff6b35" stroke-width="3" stroke-linecap="round"/>
            <g fill="#fff1a1"><circle cx="577" cy="125" r="3"/><circle cx="555" cy="137" r="2"/><circle cx="535" cy="129" r="3"/></g>
          </g>
        </svg>
      </div>`,
    starter: `
      <div class="scene-art scene-starter" role="img" aria-label="Four rifters waiting to be chosen">
        <svg viewBox="0 0 960 260" preserveAspectRatio="xMidYMid slice">
          <defs><linearGradient id="starterSky" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#1a3154"/><stop offset="1" stop-color="#191337"/></linearGradient></defs>
          <rect width="960" height="260" fill="url(#starterSky)"/>
          <ellipse cx="480" cy="228" rx="380" ry="32" fill="#080916" opacity=".75"/>
          ${starters.map((pet, index) => `
            <g transform="translate(${105 + index * 210} 50) scale(.92)">
              ${getEmbeddedPortraitArt(pet)}
            </g>
          `).join("")}
        </svg>
      </div>`,
    battle: `
      <div class="scene-art scene-battle" role="img" aria-label="Two rifters facing each other in an arena">
        <svg viewBox="0 0 960 260" preserveAspectRatio="xMidYMid slice">
          <defs><linearGradient id="battleSky" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#2a1d4e"/><stop offset=".55" stop-color="#172146"/><stop offset="1" stop-color="#090a18"/></linearGradient></defs>
          <rect width="960" height="260" fill="url(#battleSky)"/>
          <circle cx="480" cy="130" r="78" fill="#b99cff" opacity=".12"/>
          <ellipse cx="480" cy="228" rx="330" ry="26" fill="#080916"/>
          <g class="scene-rifter-left" transform="translate(180 54) scale(.92)">
            <circle cx="80" cy="80" r="70" fill="#70d9ff" opacity=".12"/>
            ${getEmbeddedPortraitArt(state.team[state.activeIndex] || { name: "Pebble Pup", element: "Earth" })}
          </g>
          <g class="scene-rifter-right" transform="translate(615 54) scale(.92)">
            <circle cx="80" cy="80" r="70" fill="#b99cff" opacity=".12"/>
            ${getEmbeddedPortraitArt(state.enemies[state.enemyIndex] || { name: "Wild Rifter", element: "Shadow" })}
          </g>
          <path class="battle-energy" d="M420 130h120" stroke="#70d9ff" stroke-width="3" opacity=".8"/>
          <circle class="battle-orb" cx="480" cy="130" r="7" fill="#effcff"/>
        </svg>
      </div>`,
    cards: `
      <div class="scene-art scene-cards" role="img" aria-label="A glowing rifter card pack">
        <svg viewBox="0 0 960 260" preserveAspectRatio="xMidYMid slice">
          <defs><linearGradient id="cardSky" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#24204d"/><stop offset="1" stop-color="#0b1028"/></linearGradient></defs>
          <rect width="960" height="260" fill="url(#cardSky)"/>
          <g transform="translate(360 28) rotate(-8 120 102)"><rect width="190" height="210" rx="18" fill="#1b1d43" stroke="#70d9ff" stroke-width="4"/><circle cx="95" cy="82" r="48" fill="#70d9ff" opacity=".2"/><path d="M95 30 130 82 95 134 60 82Z" fill="#b99cff"/></g>
          <g transform="translate(410 20) rotate(8 120 102)"><rect width="190" height="210" rx="18" fill="#29284f" stroke="#ffd66b" stroke-width="4"/><circle cx="95" cy="82" r="48" fill="#ffd66b" opacity=".16"/><path d="M95 28 132 82 95 136 58 82Z" fill="#70d9ff"/></g>
        </svg>
      </div>`,
    roam: `
      <div class="scene-art scene-roam" role="img" aria-label="A wild rifter in a mountain forest">
        <svg viewBox="0 0 960 260" preserveAspectRatio="xMidYMid slice">
          <defs><linearGradient id="roamSky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#1a3154"/><stop offset=".7" stop-color="#17213d"/><stop offset="1" stop-color="#0a0b1a"/></linearGradient></defs>
          <rect width="960" height="260" fill="url(#roamSky)"/>
          <path d="M0 260 180 108 300 260ZM660 260 790 92 960 260Z" fill="#10182e"/>
          <g fill="#183f38"><circle cx="95" cy="190" r="58"/><circle cx="155" cy="210" r="72"/><circle cx="805" cy="196" r="68"/><circle cx="890" cy="210" r="82"/></g>
          <g transform="translate(390 74)"><path d="M32 150 74 56 142 150Z" fill="#5f826e"/><circle cx="74" cy="52" r="38" fill="#91b99a"/><path d="M42 35 74 0 106 35Z" fill="#aee0b5"/></g>
        </svg>
      </div>`,
    tower: `
      <div class="scene-art scene-tower" role="img" aria-label="The rising Rifter tower">
        <svg viewBox="0 0 960 260" preserveAspectRatio="xMidYMid slice">
          <defs><linearGradient id="towerSky" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#16234a"/><stop offset="1" stop-color="#090a18"/></linearGradient></defs>
          <rect width="960" height="260" fill="url(#towerSky)"/>
          <path d="M390 260V84h180v176Z" fill="#25265a"/>
          <path d="M420 84V52h120v32ZM442 52V24h76v28Z" fill="#3a3677"/>
          <g fill="#70d9ff"><rect x="440" y="112" width="24" height="32"/><rect x="496" y="112" width="24" height="32"/><rect x="440" y="172" width="24" height="32"/><rect x="496" y="172" width="24" height="32"/></g>
          <circle cx="480" cy="48" r="10" fill="#ffd66b"/>
        </svg>
      </div>`,
    loss: `
      <div class="scene-art scene-loss" role="img" aria-label="The rift going dark after defeat">
        <svg viewBox="0 0 960 260" preserveAspectRatio="xMidYMid slice"><defs><radialGradient id="lossGlow"><stop stop-color="#ff6b78"/><stop offset=".45" stop-color="#6b2d55" stop-opacity=".5"/><stop offset="1" stop-color="#090a18"/></radialGradient></defs><rect width="960" height="260" fill="#090a18"/><circle cx="480" cy="130" r="120" fill="url(#lossGlow)"/><path d="M430 130 480 72 530 130 480 188Z" fill="none" stroke="#ff9aa4" stroke-width="5"/></svg>
      </div>`,
    credits: `
      <div class="scene-art scene-credits" role="img" aria-label="RIFTBEASTS logo over the stars">
        <svg viewBox="0 0 960 260" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="creditSky" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#11183d"/><stop offset=".5" stop-color="#28184a"/><stop offset="1" stop-color="#090a18"/></linearGradient></defs><rect width="960" height="260" fill="url(#creditSky)"/><g fill="#dffaff"><circle cx="120" cy="55" r="2"/><circle cx="230" cy="132" r="1.5"/><circle cx="330" cy="72" r="2"/><circle cx="650" cy="66" r="1.5"/><circle cx="820" cy="128" r="2"/><circle cx="870" cy="48" r="1.5"/></g><circle cx="480" cy="130" r="66" fill="none" stroke="#b99cff" stroke-width="3" opacity=".7"/></svg>
      </div>`,
  };
  return scenes[type] || scenes.mode;
}

function showIntro() {
  if (state.introTimer) clearTimeout(state.introTimer);

  setView(`
    <div class="center-view">
      <div class="intro-card intro-sequence">
        <div class="rift-sigil opening"></div>
        <p class="eyebrow">THE RIFT KINGDOM</p>
        <h2 class="opening-title">THE RIFT OPENS</h2>
        <button class="button skip-intro" id="skip-intro">SKIP INTRO</button>
      </div>
    </div>
  `);
  document.querySelector("#skip-intro").addEventListener("click", showIntroTitle);

  state.introTimer = setTimeout(showIntroStudio, 2200);
}

function showIntroStudio() {
  setView(`
    <div class="center-view">
      <div class="intro-card intro-sequence">
        <p class="eyebrow">A BERTIE STUDIOS ADVENTURE</p>
        <h2>RIFTBEASTS</h2>
        <div class="studio-credit">Created by<br><strong>Bertie Studios</strong></div>
        <p class="tagline">Wild Bonds // Rift Trials // Unbreakable Team</p>
        <button class="button skip-intro" id="skip-intro">SKIP INTRO</button>
      </div>
    </div>
  `);
  document.querySelector("#skip-intro").addEventListener("click", showIntroTitle);
  state.introTimer = setTimeout(showIntroTitle, 3000);
}

function showIntroTitle() {
  if (state.introTimer) clearTimeout(state.introTimer);
  setView(`
    <div class="center-view">
      <div class="intro-card intro-sequence">
        <div class="rift-sigil"></div>
        <p class="eyebrow">Wild bonds // Rift trials // Unbreakable team</p>
        <h2>RIFTBEASTS</h2>
        <p class="subtitle">Choose a hero, bond with a rifter, and climb toward the Frostfire Peak.</p>
        <div class="actions">
          <button class="button primary" id="start">DESIGN YOUR HERO</button>
        </div>
      </div>
    </div>
  `);
  document.querySelector("#start").addEventListener("click", showCharacterCreator);
}

function showCharacterCreator() {
  const skinColors = [
    ["#f0c7a2", "Light"],
    ["#d69b75", "Warm"],
    ["#aa6c49", "Tan"],
    ["#7a4934", "Deep"],
    ["#523126", "Rich"],
  ];
  const hairColors = [
    ["#211814", "Black"],
    ["#5b3827", "Brown"],
    ["#c08a45", "Blond"],
    ["#8a3f38", "Auburn"],
    ["#8d76c9", "Cosmic"],
  ];
  const outfitColors = [
    ["#5d74d8", "Rift blue"],
    ["#b95f56", "Ember red"],
    ["#4b8a72", "Wild green"],
    ["#8b5da5", "Shadow violet"],
    ["#c58a38", "Sun gold"],
  ];
  setView(`
    <div class="creator-layout">
      <div class="creator-panel">
        <p class="eyebrow">Rifter profile</p>
        <h2>CREATE YOUR HERO</h2>
        <p class="subtitle">This 3D hero will follow you through every mode and battle.</p>
        <div class="field compact-field">
          <label for="avatar-name">Hero name</label>
          <input id="avatar-name" maxlength="24" value="${escapeHtml(state.avatar.name)}" autocomplete="off" />
        </div>
        <div class="creator-row">
          <label for="hair-style">Hair style</label>
          <select id="hair-style">
            ${["Short", "Long", "Spiked", "Bun"].map((style) => `<option${state.avatar.hairStyle === style ? " selected" : ""}>${style}</option>`).join("")}
          </select>
        </div>
        <fieldset class="swatch-field">
          <legend>Skin tone</legend>
          <div class="swatches">
            ${skinColors.map(([color, label]) => `<button class="swatch skin-swatch" data-skin="${color}" aria-label="${label}" style="--swatch:${color}"${state.avatar.skin === color ? ' aria-pressed="true"' : ""}></button>`).join("")}
          </div>
        </fieldset>
        <fieldset class="swatch-field">
          <legend>Hair colour</legend>
          <div class="swatches">
            ${hairColors.map(([color, label]) => `<button class="swatch hair-swatch" data-hair="${color}" aria-label="${label}" style="--swatch:${color}"${state.avatar.hair === color ? ' aria-pressed="true"' : ""}></button>`).join("")}
          </div>
        </fieldset>
        <fieldset class="swatch-field">
          <legend>Outfit colour</legend>
          <div class="swatches">
            ${outfitColors.map(([color, label]) => `<button class="swatch outfit-swatch" data-outfit="${color}" aria-label="${label}" style="--swatch:${color}"${state.avatar.outfit === color ? ' aria-pressed="true"' : ""}></button>`).join("")}
          </div>
        </fieldset>
        <fieldset class="swatch-field">
          <legend>Starter rifter</legend>
          <div class="starter-picker">
            ${starters.map((pet) => `<button class="mini-starter" data-avatar-starter="${pet.element}"${state.avatar.starter === pet.element ? ' aria-pressed="true"' : ""}><strong>${pet.name}</strong><span>${pet.element}</span></button>`).join("")}
          </div>
        </fieldset>
        <div class="actions creator-actions">
          <button class="button primary" id="finish-creator">ENTER THE RIFT</button>
        </div>
      </div>
      <div class="creator-preview-card">
        <p class="eyebrow">3D preview</p>
        <h3 id="creator-preview-name">${escapeHtml(state.avatar.name)}</h3>
        <p>Move and drag to inspect your hero.</p>
      </div>
    </div>
  `);
  if (riftWorld) riftWorld.setScene("starter");

  const updateAvatar = () => {
    state.avatar.name = document.querySelector("#avatar-name").value.trim() || "Hero";
    state.avatar.hairStyle = document.querySelector("#hair-style").value;
    state.playerName = escapeHtml(state.avatar.name);
    document.querySelector("#creator-preview-name").textContent = state.avatar.name;
    if (riftWorld) riftWorld.updateAvatar(state.avatar);
  };
  document.querySelector("#avatar-name").addEventListener("input", updateAvatar);
  document.querySelector("#hair-style").addEventListener("change", updateAvatar);
  [
    ["skin-swatch", "skin"],
    ["hair-swatch", "hair"],
    ["outfit-swatch", "outfit"],
  ].forEach(([className, property]) => {
    document.querySelectorAll(`.${className}`).forEach((button) => {
      button.addEventListener("click", () => {
        state.avatar[property] = button.dataset[property];
        document.querySelectorAll(`.${className}`).forEach((candidate) => candidate.removeAttribute("aria-pressed"));
        button.setAttribute("aria-pressed", "true");
        updateAvatar();
      });
    });
  });
  document.querySelectorAll("[data-avatar-starter]").forEach((button) => {
    button.addEventListener("click", () => {
      state.avatar.starter = button.dataset.avatarStarter;
      document.querySelectorAll("[data-avatar-starter]").forEach((candidate) => candidate.removeAttribute("aria-pressed"));
      button.setAttribute("aria-pressed", "true");
      updateAvatar();
    });
  });
  document.querySelector("#finish-creator").addEventListener("click", () => {
    updateAvatar();
    showWorldHub();
  });
}

function showModeMenu() {
  setView(`
    <div class="choice-card">
      <h2>CHOOSE A GAME MODE</h2>
      <p class="subtitle">Select how you want to explore the Rift Kingdom.</p>
      <div class="starter-grid">
        <button class="starter-card" data-mode="story">
          <span class="element">Campaign</span>
          <h3>Three-Trial Champion</h3>
          <p class="subtitle">Defeat the trainers and become the champion.</p>
        </button>
        <button class="starter-card" data-mode="free">
          <span class="element">Exploration</span>
          <h3>Free Roam</h3>
          <p class="subtitle">Explore biomes and capture wild rifters.</p>
        </button>
        <button class="starter-card" data-mode="cards">
          <span class="element">Collection</span>
          <h3>Card Opener</h3>
          <p class="subtitle">Open elemental packs and fill your binder.</p>
        </button>
        <button class="starter-card" data-mode="tower">
          <span class="element">Endless</span>
          <h3>Tower Challenge</h3>
          <p class="subtitle">Climb floors as enemies become stronger.</p>
        </button>
      </div>
      <div class="actions">
        <button class="button" id="open-cheat-menu">CHEAT CODES</button>
      </div>
    </div>
  `);
  document.querySelector("#open-cheat-menu").addEventListener("click", showCheatMenu);
  document.querySelectorAll("[data-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      state.mode = button.dataset.mode;
      if (state.mode === "cards") {
        showCardOpener();
      } else if (state.mode === "story") {
        prepareCreatedTeam();
        startBattle();
      } else if (state.mode === "free") {
        prepareCreatedTeam();
        showFreeRoam();
      } else {
        prepareCreatedTeam();
        state.towerFloor = 1;
        startTowerBattle();
      }
    });
  });
}

function prepareCreatedTeam() {
  const starter = starters.find((pet) => pet.element === state.avatar.starter) || starters[0];
  state.team = [clonePet(starter)];
  state.activeIndex = 0;
  state.playerName = escapeHtml(state.avatar.name);
  state.team.forEach((pet) => {
    pet.attackUsed = false;
  });
  if (riftWorld) riftWorld.updateAvatar(state.avatar);
}

function showHeroName() {
  setView(`
    <div class="center-view">
      <div class="choice-card">
        <h2>NAME YOUR HERO</h2>
        <p class="subtitle">Every champion begins with a name.</p>
        <div class="field">
          <label for="hero-name">Hero name</label>
          <input id="hero-name" maxlength="24" value="Hero" autocomplete="off" />
        </div>
        <div class="actions">
          <button class="button primary" id="continue">CONTINUE</button>
        </div>
      </div>
    </div>
  `);
  const input = document.querySelector("#hero-name");
  input.focus();
  input.select();
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") document.querySelector("#continue").click();
  });
  document.querySelector("#continue").addEventListener("click", () => {
    state.playerName = escapeHtml(input.value.trim() || "Hero");
    showStarterChoice();
  });
}

function showCheatMenu() {
  setView(`
    <div class="choice-card">
      <h2>SECRET CHEAT CODES</h2>
      <p class="subtitle">Enter a terminal cheat code from the RIFTBEASTS game.</p>
      <div class="field">
        <label for="cheat-code">Cheat code</label>
        <input id="cheat-code" maxlength="24" autocomplete="off" />
      </div>
      <div class="actions">
        <button class="button primary" id="submit-cheat">ACTIVATE</button>
        <button class="button" id="cheat-back">BACK</button>
      </div>
    </div>
  `);
  const input = document.querySelector("#cheat-code");
  input.focus();
  document.querySelector("#submit-cheat").addEventListener("click", () => activateCheat(input.value));
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") activateCheat(input.value);
  });
  document.querySelector("#cheat-back").addEventListener("click", showModeMenu);
}

function activateCheat(code) {
  const normalized = code.trim().toUpperCase();
  if (normalized === "PHIZZY") {
    if (!state.team.some((pet) => pet.name === "Phizzy")) {
      state.team.push({
        name: "Phizzy",
        element: "Magic",
        health: 999,
        maxHealth: 999,
        armor: 0,
        attackUsed: false,
      });
    }
    setView(`
      <div class="center-view">
        <div class="choice-card">
          <h2>PHIZZY ACTIVATED</h2>
          <p class="subtitle">A Hungarian Vizsla named Phizzy joins your team permanently.</p>
          <div class="actions">
            <button class="button primary" id="cheat-confirm">CONTINUE</button>
          </div>
        </div>
      </div>
    `);
    document.querySelector("#cheat-confirm").addEventListener("click", showStarterChoice);
    return;
  }
  if (normalized === "WINTRAINER") {
    if (state.mode === "story" || state.mode === "free" || state.mode === "tower") {
      state.enemies.forEach((enemy) => {
        enemy.health = 0;
      });
      state.battleLog = "Cheat code accepted! Every remaining trainer rifter is defeated!";
      winBattle();
      return;
    }
  }
  if (normalized === "MYTHICAL") {
    openCardPack("Cosmic", true);
    return;
  }
  setView(`
    <div class="choice-card">
      <h2>UNKNOWN CHEAT CODE</h2>
      <p class="subtitle">No secret action matched that code.</p>
      <div class="actions">
        <button class="button primary" id="cheat-unknown-back">BACK</button>
      </div>
    </div>
  `);
  document.querySelector("#cheat-unknown-back").addEventListener("click", showCheatMenu);
}

function showStarterChoice() {
  setView(`
    <div class="choice-card">
      <h2>CHOOSE YOUR STARTER RIFTER</h2>
      <p class="subtitle">One companion will remain at your side for the trials ahead.</p>
      <div class="starter-grid">
        ${starters.map((pet, index) => `
          <button class="starter-card" data-starter="${index}">
            <div class="rifter-icon portrait-frame">${renderRifterPortrait(pet.name, pet.element)}</div>
            <span class="element">${pet.element} rifter</span>
            <h3>${pet.name}</h3>
            <p class="subtitle">Health 100 // Special elemental ability</p>
          </button>
        `).join("")}
      </div>
      <div class="actions">
        <button class="button" id="starter-cheat">ENTER A CHEAT CODE</button>
      </div>
    </div>
  `);
  document.querySelector("#starter-cheat").addEventListener("click", showCheatMenu);
  document.querySelectorAll("[data-starter]").forEach((button) => {
    button.addEventListener("click", () => {
      const starter = clonePet(starters[Number(button.dataset.starter)]);
      const phizzy = state.team.find((pet) => pet.name === "Phizzy");
      state.team = phizzy ? [starter, phizzy] : [starter];
      state.activeIndex = 0;
      state.team.forEach((pet) => {
        pet.attackUsed = false;
      });
      if (state.mode === "story") {
        startBattle();
      } else if (state.mode === "free") {
        showFreeRoam();
      } else if (state.mode === "tower") {
        state.towerFloor = 1;
        startTowerBattle();
      }
    });
  });
}

const cardElements = ["Earth", "Shadow", "Fire", "Ice", "Dragon", "Nature", "Storm", "Cosmic"];

function showCardOpener() {
  riftWorld.setScene("cards");
  riftWorld.teleport([0, 0, 9]);
  setView(`
    <div class="world-hud">
      <div class="world-title">
        <p class="eyebrow">Rifter Card Market</p>
        <h2>Choose a pack in the world</h2>
        <p>Walk to a display and press <kbd>E</kbd>.</p>
      </div>
    </div>
  `);
  riftWorld.setInteractionPoints([
    ...cardElements.map((element, index) => ({
      key: `pack:${element}`,
      label: `Open a ${element} Rifter Pack`,
      kind: "cards",
      color: Number.parseInt(elementHex(element).slice(1), 16),
      position: [-18 + (index % 4) * 12, 0, index < 4 ? -5 : 14],
    })),
    { key: "binder", label: "View your Rifter Binder", kind: "cards", color: 0xffd66b, position: [-10, 0, 3] },
    { key: "leave", label: "Return to the Rift Kingdom", kind: "portal", color: 0x78dea4, position: [10, 0, 3] },
  ], (point) => {
    if (point.key.startsWith("pack:")) openCardPack(point.key.split(":")[1]);
    else if (point.key === "binder") showBinder();
    else showWorldHub();
  });
  riftWorld.setScene("cards");
}

function showCardOpenerMenuLegacy() {
  setView(`
    <div class="choice-card">
      <h2>CARD OPENER</h2>
      <p class="subtitle">Choose an elemental pack to reveal a new rifter card.</p>
      <div class="starter-grid">
        ${cardElements.map((element) => `
          <button class="starter-card" data-card-element="${element}">
            <span class="element">${element}</span>
            <h3>${element} Rifter Pack</h3>
          </button>
        `).join("")}
      </div>
      <div class="actions">
        <button class="button" id="view-binder">VIEW BINDER</button>
        <button class="button" id="search-trader">SEARCH FOR A TRADER NPC</button>
        <button class="button" id="card-cheat">ENTER CHEAT CODE</button>
        <button class="button" id="card-leave">LEAVE</button>
      </div>
    </div>
  `);
  document.querySelectorAll("[data-card-element]").forEach((button) => {
    button.addEventListener("click", () => openCardPack(button.dataset.cardElement));
  });
  document.querySelector("#view-binder").addEventListener("click", showBinder);
  document.querySelector("#card-cheat").addEventListener("click", showCardCheat);
  document.querySelector("#search-trader").addEventListener("click", () => {
    const element = cardElements[randomInt(0, cardElements.length - 1)];
    openCardPack(element);
  });
  document.querySelector("#card-leave").addEventListener("click", showModeMenu);
}

function openCardPack(element, forceMythical = false) {
  const prefixes = {
    Earth: ["Pebble", "Stone", "Crystal"],
    Shadow: ["Gloam", "Night", "Void"],
    Fire: ["Cinder", "Ashen", "Solar"],
    Ice: ["Frost", "Glacial", "Aurora"],
    Dragon: ["Volcano", "Caldera", "Sky"],
    Nature: ["Verdant", "Wildroot", "Sunroot"],
    Storm: ["Storm", "Thunder", "Tempest"],
    Cosmic: ["Orbit", "Starfall", "Darkstar"],
  };
  const suffixes = ["Pup", "Stalker", "Wyrm", "Phoenix", "Guardian", "Colossus"];
  const prefix = prefixes[element][randomInt(0, prefixes[element].length - 1)];
  const suffix = suffixes[randomInt(0, suffixes.length - 1)];
  const name = forceMythical ? `Mythical ${prefix} ${suffix}` : `${prefix} ${suffix}`;
  state.cardBinder[name] = (state.cardBinder[name] || 0) + 1;

  setView(`
    <div class="center-view">
      <div class="choice-card">
        <p class="eyebrow">${element} pack opened</p>
        <div class="rifter-icon portrait-frame">${renderRifterPortrait(name, element)}</div>
        <h2>${name}</h2>
        <p class="subtitle">${element} Rifter // Binder count: ${state.cardBinder[name]}</p>
        <div class="actions">
          <button class="button primary" id="open-another">OPEN ANOTHER PACK</button>
          <button class="button" id="view-binder">VIEW BINDER</button>
        </div>
      </div>
    </div>
  `);
  document.querySelector("#open-another").addEventListener("click", showCardOpener);
  document.querySelector("#view-binder").addEventListener("click", showBinder);
}

function showCardCheat() {
  setView(`
    <div class="choice-card">
      <h2>ENTER CARD CHEAT CODE</h2>
      <div class="field">
        <label for="card-cheat-code">Cheat code</label>
        <input id="card-cheat-code" maxlength="24" autocomplete="off" />
      </div>
      <div class="actions">
        <button class="button primary" id="submit-card-cheat">ACTIVATE</button>
        <button class="button" id="card-cheat-back">BACK</button>
      </div>
    </div>
  `);
  const input = document.querySelector("#card-cheat-code");
  input.focus();
  document.querySelector("#submit-card-cheat").addEventListener("click", () => {
    if (input.value.trim().toUpperCase() === "MYTHICAL") {
      openCardPack(cardElements[randomInt(0, cardElements.length - 1)], true);
    } else {
      showCardCheat();
    }
  });
  document.querySelector("#card-cheat-back").addEventListener("click", showCardOpener);
}

function showBinder() {
  const cards = Object.entries(state.cardBinder);
  setView(`
    <div class="choice-card">
      <h2>RIFTER BINDER</h2>
      ${cards.length
        ? `<div class="team-grid">${cards.map(([name, count]) => `
            <article class="team-card">
              <h3>${name}</h3>
              <p class="subtitle">Copies: ${count}</p>
            </article>
          `).join("")}</div>`
        : '<p class="subtitle">Your binder is empty. Open a pack to begin your collection.</p>'}
      <div class="actions">
        <button class="button primary" id="binder-back">BACK TO CARD OPENER</button>
      </div>
    </div>
  `);
  document.querySelector("#binder-back").addEventListener("click", showCardOpener);
}

const freeBiomes = [
  {
    name: "Whispering Woods", element: "Nature", creature: "Bramble Badger",
    subBiomes: [
      ["Moonlit Clearing", "Fireflies drift over silver grass."],
      ["Ancient Hollow", "Roots twist around a deep, leafy hollow."],
      ["Mossy Waterfall", "A hidden pool ripples beneath the falls."],
    ],
  },
  {
    name: "Crystal Caverns", element: "Ice", creature: "Prismwing",
    subBiomes: [
      ["Prism Tunnel", "Light splits into rainbow beams in the crystals."],
      ["Echo Chamber", "Every footstep returns as a distant rumble."],
      ["Crystal Lake", "Still water reflects the cavern ceiling."],
    ],
  },
  {
    name: "Ember Peaks", element: "Fire", creature: "Cinderling",
    subBiomes: [
      ["Cinder Ridge", "Warm ash blows across the mountain ridge."],
      ["Phoenix Nest", "Scorched branches surround a towering nest."],
      ["Steam Gorge", "Steam rises from cracks between the rocks."],
    ],
  },
  {
    name: "Volcano Crater", element: "Dragon", creature: "Caldera Dragon",
    subBiomes: [
      ["Lava Shelf", "A narrow ledge overlooks glowing lava."],
      ["Obsidian Field", "Jagged dark rocks glitter in the heat."],
      ["Dragon Nest", "Immense claw marks scar the stone around the nest."],
    ],
  },
  {
    name: "Frostwild Tundra", element: "Ice", creature: "Glacial Hare",
    subBiomes: [
      ["Aurora Ridge", "Coloured lights dance above the frozen ridge."],
      ["Icebound Forest", "Hoarfrost covers the twisted trees."],
      ["Glacial Lake", "The ice groans quietly across the lake."],
    ],
  },
  {
    name: "Sunlit Savannah", element: "Nature", creature: "Verdant Stag",
    subBiomes: [
      ["Golden Grove", "Ancient branches shelter luminous flowers."],
      ["Baobab Plain", "Long shadows stretch across the grass."],
      ["Sunstone Spring", "Crystal-clear water glows beneath the trees."],
    ],
  },
  {
    name: "Tempest Archipelago", element: "Storm", creature: "Stormray",
    subBiomes: [
      ["Thunder Island", "Blue lightning arcs between palm trees."],
      ["Cloudbreaker Cove", "Storm waves crash against black stone."],
      ["Eye of the Tempest", "The storm's centre hangs perfectly still."],
    ],
  },
  {
    name: "Void Observatory", element: "Cosmic", creature: "Orbitwing",
    subBiomes: [
      ["Star Lens", "An enormous telescope points into the dark."],
      ["Orbit Garden", "Plants drift weightlessly around a shattered moon."],
      ["Eclipse Dome", "Constellations shine across the polished floor."],
    ],
  },
];

const biomeCenters = [
  [-72, -72], [0, -92], [72, -72], [92, 0],
  [72, 72], [0, 92], [-72, 72], [-92, 0],
];

function showFreeRoam() {
  riftWorld.setScene("roam");
  riftWorld.teleport([0, 0, 8]);
  setView(`
    <div class="world-hud">
      <div class="world-title">
        <p class="eyebrow">Free Roam</p>
        <h2>Choose a biome by exploring</h2>
        <p>Approach a portal and press <kbd>E</kbd>.</p>
      </div>
    </div>
  `);
  const mapPoints = [];
  freeBiomes.forEach((biome, biomeIndex) => {
    const [centerX, centerZ] = biomeCenters[biomeIndex];
    mapPoints.push({
      key: `biome:${biomeIndex}`,
      label: `Explore ${biome.name}`,
      mapLabel: biome.name,
      kind: "portal",
      color: Number.parseInt(elementHex(biome.element).slice(1), 16),
      position: [centerX, 0, centerZ],
    });
    biome.subBiomes.forEach(([name], subIndex) => {
      const angle = (subIndex * Math.PI * 2) / biome.subBiomes.length - Math.PI / 2;
      mapPoints.push({
        key: `sub:${biomeIndex}:${subIndex}`,
        label: `Explore ${name} — ${biome.name}`,
        mapLabel: name,
        kind: subIndex === 0 ? "creature" : subIndex === 1 ? "trainer" : "tower",
        color: Number.parseInt(elementHex(biome.element).slice(1), 16),
        position: [centerX + Math.cos(angle) * 17, 0, centerZ + Math.sin(angle) * 17],
      });
    });
  });
  riftWorld.setInteractionPoints(mapPoints, (point) => {
    const [scope, biomeIndexText, subIndexText] = point.key.split(":");
    const biome = freeBiomes[Number(biomeIndexText)];
    if (scope === "sub") {
      showSubBiome(biome, Number(subIndexText));
    } else {
      showFreeBiome(biome);
    }
  });
  riftWorld.configureMinimap(mapPoints, 125);
  miniMapArea.textContent = "Rift Kingdom";
  riftWorld.setScene("roam");
}

function showSubBiome(biome, subIndex) {
  const [name, description] = biome.subBiomes[subIndex];
  const [centerX, centerZ] = biomeCenters[freeBiomes.indexOf(biome)];
  const angle = (subIndex * Math.PI * 2) / biome.subBiomes.length - Math.PI / 2;
  state.freeBiomeName = biome.name;
  setView(`
    <div class="world-hud">
      <div class="world-title">
        <p class="eyebrow">${biome.name}</p>
        <h2>${name}</h2>
        <p>${description}</p>
      </div>
    </div>
  `);
  riftWorld.teleport([centerX + Math.cos(angle) * 17, 0, centerZ + Math.sin(angle) * 17]);
  const subCenterX = centerX + Math.cos(angle) * 38;
  const subCenterZ = centerZ + Math.sin(angle) * 38;
  const points = [
    ...Array.from({ length: 4 }, (_, index) => ({
      key: `sub-wild:${index}`,
      label: index === 0 ? `Approach ${biome.creature}` : `Approach a wild ${biome.element} rifter`,
      mapLabel: index === 0 ? biome.creature : `${biome.element} Rifter`,
      creatureName: index === 0 ? biome.creature : `${name} ${biome.element} Rifter`,
      kind: "creature",
      roaming: true,
      flying: biome.element === "Storm" || biome.element === "Cosmic" || index % 3 === 0,
      speed: 0.15 + index * 0.018,
      color: Number.parseInt(elementHex(biome.element).slice(1), 16),
      position: [
        subCenterX + Math.cos(index * Math.PI / 2) * 22,
        0,
        subCenterZ + Math.sin(index * Math.PI / 2) * 22,
      ],
    })),
    { key: "supply", label: `Inspect the ${name} supply cache`, kind: "cards", color: 0xffd66b, position: [subCenterX - 19, 0, subCenterZ + 14] },
    { key: "ruins", label: `Enter the ${name} landmark`, kind: "tower", color: 0x70d9ff, position: [subCenterX + 18, 0, subCenterZ - 12] },
    { key: "return-biome", label: `Return to ${biome.name}`, kind: "portal", color: 0xb99cff, position: [centerX, 0, centerZ] },
  ];
  riftWorld.setInteractionPoints(points, (point) => {
    if (point.key.startsWith("sub-wild:")) {
      startWildBattle(clonePet({
        name: point.creatureName,
        element: biome.element,
        health: randomInt(110, 165),
      }));
    }
    else if (point.key === "return-biome") showFreeBiome(biome);
    else if (point.key === "supply") showInventory();
    else state.battleLog = description;
  });
  riftWorld.configureMinimap(points.concat([{ key: "sub-current", label: name, position: [riftWorld.player.position.x, 0, riftWorld.player.position.z], color: 0xffffff }]), 125);
  miniMapArea.textContent = name;
}

function elementHex(element) {
  return {
    Earth: "#78dea4",
    Ice: "#70d9ff",
    Fire: "#ff876d",
    Dragon: "#ff6b78",
    Nature: "#78dea4",
    Storm: "#fff08a",
    Cosmic: "#b99cff",
  }[element] || "#70d9ff";
}

function showFreeRoamMenuLegacy() {
  setView(`
    <div class="choice-card">
      <h2>FREE ROAM</h2>
      <p class="subtitle">Choose a biome and search for wild rifters.</p>
      <div class="starter-grid">
        ${freeBiomes.map((biome, index) => `
          <button class="starter-card" data-biome="${index}">
            <span class="element">${biome.element}</span>
            <h3>${biome.name}</h3>
            <p class="subtitle">Wild trails include ${biome.creature}.</p>
          </button>
        `).join("")}
      </div>
      <div class="actions">
        <button class="button" id="view-team">VIEW YOUR RIFTERS</button>
        <button class="button" id="leave-roam">LEAVE FREE ROAM</button>
      </div>
    </div>
  `);
  document.querySelectorAll("[data-biome]").forEach((button) => {
    button.addEventListener("click", () => showFreeBiome(freeBiomes[Number(button.dataset.biome)]));
  });
  document.querySelector("#view-team").addEventListener("click", showTeam);
  document.querySelector("#leave-roam").addEventListener("click", showModeMenu);
}

function showFreeBiome(biome) {
  const [centerX, centerZ] = biomeCenters[freeBiomes.indexOf(biome)];
  state.freeBiomeName = biome.name;
  setView(`
    <div class="world-hud">
      <div class="world-title">
        <p class="eyebrow">${biome.element} biome</p>
        <h2>${biome.name}</h2>
        <p>Follow roaming rifters, explore the structures, and weaken one in battle before using a Rift Orb.</p>
      </div>
    </div>
  `);
  riftWorld.teleport([centerX, 0, centerZ + 18]);
  const roamingCreatures = [
    [biome.creature, 0],
    [`${biome.element} Prowler`, 1],
    [`${biome.name.split(" ")[0]} Rifter`, 2],
    [`Wild ${biome.creature}`, 3],
    [`Young ${biome.element} Rifter`, 4],
  ].map(([name, index]) => {
    const angle = (index / 5) * Math.PI * 2;
    return {
      key: `wild:${index}`,
      label: `Approach ${name}`,
      mapLabel: name,
      kind: "creature",
      creatureName: name,
      roaming: true,
      flying: biome.element === "Storm" || biome.element === "Cosmic" || (biome.element === "Dragon" && index % 2 === 0),
      speed: 0.13 + index * 0.015,
      color: Number.parseInt(elementHex(biome.element).slice(1), 16),
      position: index === 0
        ? [centerX, 0, centerZ + 8]
        : [centerX + Math.cos(angle) * 33, 0, centerZ + Math.sin(angle) * 33],
    };
  });
  const structurePoints = [
    { key: "camp", label: "Check your rifter team at camp", mapLabel: "Rifter Camp", kind: "trainer", color: 0xb99cff, position: [centerX - 28, 0, centerZ + 20] },
    { key: "inventory", label: "Open the supply station", mapLabel: "Supply Station", kind: "cards", color: 0xffd66b, position: [centerX + 28, 0, centerZ + 20] },
    { key: "ruins", label: "Explore the ancient ruins", mapLabel: "Ancient Ruins", kind: "tower", color: 0x70d9ff, position: [centerX, 0, centerZ - 34] },
    { key: "return", label: "Leave through the Rift Gate", mapLabel: "Rift Gate", kind: "portal", color: 0x70d9ff, position: [centerX, 0, centerZ + 39] },
  ];
  if (!state.defeatedVillains.includes(biome.name)) {
    structurePoints.push({ key: "villain", label: "Challenge the biome guardian", mapLabel: "Guardian Hall", kind: "trainer", color: 0xff6b78, position: [centerX, 0, centerZ - 8] });
  }
  const points = [...roamingCreatures, ...structurePoints];
  riftWorld.setInteractionPoints(points, (point) => {
    if (point.key.startsWith("wild:")) {
      startWildBattle(clonePet({
        name: point.creatureName,
        element: biome.element,
        health: randomInt(95, 145),
      }));
    }
    else if (point.key === "villain") startBiomeVillain(biome);
    else if (point.key === "camp") showTeam();
    else if (point.key === "inventory") showInventory();
    else if (point.key === "return") showFreeRoam();
    else state.battleLog = `You explore the old structure and discover fresh rifter tracks.`;
  });
  riftWorld.configureMinimap(points, 125);
  miniMapArea.textContent = biome.name;
}

function startWildSearch(biome, tracked = false) {
  const wild = clonePet({
    name: tracked ? biome.creature : `${biome.element} Wild Rifter`,
    element: biome.element,
    health: tracked ? randomInt(110, 150) : randomInt(95, 125),
  });
  startWildBattle(wild);
}

function startBiomeVillain(biome) {
  state.freeBiomeName = biome.name;
  state.capturedInBattle = null;
  state.trainerName = `${biome.name} Guardian`;
  state.trainerTitle = "Free Roam Villain";
  state.enemyDamageBonus = 8;
  state.enemyIndex = 0;
  state.enemies = [
    clonePet({ name: `${biome.element} Minion`, element: biome.element, health: 180 }),
    clonePet({ name: `${biome.name} Sovereign`, element: biome.element, health: 220 }),
  ];
  state.reduction = 0;
  state.battleLog = `The guardian blocks the deepest path through ${biome.name}!`;
  showBattleIntro({
    name: state.trainerName,
    title: state.trainerTitle,
    intro: `A powerful guardian has claimed ${biome.name}. Stand your ground!`,
  });
}

function showTeam() {
  setView(`
    <div class="choice-card">
      <h2>YOUR RIFTERS</h2>
      <div class="team-grid">
        ${state.team.map((pet, index) => `
          <button class="team-card ${index === state.activeIndex ? "active" : ""}" data-team-index="${index}">
            <span class="element">${pet.element}</span>
            <h3>${pet.name}</h3>
            ${healthBar(pet.health, pet.maxHealth)}
          </button>
        `).join("")}
      </div>
      <div class="actions">
        <button class="button primary" id="team-back">BACK</button>
      </div>
    </div>
  `);
  document.querySelectorAll("[data-team-index]").forEach((button) => {
    button.addEventListener("click", () => {
      const index = Number(button.dataset.teamIndex);
      if (state.team[index].health > 0) {
        state.activeIndex = index;
        showTeam();
      }
    });
  });
  document.querySelector("#team-back").addEventListener("click", showFreeRoam);
}

function showInventory() {
  setView(`
    <div class="choice-card">
      <h2>INVENTORY</h2>
      <div class="team-grid">
        <article class="team-card">
          <span class="element">Supplies</span>
          <h3>Potions: ${state.potions}</h3>
          <p class="subtitle">Rift Orbs: ${state.riftOrbs}</p>
          <p class="subtitle">Hero attack: ${state.heroAttack}</p>
        </article>
        <article class="team-card">
          <span class="element">Badges</span>
          <h3>${state.badges.length ? state.badges.join(", ") : "None"}</h3>
        </article>
      </div>
      <div class="actions">
        <button class="button primary" id="inventory-back">BACK</button>
      </div>
    </div>
  `);
  document.querySelector("#inventory-back").addEventListener("click", showFreeRoam);
}

function startWildBattle(wild) {
  state.capturedInBattle = { ...wild, health: wild.maxHealth };
  state.currentBiome = state.currentBiome || "Rift Kingdom";
  state.trainerName = "Wild Rifter";
  state.trainerTitle = "Free Roam Encounter";
  state.enemyDamageBonus = 0;
  state.enemyIndex = 0;
  state.enemies = [clonePet(wild)];
  state.reduction = 0;
  state.battleLog = `${wild.name} guards this part of the wilderness!`;
  showBattleIntro({
    name: "Wild Rifter",
    title: "Free Roam Encounter",
    intro: `${wild.name} appears. Defeat it to add it to your team.`,
  });
}

const towerNames = [
  ["Moss Sentinel", "Nature"],
  ["Ash Fang", "Fire"],
  ["Gloom Wisp", "Shadow"],
  ["Rime Hound", "Ice"],
  ["Volt Talon", "Storm"],
  ["Quake Beetle", "Earth"],
  ["Star Moth", "Cosmic"],
  ["Ember Drake", "Dragon"],
];

function startTowerBattle() {
  const floor = state.towerFloor;
  const opponentCount = floor <= 3 ? 1 : floor <= 8 ? 2 : 3;
  const opponentHealth = 95 + floor * 15;
  state.trainerName = `Tower Guardian ${floor}`;
  state.trainerTitle = `Tower Floor ${floor}`;
  state.enemyDamageBonus = Math.min(45, (floor - 1) * 3);
  state.enemyIndex = 0;
  state.enemies = [];
  for (let index = 0; index < opponentCount; index += 1) {
    const [name, element] = towerNames[(floor - 1 + index) % towerNames.length];
    state.enemies.push(clonePet({
      name: `${name} F${floor}`,
      element,
      health: opponentHealth + index * 8,
    }));
  }
  state.reduction = 0;
  state.battleLog = `Floor ${floor} begins. Defeat all ${opponentCount} rifter${opponentCount === 1 ? "" : "s"}!`;
  showBattleIntro({
    name: `Tower Guardian ${floor}`,
    title: `Tower Floor ${floor}`,
    intro: `Floor ${floor} begins. Defeat all ${opponentCount} rifter${opponentCount === 1 ? "" : "s"}!`,
  });
}

function getAbilityEffect(abilityName) {
  const name = String(abilityName || "").toLowerCase();
  if (name.includes("guard") || name.includes("shell") || name.includes("shield") || name.includes("scales") || name.includes("aegis")) return "shield";
  if (name.includes("drain") || name.includes("siphon")) return "drain";
  if (name.includes("nova") || name.includes("freeze") || name.includes("frost") || name.includes("ice") || name.includes("lance")) return "freeze";
  if (name.includes("dragon") || name.includes("cataclysm") || name.includes("volcanic")) return "dragon";
  if (name.includes("fire") || name.includes("ember") || name.includes("cinder") || name.includes("inferno")) return "fire";
  if (name.includes("lightning") || name.includes("voltage") || name.includes("thunder") || name.includes("storm")) return "storm";
  if (name.includes("nightfall") || name.includes("umbral") || name.includes("shadow")) return "shadow";
  if (name.includes("gravity") || name.includes("star") || name.includes("cosmic")) return "cosmic";
  if (name.includes("root") || name.includes("verdant") || name.includes("wild")) return "nature";
  if (name.includes("smash") || name.includes("toss") || name.includes("boulder") || name.includes("quake")) return "earth";
  return "strike";
}

function getAbility(pet) {
  const profiles = {
    Earth: [
      { name: "Stone Guard", description: "Reduces the next hit you take by 12.", type: "guard", reduction: 12 },
      { name: "Boulder Toss", description: "Deals 26 damage, but may miss.", type: "attack", damage: 26, miss: 0.25 },
    ],
    Shadow: [
      { name: "Soul Siphon", description: "Deals damage and restores up to 12 HP.", type: "drain", damage: 24, heal: 12 },
      { name: "Nightfall", description: "Deals 30 damage, but may miss.", type: "attack", damage: 30, miss: 0.3 },
    ],
    Fire: [
      { name: "Dragonfire", description: "Deals 28 damage, but may miss.", type: "attack", damage: 28, miss: 0.25 },
      { name: "Ember Claw", description: "Deals a reliable 16 damage.", type: "attack", damage: 16, miss: 0 },
    ],
    Ice: [
      { name: "Frost Nova", description: "Deals damage and weakens the next hit.", type: "freeze", damage: 20, reduction: 10 },
      { name: "Ice Lance", description: "Deals 25 damage, but may miss.", type: "attack", damage: 25, miss: 0.2 },
    ],
    Nature: [
      { name: "Wildroot Guard", description: "Reduces the next hit you take by 18.", type: "guard", reduction: 18 },
      { name: "Verdant Rush", description: "Deals 34 damage, but may miss.", type: "attack", damage: 34, miss: 0.2 },
    ],
    Storm: [
      { name: "Voltage Arc", description: "Deals 36 damage, but may miss.", type: "attack", damage: 36, miss: 0.2 },
      { name: "Tempest Shell", description: "Reduces the next hit you take by 18.", type: "guard", reduction: 18 },
    ],
    Cosmic: [
      { name: "Gravity Well", description: "Deals 38 damage, but may miss.", type: "attack", damage: 38, miss: 0.25 },
      { name: "Starshield", description: "Reduces the next hit you take by 20.", type: "guard", reduction: 20 },
    ],
    Dragon: [
      { name: "Volcanic Cataclysm", description: "Deals 52 damage, but may miss.", type: "attack", damage: 52, miss: 0.2 },
      { name: "Molten Scales", description: "Reduces the next hit you take by 24.", type: "guard", reduction: 24 },
    ],
  };
  return profiles[pet.element] || [
    { name: "Rifter Strike", description: "Deals 24 damage, but may miss.", type: "attack", damage: 24, miss: 0.15 },
  ];
}

function startBattle() {
  const trainer = campaign[state.campaignIndex];
  state.trainerName = trainer.name;
  state.trainerTitle = trainer.title;
  state.enemyDamageBonus = 0;
  state.enemyIndex = 0;
  state.enemies = trainer.enemies.map(clonePet);
  state.reduction = 0;
  state.battleLog = trainer.intro;
  showBattleIntro(trainer);
}

function showBattleIntro(trainer) {
  setView(`
    <div class="world-hud">
      <div class="world-title">
        <p class="eyebrow">${trainer.title}</p>
        <h2>${trainer.name}</h2>
        <p class="subtitle">${trainer.intro}</p>
        <p>Approach the trainer and press <kbd>E</kbd> to begin.</p>
      </div>
    </div>
  `);
  riftWorld.setScene("battle");
  riftWorld.teleport([0, 0, 6]);
  riftWorld.setInteractionPoints([
    { key: "begin-battle", label: `Battle ${trainer.name}`, kind: "trainer", color: 0xff876d, position: [0, 0, 0] },
  ], renderBattle);
}

function getBattleArenaElement(trainer, enemy) {
  if (state.mode === "free" && state.trainerTitle === "Free Roam Encounter") {
    return enemy.element;
  }
  if (state.mode === "free" && state.freeBiomeName) {
    const biome = freeBiomes.find((candidate) => candidate.name === state.freeBiomeName);
    if (biome) return biome.element;
  }
  if (state.mode === "tower") {
    const towerIndex = (state.towerFloor - 1) % towerNames.length;
    return towerNames[towerIndex][1];
  }
  if (state.mode === "story") {
    const trainerArenaElements = {
      "Rook Stonevale": "Earth",
      "Vesper Night": "Shadow",
      "Blaze Emberfall": "Fire",
      "Cryonox Vale": "Ice",
      "Sylva Greenwatch": "Nature",
      "Tempest Roe": "Storm",
      "Orion Void": "Cosmic",
    };
    return trainerArenaElements[trainer.name] || enemy.element;
  }
  return enemy.element;
}

function renderTrainerPortrait(trainerName, element, className = "") {
  const name = String(trainerName || "Trainer").toLowerCase();
  const isEnemy = className.includes("enemy");
  const palette = {
    Earth: ["#7f9c72", "#b49a67", "#4b5d43"],
    Shadow: ["#7565a0", "#3e365d", "#bba3dc"],
    Fire: ["#ff9868", "#8f3f43", "#fff0a1"],
    Ice: ["#9eddeb", "#5479a5", "#efffff"],
    Nature: ["#76b783", "#4f7057", "#b9e39a"],
    Storm: ["#78aee8", "#4d64a1", "#f5dd76"],
    Cosmic: ["#b38de0", "#5e51a1", "#8ff4ff"],
    Dragon: ["#d66c66", "#7e3f54", "#ffd08a"],
  };
  const colors = palette[element] || palette.Earth;
  const coat = name.includes("vesper") || name.includes("shadow") ? "#2d2948"
    : name.includes("blaze") || name.includes("ember") ? "#9a4638"
      : name.includes("cryonox") || name.includes("frost") ? "#7eaac0"
        : name.includes("sylva") ? "#5d8058"
          : name.includes("tempest") || name.includes("roe") ? "#596f98"
            : name.includes("orion") ? "#62518e"
              : "#736b5a";

  return `
    <svg class="trainer-portrait ${className}" viewBox="0 0 180 220" role="img" aria-label="${trainerName}, trainer">
      <defs>
        <linearGradient id="trainerCoat-${className}" x1="0" y1="0" x2="1" y2="1">
          <stop stop-color="${coat}"/><stop offset="1" stop-color="${colors[1]}"/>
        </linearGradient>
      </defs>
      <ellipse cx="90" cy="204" rx="62" ry="12" fill="#080916" opacity=".5"/>
      <path d="M35 210 43 138q47-42 94 0l8 72Z" fill="url(#trainerCoat-${className})" stroke="${colors[0]}" stroke-width="4"/>
      <path d="M55 139q35 28 70 0l-35 43Z" fill="${colors[2]}" opacity=".82"/>
      <circle cx="90" cy="96" r="43" fill="#d6ad82" stroke="${colors[0]}" stroke-width="4"/>
      <path d="M47 82q43-72 86 0-12-12-43-11-31-1-43 11Z" fill="${coat}" stroke="${colors[1]}" stroke-width="3"/>
      <path d="M51 82q39-15 78 0l-8-28q-31-22-62 0Z" fill="${coat}" opacity=".95"/>
      <path d="M61 99q29-15 58 0" fill="none" stroke="#b88965" stroke-width="3"/>
      <ellipse cx="73" cy="96" rx="5" ry="7" fill="#222437"/>
      <ellipse cx="107" cy="96" rx="5" ry="7" fill="#222437"/>
      <circle cx="73" cy="94" r="2" fill="${colors[2]}"/>
      <circle cx="107" cy="94" r="2" fill="${colors[2]}"/>
      <path d="M90 103v15M78 123q12 8 24 0" fill="none" stroke="#8f604b" stroke-width="3" stroke-linecap="round"/>
      <path d="M45 155q-30 13-24 42l34-12ZM135 155q30 13 24 42l-34-12Z" fill="${coat}" stroke="${colors[0]}" stroke-width="3"/>
      <g fill="${colors[2]}" opacity=".9">
        <circle cx="25" cy="192" r="5"/><circle cx="155" cy="192" r="5"/>
      </g>
      ${isEnemy ? `<path d="M20 210h140" stroke="${colors[0]}" stroke-width="3" opacity=".55"/>` : ""}
    </svg>`;
}

function healthBar(current, max) {
  const percent = Math.max(0, (current / max) * 100);
  return `
    <div class="health-track">
      <div class="health-fill ${percent <= 30 ? "low" : ""}" style="width:${percent}%"></div>
    </div>
  `;
}

function renderBattle() {
  const trainer = state.mode === "story"
    ? campaign[state.campaignIndex]
    : { name: state.trainerName, title: state.trainerTitle };
  const enemy = state.enemies[state.enemyIndex];
  const pet = state.team[state.activeIndex];
  const arenaElement = getBattleArenaElement(trainer, enemy);
  if (!enemy || enemy.health <= 0) {
    state.enemyIndex += 1;
    if (state.enemyIndex < state.enemies.length) {
      renderBattle();
      return;
    }
    winBattle();
    return;
  }

  setView(`
    <div class="battle-layout">
      <p class="eyebrow">${trainer.title} // Round ${state.enemyIndex + 1} of ${state.enemies.length}</p>
      <p class="arena-label"><span>${arenaElement}</span> Arena</p>
      <h2>${trainer.name}</h2>
      <div class="pokemon-battle arena-${arenaElement.toLowerCase()}">
        <div class="battle-field">
          <div class="arena-scenery" aria-hidden="true">
            <span class="arena-sun"></span>
            <span class="arena-peak peak-left"></span>
            <span class="arena-peak peak-right"></span>
            <span class="arena-particle particle-one"></span>
            <span class="arena-particle particle-two"></span>
            <span class="arena-particle particle-three"></span>
          </div>
          <div class="trainer-stage enemy-trainer-stage">
            ${renderTrainerPortrait(trainer.name, enemy.element, "enemy-trainer")}
          </div>
          <div class="enemy-battle-platform">
            <div class="pokemon-shadow"></div>
            <div class="sprite-health enemy-sprite-health">
              <strong>${enemy.name}</strong>
              <div class="sprite-health-track">${healthBar(enemy.health, enemy.maxHealth)}</div>
              <small>${enemy.health}/${enemy.maxHealth} HP</small>
            </div>
            <div class="pokemon-sprite enemy-sprite ${state.attackFx && state.attackFx.target === "enemy" ? "sprite-hit" : ""}">
              ${renderRifterPortrait(enemy.name, enemy.element)}
            </div>
          </div>

          <div class="trainer-stage player-trainer-stage">
            ${renderTrainerPortrait(state.playerName, pet.element, "player-trainer")}
          </div>
          <div class="player-battle-platform">
            <div class="pokemon-shadow player-shadow"></div>
            <div class="sprite-health player-sprite-health">
              <strong>${pet.name}</strong>
              <div class="sprite-health-track">${healthBar(pet.health, pet.maxHealth)}</div>
              <small>${pet.health}/${pet.maxHealth} HP</small>
            </div>
            <div class="pokemon-sprite player-sprite ${state.attackFx && state.attackFx.target === "player" ? "sprite-hit" : ""}">
              ${renderRifterPortrait(pet.name, pet.element)}
            </div>
            ${state.switchFx ? `
              <div class="switch-animation" aria-hidden="true">
                <div class="switch-ring switch-ring-outer"></div>
                <div class="switch-ring switch-ring-inner"></div>
                <div class="switch-flash"></div>
              </div>
            ` : ""}
          </div>

          ${state.attackFx ? `
            <div class="move-effect move-${state.attackFx.element} effect-${state.attackFx.effect || "strike"} ${state.attackFx.side}-attack" aria-hidden="true">
              <div class="move-nameplate">${state.attackFx.name || "ATTACK"}</div>
              <div class="move-tracer"></div>
              <div class="impact-ring"></div>
              <div class="cinematic-flash"></div>
              <span></span><span></span><span></span><span></span><span></span>
            </div>
          ` : ""}
        </div>
      </div>
      <div class="battle-log">${state.battleLog}</div>
      <div class="actions">
        <button class="button" id="element-attack">1. ELEMENTAL ATTACK</button>
        <button class="button" id="battle-inventory">2. VIEW INVENTORY</button>
        ${pet.attackUsed ? "" : '<button class="button" id="rifter-ability">3. USE A RIFTER ABILITY</button>'}
        ${state.team.filter((candidate) => candidate.health > 0).length > 1 ? '<button class="button" id="switch">4. SWITCH RIFTER</button>' : ""}
        <button class="button" id="battle-cheat">CHEAT CODE</button>
        ${state.mode === "free" && state.trainerTitle === "Free Roam Encounter"
          ? `<button class="button primary capture-button" id="throw-rift-orb">THROW RIFT ORB (${state.riftOrbs})</button>`
          : ""}
      </div>
    </div>
  `);
  if (riftWorld) riftWorld.setBattle(pet, enemy);

  document.querySelector("#element-attack").addEventListener("click", showElementChoice);
  const abilityButton = document.querySelector("#rifter-ability");
  if (abilityButton) abilityButton.addEventListener("click", showRifterAbilityChoice);
  const switchButton = document.querySelector("#switch");
  if (switchButton) switchButton.addEventListener("click", renderSwitch);
  document.querySelector("#battle-inventory").addEventListener("click", showBattleInventory);
  document.querySelector("#battle-cheat").addEventListener("click", showBattleCheat);
  const captureButton = document.querySelector("#throw-rift-orb");
  if (captureButton) {
    captureButton.disabled = state.riftOrbs <= 0;
    captureButton.addEventListener("click", throwRiftOrb);
  }
  if (state.switchFx) {
    const playerSprite = document.querySelector(".player-sprite");
    if (playerSprite) playerSprite.classList.add("pokemon-switch-in");
    window.setTimeout(() => {
      state.switchFx = null;
      document.querySelectorAll(".switch-animation").forEach((animation) => animation.remove());
    }, 1100);
  }
  if (state.attackFx) {
    const effectElement = state.attackFx.element;
    state.attackFx = null;
    window.setTimeout(() => {
      document.querySelectorAll(".move-effect").forEach((effect) => effect.remove());
      document.querySelectorAll(".sprite-hit").forEach((sprite) => sprite.classList.remove("sprite-hit"));
    }, effectElement === "miss" ? 350 : 850);
  }
}

function showBattleCheat() {
  setView(`
    <div class="choice-card">
      <h2>ENTER BATTLE CHEAT CODE</h2>
      <div class="field">
        <label for="battle-cheat-code">Cheat code</label>
        <input id="battle-cheat-code" maxlength="24" autocomplete="off" />
      </div>
      <div class="actions">
        <button class="button primary" id="submit-battle-cheat">ACTIVATE</button>
        <button class="button" id="battle-cheat-back">BACK</button>
      </div>
    </div>
  `);
  const input = document.querySelector("#battle-cheat-code");
  input.focus();
  document.querySelector("#submit-battle-cheat").addEventListener("click", () => {
    if (input.value.trim().toUpperCase() === "WINTRAINER") {
      state.enemies.forEach((enemy) => {
        enemy.health = 0;
      });
      state.battleLog = "Cheat code accepted! Every remaining trainer rifter is defeated!";
      winBattle();
    } else {
      state.battleLog = "That is not a valid battle cheat code.";
      renderBattle();
    }
  });
  document.querySelector("#battle-cheat-back").addEventListener("click", renderBattle);
}

function showBattleInventory() {
  setView(`
    <div class="choice-card">
      <h2>INVENTORY</h2>
      <div class="team-grid">
        <article class="team-card">
          <span class="element">Supplies</span>
          <h3>Potions: ${state.potions}</h3>
          <p class="subtitle">Rift Orbs: ${state.riftOrbs}</p>
          <p class="subtitle">Hero health: ${state.heroHealth}/${state.heroMaxHealth}</p>
        </article>
        <article class="team-card">
          <span class="element">Badges</span>
          <h3>${state.badges.length ? state.badges.join(", ") : "None"}</h3>
        </article>
      </div>
      <div class="actions">
        <button class="button primary" id="battle-inventory-back">BACK TO BATTLE</button>
      </div>
    </div>
  `);
  document.querySelector("#battle-inventory-back").addEventListener("click", renderBattle);
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function enemyTurn(enemy) {
  const pet = state.team[state.activeIndex];
  if (!pet || pet.health <= 0) return;

  const enemyAbilities = getAbility(enemy);
  const randomMove = enemyAbilities[randomInt(0, enemyAbilities.length - 1)];
  const moveType = randomMove.type || "attack";
  let dealtDamage = 0;

  state.attackFx = {
    side: "enemy",
    target: "player",
    element: String(enemy.element || "shadow").toLowerCase(),
    name: randomMove.name.toUpperCase(),
    effect: getAbilityEffect(randomMove.name),
  };

  if (moveType === "guard") {
    enemy.guardReduction = randomMove.reduction;
    state.battleLog = `${enemy.name} uses ${randomMove.name}, forming a shield that reduces the next hit by ${randomMove.reduction}!`;
  } else if (Math.random() < (randomMove.miss || 0)) {
    state.battleLog = `${enemy.name} uses ${randomMove.name}, but it misses!`;
    state.attackFx.element = "miss";
  } else if (moveType === "drain") {
    dealtDamage = Math.max(1, (randomMove.damage || 24) + state.enemyDamageBonus - (pet.armor || 0) - (state.reduction || 0));
    state.reduction = 0;
    pet.health = Math.max(0, pet.health - dealtDamage);
    enemy.health = Math.min(enemy.maxHealth, enemy.health + Math.min(randomMove.heal || 12, dealtDamage));
    state.battleLog = `${enemy.name} uses ${randomMove.name}, dealing ${dealtDamage} damage and restoring ${Math.min(randomMove.heal || 12, dealtDamage)} HP!`;
  } else if (moveType === "freeze") {
    dealtDamage = Math.max(1, (randomMove.damage || 20) + state.enemyDamageBonus - (pet.armor || 0) - (state.reduction || 0));
    state.reduction = 0;
    pet.health = Math.max(0, pet.health - dealtDamage);
    state.playerMoveReduction = randomMove.reduction;
    state.battleLog = `${enemy.name} uses ${randomMove.name}, dealing ${dealtDamage} damage and weakening your next move by ${randomMove.reduction}!`;
  } else {
    dealtDamage = Math.max(
      1,
      (randomMove.damage || randomInt(14, 21)) + state.enemyDamageBonus - (pet.armor || 0) - (state.reduction || 0),
    );
    state.reduction = 0;
    pet.health = Math.max(0, pet.health - dealtDamage);
    state.battleLog = `${enemy.name} uses ${randomMove.name} for ${dealtDamage} damage!`;
  }

  if (pet.health <= 0) {
    const healthyIndex = state.team.findIndex((candidate) => candidate.health > 0);
    if (healthyIndex === -1) {
      state.battleLog = `Every rifter on ${state.playerName}'s team is injured!`;
      showLoss();
      return;
    }
    state.activeIndex = healthyIndex;
  }
  renderBattle();
}

function showElementChoice() {
  setView(`
    <div class="choice-card">
      <h2>CHOOSE AN ELEMENT</h2>
      <div class="starter-grid">
        <button class="starter-card" data-element-choice="1">
          <span class="element">1. Fire</span>
          <h3>INFERNO STRIKE</h3>
          <p class="subtitle">Scorches enemies. Strong against Earth.</p>
        </button>
        <button class="starter-card" data-element-choice="2">
          <span class="element">2. Ice</span>
          <h3>GLACIAL SHARD</h3>
          <p class="subtitle">Freezes foes. Strong against Fire.</p>
        </button>
        <button class="starter-card" data-element-choice="3">
          <span class="element">3. Lightning</span>
          <h3>THUNDER JAVELIN</h3>
          <p class="subtitle">Chains through foes. Strong against Shadow.</p>
        </button>
      </div>
      <div class="actions">
        <button class="button" id="element-back">BACK</button>
      </div>
    </div>
  `);
  document.querySelectorAll("[data-element-choice]").forEach((button) => {
    button.addEventListener("click", () => playerElementAttack(button.dataset.elementChoice));
  });
  document.querySelector("#element-back").addEventListener("click", renderBattle);
}

function playerElementAttack(elementChoice) {
  const enemy = state.enemies[state.enemyIndex];
  if (!enemy || enemy.health <= 0) return;

  let multiplier = 1;
  let effectiveness = "";
  if (
    (elementChoice === "1" && enemy.element === "Earth") ||
    (elementChoice === "2" && enemy.element === "Fire") ||
    (elementChoice === "3" && enemy.element === "Shadow")
  ) {
    multiplier = 1.5;
    effectiveness = " Super effective!";
  } else if (
    (elementChoice === "1" && enemy.element === "Ice") ||
    (elementChoice === "2" && enemy.element === "Lightning") ||
    (elementChoice === "3" && enemy.element === "Earth")
  ) {
    multiplier = 0.75;
    effectiveness = " Not very effective...";
  }

  let baseDamage = randomInt(state.heroAttack - 1, state.heroAttack + 5);
  if (state.badgeAttackElements.includes(elementChoice)) {
    baseDamage = Math.round(baseDamage * 1.25);
  }
  let damage = Math.max(
    1,
    Math.round(baseDamage * multiplier) - (state.playerMoveReduction || 0),
  );
  state.playerMoveReduction = 0;
  if (enemy.guardReduction) {
    damage = Math.max(1, damage - enemy.guardReduction);
    enemy.guardReduction = 0;
  }
  enemy.health = Math.max(0, enemy.health - damage);
  state.attackFx = {
    side: "player",
    target: "enemy",
    element: elementChoice === "1" ? "fire" : elementChoice === "2" ? "ice" : "storm",
    name: elementChoice === "1" ? "INFERNO STRIKE" : elementChoice === "2" ? "GLACIAL SHARD" : "THUNDER JAVELIN",
  };
  state.battleLog = `${state.playerName}'s elemental attack deals ${damage} damage to ${enemy.name}.${effectiveness}`;
  if (enemy.health <= 0) {
    renderBattle();
    return;
  }
  renderBattle();
  window.setTimeout(() => enemyTurn(enemy), 850);
}

function showRifterAbilityChoice() {
  const pet = state.team[state.activeIndex];
  const abilities = getAbility(pet);
  setView(`
    <div class="choice-card">
      <h2>${pet.name.toUpperCase()} ABILITIES</h2>
      <div class="starter-grid">
        ${abilities.map((ability, index) => `
          <button class="starter-card" data-ability-index="${index}">
            <span class="element">${index + 1}. Rifter ability</span>
            <h3>${ability.name}</h3>
            <p class="subtitle">${ability.description}</p>
          </button>
        `).join("")}
      </div>
      <div class="actions">
        <button class="button" id="ability-back">BACK</button>
      </div>
    </div>
  `);
  document.querySelectorAll("[data-ability-index]").forEach((button) => {
    button.addEventListener("click", () => playerRifterAbility(Number(button.dataset.abilityIndex)));
  });
  document.querySelector("#ability-back").addEventListener("click", renderBattle);
}

function playerRifterAbility(abilityIndex) {
  const pet = state.team[state.activeIndex];
  const enemy = state.enemies[state.enemyIndex];
  const ability = getAbility(pet)[abilityIndex];
  pet.attackUsed = true;
  const abilityEffect = getAbilityEffect(ability.name);
  state.attackFx = {
    side: "player",
    target: "enemy",
    element: String(pet.element || "shadow").toLowerCase(),
    name: ability.name.toUpperCase(),
    effect: abilityEffect,
  };

  if (ability.type === "guard") {
    state.reduction = ability.reduction;
    state.battleLog = `${pet.name} forms a shield, reducing the next hit by ${ability.reduction}.`;
  } else if (Math.random() < (ability.miss || 0)) {
    state.battleLog = `${ability.name} misses!`;
    state.attackFx = { side: "player", target: "enemy", element: "miss", name: `${ability.name.toUpperCase()} - MISSED` };
  } else if (ability.type === "drain") {
    let abilityDamage = ability.damage;
    if (enemy.guardReduction) {
      abilityDamage = Math.max(1, abilityDamage - enemy.guardReduction);
      enemy.guardReduction = 0;
    }
    enemy.health = Math.max(0, enemy.health - abilityDamage);
    const healed = Math.min(ability.heal, state.heroMaxHealth - state.heroHealth);
    state.heroHealth += healed;
    state.battleLog = `${ability.name} deals ${abilityDamage} damage and restores ${healed} HP.`;
  } else if (ability.type === "freeze") {
    let abilityDamage = ability.damage;
    if (enemy.guardReduction) {
      abilityDamage = Math.max(1, abilityDamage - enemy.guardReduction);
      enemy.guardReduction = 0;
    }
    enemy.health = Math.max(0, enemy.health - abilityDamage);
    state.reduction = ability.reduction;
    state.battleLog = `${ability.name} deals ${abilityDamage} damage and weakens the next hit by ${ability.reduction}.`;
  } else {
    let abilityDamage = ability.damage;
    if (enemy.guardReduction) {
      abilityDamage = Math.max(1, abilityDamage - enemy.guardReduction);
      enemy.guardReduction = 0;
    }
    enemy.health = Math.max(0, enemy.health - abilityDamage);
    state.battleLog = `${pet.name} uses ${ability.name} for ${abilityDamage} damage!`;
  }

  if (enemy.health <= 0) {
    renderBattle();
    return;
  }
  renderBattle();
  window.setTimeout(() => enemyTurn(enemy), 850);
}

function usePotion() {
  if (state.potions <= 0) return;
  const pet = state.team[state.activeIndex];
  const healed = Math.min(35, pet.maxHealth - pet.health);
  pet.health += healed;
  state.potions -= 1;
  state.battleLog = `${pet.name} restores ${healed} health with a potion!`;
  renderBattle();
}

function throwRiftOrb() {
  if (state.mode !== "free" || state.riftOrbs <= 0) return;
  const enemy = state.enemies[state.enemyIndex];
  if (!enemy || enemy.health <= 0 || !state.capturedInBattle) return;
  state.riftOrbs -= 1;
  const healthRatio = enemy.health / enemy.maxHealth;
  const captureChance = Math.min(0.9, 0.15 + (1 - healthRatio) * 0.75);
  const succeeded = Math.random() < captureChance;
  const shakes = succeeded ? randomInt(2, 3) : randomInt(1, 2);
  state.battleLog = `${state.playerName} throws a Rift Orb!`;
  renderBattle();
  riftWorld.playRiftOrbCapture({
    shakes,
    success: succeeded,
    duration: 700 + shakes * 520,
  }, () => {
    if (succeeded) {
      const captured = clonePet(state.capturedInBattle);
      captured.health = Math.max(1, Math.round(captured.maxHealth * 0.15));
      if (!state.team.some((pet) => pet.name === captured.name)) state.team.push(captured);
      state.battleLog = `Rift capture complete! ${captured.name} joined your team.`;
      showWildCaptureResult(captured, true);
    } else {
      state.battleLog = `${enemy.name} broke free! Lower its health before trying another Rift Orb.`;
      riftWorld.setBattle(state.team[state.activeIndex], enemy);
      window.setTimeout(() => enemyTurn(enemy), 500);
    }
  });
}

function showWildCaptureResult(captured, capturedByOrb) {
  setView(`
    <div class="center-view">
      <div class="choice-card capture-result ${capturedByOrb ? "capture-success" : ""}">
        <div class="rift-orb-icon" aria-hidden="true"><span></span></div>
        <p class="eyebrow">Rifter registered</p>
        <h2>${captured.name} CAPTURED</h2>
        <p class="subtitle">${captured.name} joined your team. Rift Orbs remaining: ${state.riftOrbs}.</p>
        <div class="actions">
          <button class="button primary" id="capture-continue">RETURN TO ${state.freeBiomeName?.toUpperCase() || "FREE ROAM"}</button>
        </div>
      </div>
    </div>
  `);
  document.querySelector("#capture-continue").addEventListener("click", () => {
    const biome = freeBiomes.find((candidate) => candidate.name === state.freeBiomeName);
    if (biome) showFreeBiome(biome);
    else showFreeRoam();
  });
}

function renderSwitch() {
  const aliveTeam = state.team
    .map((pet, index) => ({ pet, index }))
    .filter(({ pet, index }) => pet.health > 0 && index !== state.activeIndex);

  setView(`
    <div class="choice-card">
      <h2>SWITCH RIFTER</h2>
      <div class="team-grid">
        ${aliveTeam.map(({ pet, index }) => `
          <button class="team-card" data-pet-index="${index}">
            <span class="element">${pet.element}</span>
            <h3>${pet.name}</h3>
            ${healthBar(pet.health, pet.maxHealth)}
          </button>
        `).join("")}
      </div>
    </div>
  `);
  document.querySelectorAll("[data-pet-index]").forEach((button) => {
    button.addEventListener("click", () => {
    const outgoingName = state.team[state.activeIndex].name;
      state.activeIndex = Number(button.dataset.petIndex);
    const incomingName = state.team[state.activeIndex].name;
    state.switchFx = {
      outgoingName,
      incomingName,
    };
    state.battleLog = `${outgoingName} returns. ${incomingName} enters the battle!`;
    renderBattle();
    });
  });
}

function winBattle() {
  if (state.mode === "free") {
    if (state.trainerTitle === "Free Roam Villain" && state.freeBiomeName) {
      if (!state.defeatedVillains.includes(state.freeBiomeName)) {
        state.defeatedVillains.push(state.freeBiomeName);
      }
    }
    const captured = state.capturedInBattle;
    setView(`
      <div class="center-view">
        <div class="choice-card">
          <p class="eyebrow">Wild encounter complete</p>
          <h2>${captured ? captured.name + " DEFEATED" : "RIFTER DEFEATED"}</h2>
          <p class="subtitle">${captured ? "A wild rifter must be weakened and captured with a Rift Orb. It was not added to your team." : "The guardian was defeated."}</p>
          <p class="subtitle">Your surviving rifters recover 25% health.</p>
          <div class="actions">
            <button class="button primary" id="return-roam">RETURN TO FREE ROAM</button>
          </div>
        </div>
      </div>
    `);
    state.team.forEach((pet) => {
      pet.health = Math.min(pet.maxHealth, pet.health + Math.round(pet.maxHealth * 0.25));
    });
    document.querySelector("#return-roam").addEventListener("click", showFreeRoam);
    return;
  }

  if (state.mode === "tower") {
    state.towerFloor += 1;
    state.team.forEach((pet) => {
      pet.health = pet.maxHealth;
      pet.attackUsed = false;
    });
    setView(`
      <div class="center-view">
        <div class="choice-card">
          <p class="eyebrow">Tower floor cleared</p>
          <h2>FLOOR ${state.towerFloor - 1} COMPLETE</h2>
          <p class="subtitle">The tower restores your team and prepares the next guardian.</p>
          <div class="actions">
            <button class="button primary" id="next-floor">CLIMB TO FLOOR ${state.towerFloor}</button>
            <button class="button" id="leave-tower">LEAVE TOWER</button>
          </div>
        </div>
      </div>
    `);
    document.querySelector("#next-floor").addEventListener("click", startTowerBattle);
    document.querySelector("#leave-tower").addEventListener("click", showModeMenu);
    return;
  }

  const trainer = campaign[state.campaignIndex];
  const bestPet = clonePet(trainer.enemies[trainer.enemies.length - 1]);
  bestPet.health = bestPet.maxHealth;
  if (!state.team.some((pet) => pet.name === bestPet.name)) {
    state.team.push(bestPet);
  }
  state.badges.push(trainer.badge);
  const badgeAttackMap = {
    "Peakstone Badge": ["1"],
    "Umbral Badge": ["3"],
    "Ember Badge": ["2"],
    "Frostfire Badge": ["1", "2"],
    "Wildwood Badge": ["1"],
    "Stormfront Badge": ["3"],
    "Celestial Badge": ["1", "2", "3"],
  };
  badgeAttackMap[trainer.badge].forEach((choice) => {
    if (!state.badgeAttackElements.includes(choice)) state.badgeAttackElements.push(choice);
  });
  state.team.forEach((pet) => {
    pet.maxHealth += 15;
    pet.health = Math.min(pet.maxHealth, pet.health + Math.round(pet.maxHealth * 0.25));
  });
  state.heroAttack += 3;
  state.potions = Math.min(3, state.potions + 1);
  showRewardChoice(trainer);
}

function showRewardChoice(trainer) {
  const capturedName = trainer.enemies[trainer.enemies.length - 1].name;
  const rewards = [
    { name: "Leather Armor", description: "+1 armor", action: () => state.team.forEach((pet) => pet.armor = (pet.armor || 0) + 1) },
    { name: "Iron Armor", description: "+2 armor", action: () => state.team.forEach((pet) => pet.armor = (pet.armor || 0) + 2) },
    { name: "Might Buff", description: "+4 hero attack", action: () => state.heroAttack += 4 },
  ];

  setView(`
    <div class="choice-card">
      <p class="eyebrow">Trial complete</p>
      <h2>${trainer.name} DEFEATED</h2>
      <p class="subtitle">${capturedName} joined your team! You earned the ${trainer.badge}. Surviving rifters recover 25% health.</p>
      <h2>CHOOSE ONE REWARD</h2>
      <div class="starter-grid">
        ${rewards.map((reward, index) => `
          <button class="starter-card" data-reward-index="${index}">
            <span class="element">${index + 1}. Reward chest</span>
            <h3>${reward.name}</h3>
            <p class="subtitle">${reward.description}</p>
          </button>
        `).join("")}
      </div>
    </div>
  `);
  document.querySelectorAll("[data-reward-index]").forEach((button) => {
    button.addEventListener("click", () => {
      rewards[Number(button.dataset.rewardIndex)].action();
      state.campaignIndex += 1;
      if (state.campaignIndex < campaign.length) {
        startBattle();
      } else {
        showVictory();
      }
    });
  });
}

function showLoss() {
  setView(`
    <div class="center-view">
      <div class="loss-card">
        <p class="eyebrow">All rifters injured</p>
        <h2>LOSS</h2>
        <p class="subtitle">${state.playerName}, your journey ends here.</p>
        <div class="actions">
          <button class="button primary" id="retry">RETRY BATTLE</button>
          <button class="button danger" id="credits">VIEW CREDITS</button>
        </div>
      </div>
    </div>
  `);
  document.querySelector("#retry").addEventListener("click", retryBattle);
  document.querySelector("#credits").addEventListener("click", showCredits);
}

function retryBattle() {
  state.heroHealth = state.heroMaxHealth;
  state.team.forEach((pet) => {
    pet.health = pet.maxHealth;
    pet.attackUsed = false;
  });
  state.reduction = 0;
  if (state.mode === "story") {
    startBattle();
  } else if (state.mode === "free") {
    if (state.trainerTitle === "Free Roam Villain") {
      const biome = freeBiomes.find((candidate) => candidate.name === state.freeBiomeName);
      if (biome) startBiomeVillain(biome);
    } else {
      startWildBattle(state.capturedInBattle || { name: "Wild Rifter", element: "Earth", health: 110 });
    }
  } else if (state.mode === "tower") {
    startTowerBattle();
  }
}

function showVictory() {
  setView(`
    <div class="center-view">
      <div class="choice-card">
        <p class="eyebrow">The final rift has fallen</p>
        <h2>CHAMPION OF THE KINGDOM</h2>
        <p class="subtitle">${state.replay
          ? `${state.playerName} conquered the replay and remained Champion of RIFTBEASTS!`
          : `${state.playerName} conquered every trial and became a Rifter Master.`}</p>
        <div class="actions">
          <button class="button primary" id="post-game">CONTINUE</button>
        </div>
      </div>
    </div>
  `);
  document.querySelector("#post-game").addEventListener("click", showPostGame);
}

function showPostGame() {
  setView(`
    <div class="choice-card">
      <h2>POST-GAME</h2>
      <p class="subtitle">Choose what to do after completing the trials.</p>
      <div class="starter-grid">
        <button class="starter-card" id="reenter-game">
          <span class="element">Replay</span>
          <h3>Re-enter the game</h3>
          <p class="subtitle">Replay the campaign with your current team and progress.</p>
        </button>
        <button class="starter-card" id="continue-free-roam">
          <span class="element">Explore</span>
          <h3>Continue in free roam</h3>
          <p class="subtitle">Keep your team and explore the Rift Kingdom.</p>
        </button>
        <button class="starter-card" id="post-credits">
          <span class="element">Ending</span>
          <h3>View credits</h3>
          <p class="subtitle">Roll the RIFTBEASTS credits.</p>
        </button>
        <button class="starter-card" id="post-quit">
          <span class="element">Quit</span>
          <h3>Quit game</h3>
          <p class="subtitle">Return to the main menu.</p>
        </button>
      </div>
    </div>
  `);
  document.querySelector("#reenter-game").addEventListener("click", () => {
    state.replay = true;
    state.campaignIndex = 0;
    state.team.forEach((pet) => {
      pet.health = pet.maxHealth;
      pet.attackUsed = false;
    });
    startBattle();
  });
  document.querySelector("#continue-free-roam").addEventListener("click", () => {
    state.mode = "free";
    showFreeRoam();
  });
  document.querySelector("#post-credits").addEventListener("click", showCredits);
  document.querySelector("#post-quit").addEventListener("click", showIntro);
}

function showCredits() {
  setView(`
    <div class="center-view">
      <div class="credits-card">
        <h2>RIFTBEASTS</h2>
        <p>Created by</p>
        <p class="credits-name">Bertie Studios</p>
        <p>Story World</p>
        <p class="credits-name">The Rift Kingdom</p>
        <p>Rifter Master</p>
        <p class="credits-name">${state.playerName}</p>
        <p>Special Appearance</p>
        <p class="credits-name">Phizzy the Hungarian Vizsla</p>
        <p class="thank-you">THANK YOU FOR PLAYING</p>
        <div class="actions">
          <button class="button primary" id="restart">PLAY AGAIN</button>
        </div>
      </div>
    </div>
  `);
  document.querySelector("#restart").addEventListener("click", () => {
    state.team = [];
    state.activeIndex = 0;
    state.badges = [];
    state.campaignIndex = 0;
    state.enemyIndex = 0;
    state.mode = "story";
    state.towerFloor = 1;
    state.cardBinder = {};
    state.enemyDamageBonus = 0;
    state.replay = false;
    state.defeatedVillains = [];
    state.riftOrbs = 10;
    state.freeBiomeName = null;
    state.potions = 3;
    showModeMenu();
  });
}

worldHost.addEventListener("interactionchange", (event) => {
  const interaction = event.detail;
  interactionPrompt.hidden = !interaction;
  if (interaction) {
    interactionPrompt.querySelector("span").textContent = interaction.label;
  }
});
interactionPrompt.addEventListener("click", () => {
  if (riftWorld?.activeInteraction) {
    riftWorld.onInteraction(riftWorld.activeInteraction);
  }
});

function drawMiniMap(event) {
  const { player, points, bounds, activeKey } = event.detail;
  const width = miniMapCanvas.width;
  const height = miniMapCanvas.height;
  const scale = (Math.min(width, height) - 24) / (bounds * 2);
  const mapX = (x) => width / 2 + x * scale;
  const mapY = (z) => height / 2 + z * scale;
  miniMapContext.clearRect(0, 0, width, height);
  miniMapContext.fillStyle = "#0b1024";
  miniMapContext.fillRect(0, 0, width, height);
  miniMapContext.strokeStyle = "rgba(112,217,255,.12)";
  miniMapContext.lineWidth = 1;
  for (let line = 1; line < 6; line += 1) {
    const position = (width / 6) * line;
    miniMapContext.beginPath();
    miniMapContext.moveTo(position, 0);
    miniMapContext.lineTo(position, height);
    miniMapContext.moveTo(0, position);
    miniMapContext.lineTo(width, position);
    miniMapContext.stroke();
  }
  points.forEach((point) => {
    const x = mapX(point.position[0]);
    const y = mapY(point.position[2]);
    const color = `#${Number(point.color).toString(16).padStart(6, "0")}`;
    miniMapContext.beginPath();
    miniMapContext.arc(x, y, point.key === activeKey ? 6 : 3.5, 0, Math.PI * 2);
    miniMapContext.fillStyle = color;
    miniMapContext.fill();
    if (point.key === activeKey) {
      miniMapContext.strokeStyle = "#ffffff";
      miniMapContext.lineWidth = 2;
      miniMapContext.stroke();
    }
  });
  miniMapContext.save();
  miniMapContext.translate(mapX(player[0]), mapY(player[1]));
  miniMapContext.rotate(event.detail.yaw);
  miniMapContext.beginPath();
  miniMapContext.moveTo(0, -9);
  miniMapContext.lineTo(7, 7);
  miniMapContext.lineTo(-7, 7);
  miniMapContext.closePath();
  miniMapContext.fillStyle = "#ffffff";
  miniMapContext.fill();
  miniMapContext.strokeStyle = "#70d9ff";
  miniMapContext.lineWidth = 2;
  miniMapContext.stroke();
  miniMapContext.restore();
}

worldHost.addEventListener("mapchange", (event) => {
  miniMap.hidden = !event.detail.enabled;
  if (event.detail.enabled) drawMiniMap({ detail: { ...event.detail, activeKey: null, yaw: event.detail.yaw || 0 } });
});
worldHost.addEventListener("mapmove", drawMiniMap);

riftWorld = new RiftWorld(worldHost);
showIntro();
