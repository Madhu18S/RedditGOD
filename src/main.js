import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  DIRS,
  INVENTORY_CAPACITY,
  PARTS,
  CHEMICALS,
  CHALLENGES,
  APOCALYPSE_EVENTS,
  getMixKey,
  resolveMixture,
  getTodayKey,
} from './game/constants.js';
import { ensureRapier } from './game/physics.js';
import { ParticleFX } from './game/meshes.js';
import {
  COMMUNITY_BLACK_BOXES,
  encodeBlackBoxCode,
  decodeBlackBoxCode,
} from './game/blackbox.js';
import { MazeLevel } from './game/mazeLevel.js';
import { MachineLevel } from './game/machineLevel.js';
import { ApocalypseLevel } from './game/apocalypseLevel.js';
import { sfx } from './game/audio.js';

const STORAGE_KEY = 'doomsday_contraption_rapier_v2';

class GameApp {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.stage = 'maze';
    this.seedMode = 'daily';
    this.practiceCount = 1;
    this.calendarDay = 1; // 1: Maze, 2: Build, 3: Prep, 4: Apocalypse
    this.cycleCount = 1;

    this.inventory = {
      parts: { spring: 0, fan: 0, conveyor: 0, ramp: 0, magnet: 0, gear: 0, switch: 0 },
      chemicals: { volt9: 0, cryogel: 0, pyrofluid: 0, flexium: 0, aerogel: 0, catalyst7: 0 },
      mixes: {},
    };
    this.flaskSlots = [null, null];
    this.savedBlueprints = [];
    this.blackBoxes = [...COMMUNITY_BLACK_BOXES];
    this.dailyScores = [];
    this.unlockedVeteran = false;

    this.loadPersistentState();
    this.initThree();
    this.particles = new ParticleFX(this.scene);

    this.mazeLevel = new MazeLevel(this);
    this.machineLevel = new MachineLevel(this);
    this.apocalypseLevel = new ApocalypseLevel(this);

    this.scene.add(this.mazeLevel.group);
    this.scene.add(this.machineLevel.group);
    this.scene.add(this.apocalypseLevel.group);

    this.bindUI();
    this.bindInput();
    this.startNewCycleRun();
    this.animate();
  }

  getActiveSeed() {
    return this.seedMode === 'daily' ? getTodayKey() : `practice-${this.practiceCount}`;
  }

  getTotalInventoryCount() {
    const pSum = Object.values(this.inventory.parts).reduce((a, b) => a + b, 0);
    const cSum = Object.values(this.inventory.chemicals).reduce((a, b) => a + b, 0);
    const mSum = Object.values(this.inventory.mixes).reduce((a, b) => a + b, 0);
    return pSum + cSum + mSum;
  }

  addLoot(kind, id) {
    if (kind === 'part') {
      this.inventory.parts[id] = (this.inventory.parts[id] || 0) + 1;
    } else if (kind === 'chem') {
      this.inventory.chemicals[id] = (this.inventory.chemicals[id] || 0) + 1;
    }
  }

  dropOneItem(kind, id) {
    if (kind === 'part' && (this.inventory.parts[id] || 0) > 0) {
      this.inventory.parts[id] -= 1;
    } else if (kind === 'chem' && (this.inventory.chemicals[id] || 0) > 0) {
      this.inventory.chemicals[id] -= 1;
      this.flaskSlots = [null, null];
    } else if (kind === 'mix' && (this.inventory.mixes[id] || 0) > 0) {
      this.inventory.mixes[id] -= 1;
    }
    sfx.place();
    this.renderHUD();
  }

  consumeChemOrMix(id) {
    if (CHEMICALS[id] && (this.inventory.chemicals[id] || 0) > 0) {
      this.inventory.chemicals[id] -= 1;
      return true;
    }
    if ((this.inventory.mixes[id] || 0) > 0) {
      this.inventory.mixes[id] -= 1;
      return true;
    }
    return false;
  }

  refundChemOrMix(id) {
    if (CHEMICALS[id]) {
      this.inventory.chemicals[id] = (this.inventory.chemicals[id] || 0) + 1;
    } else if (id) {
      this.inventory.mixes[id] = (this.inventory.mixes[id] || 0) + 1;
    }
  }

  ensureStarterKit() {
    const pSum = Object.values(this.inventory.parts).reduce((a, b) => a + b, 0);
    if (pSum < 4) {
      this.inventory.parts.conveyor += 2;
      this.inventory.parts.spring += 1;
      this.inventory.parts.fan += 1;
      this.inventory.parts.ramp += 1;
    }
    const cSum =
      Object.values(this.inventory.chemicals).reduce((a, b) => a + b, 0) +
      Object.values(this.inventory.mixes).reduce((a, b) => a + b, 0);
    if (cSum === 0) {
      this.inventory.chemicals.flexium += 1;
      this.inventory.chemicals.pyrofluid += 1;
    }
  }

  loadPersistentState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (Array.isArray(d.savedBlueprints)) this.savedBlueprints = d.savedBlueprints;
        if (Array.isArray(d.userBlackBoxes)) {
          this.blackBoxes = [...d.userBlackBoxes, ...COMMUNITY_BLACK_BOXES];
        }
        if (Array.isArray(d.dailyScores)) this.dailyScores = d.dailyScores;
        if (typeof d.cycleCount === 'number') this.cycleCount = d.cycleCount;
        if (typeof d.unlockedVeteran === 'boolean') this.unlockedVeteran = d.unlockedVeteran;
      }
    } catch {
      // Ignore corrupt storage
    }
  }

  savePersistentState() {
    try {
      const userBoxes = this.blackBoxes.filter((b) => !b.id.startsWith('bb-mad') && !b.id.startsWith('bb-minimal') && !b.id.startsWith('bb-chem'));
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          savedBlueprints: this.savedBlueprints.slice(-3),
          userBlackBoxes: userBoxes.slice(0, 8),
          dailyScores: this.dailyScores.slice(-10),
          cycleCount: this.cycleCount,
          unlockedVeteran: this.unlockedVeteran,
        })
      );
    } catch {
      // Ignore quota errors
    }
  }

  saveBlackBoxAndBlueprint(bb) {
    this.blackBoxes.unshift(bb);
    this.savedBlueprints.push(bb);
    if (this.savedBlueprints.length > 3) this.savedBlueprints.shift();
    this.dailyScores.push({
      user: 'u/You',
      parts: bb.parts.length,
      total: bb.metrics.total,
    });
    this.savePersistentState();
  }

  recordApocalypseOutcome(survived, anyDestroyed) {
    if (survived) {
      this.cycleCount += 1;
      this.unlockedVeteran = true;
    }
    if (anyDestroyed && this.savedBlueprints.length > 0) {
      this.savedBlueprints.pop();
    }
    this.savePersistentState();
  }

  initThree() {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090d16);
    this.scene.fog = new THREE.FogExp2(0x090d16, 0.022);

    this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 120);
    this.camera.position.set(0, 16, 13.5);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI / 2.2;
    this.controls.minDistance = 7;
    this.controls.maxDistance = 30;

    this.scene.add(new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.9));

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.3);
    dirLight.position.set(10, 18, 12);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    const d = 14;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    this.scene.add(dirLight);

    const accent = new THREE.PointLight(0xff4500, 1.1, 28);
    accent.position.set(-8, 6, -6);
    this.scene.add(accent);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 70),
      new THREE.MeshStandardMaterial({ color: 0x060910, roughness: 0.95 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.25;
    floor.receiveShadow = true;
    this.scene.add(floor);

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.clock = new THREE.Clock();

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  startNewCycleRun() {
    this.calendarDay = 1;
    this.inventory = {
      parts: { spring: 0, fan: 0, conveyor: 0, ramp: 0, magnet: 0, gear: 0, switch: 0 },
      chemicals: { volt9: 0, cryogel: 0, pyrofluid: 0, flexium: 0, aerogel: 0, catalyst7: 0 },
      mixes: {},
    };
    this.flaskSlots = [null, null];
    this.mazeLevel.init(this.getActiveSeed());
    this.switchStage('maze');
  }

  switchStage(nextStage) {
    this.stage = nextStage;
    this.mazeLevel.group.visible = nextStage === 'maze';
    this.machineLevel.group.visible = nextStage === 'machine';
    this.apocalypseLevel.group.visible = nextStage === 'apocalypse';

    document.querySelectorAll('.stage-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.stage === nextStage);
    });

    if (nextStage === 'maze') {
      this.calendarDay = 1;
      this.camera.position.set(0, 17, 13.5);
      this.controls.target.set(0, 0, 0);
    } else if (nextStage === 'machine') {
      this.calendarDay = 2;
      this.ensureStarterKit();
      this.machineLevel.init(this.machineLevel.challengeIdx, this.machineLevel.placed.length > 0);
      this.camera.position.set(0, 14.5, 13);
      this.controls.target.set(0, 0.5, 0);
    } else if (nextStage === 'apocalypse') {
      this.calendarDay = 4;
      this.ensureStarterKit();
      const evIdx = (this.cycleCount - 1) % APOCALYPSE_EVENTS.length;
      this.apocalypseLevel.init(evIdx);
      this.camera.position.set(0, 16, 14.5);
      this.controls.target.set(0, 0, 0.5);
    }

    this.updateCalendarBanner();
    this.renderHUD();
  }

  updateCalendarBanner() {
    const dayLabels = {
      1: 'Day 1 / 4 (Explore Maze)',
      2: 'Day 2 / 4 (Build Machines)',
      3: 'Day 3 / 4 (Prepare Defenses)',
      4: 'Day 4 / 4 (APOCALYPSE)',
    };
    document.getElementById('cycle-day-text').textContent = `${dayLabels[this.calendarDay]} • Cycle #${this.cycleCount}`;

    const evIdx = this.stage === 'apocalypse' ? this.apocalypseLevel.eventIdx : (this.cycleCount - 1) % APOCALYPSE_EVENTS.length;
    const ev = APOCALYPSE_EVENTS[evIdx];
    document.getElementById('forecast-icon').textContent = ev.icon;
    document.getElementById('forecast-text').innerHTML = `<strong>DAY 4 FORECAST (${ev.name}):</strong> ${ev.banner}`;
  }

  bindUI() {
    document.querySelectorAll('.stage-pill').forEach((btn) => {
      btn.addEventListener('click', () => this.switchStage(btn.dataset.stage));
    });

    document.getElementById('btn-blackbox').addEventListener('click', () => this.showBlackBoxModal());

    document.getElementById('btn-seed-toggle').addEventListener('click', () => {
      if (this.seedMode === 'daily') {
        this.seedMode = 'practice';
        this.practiceCount += 1;
        document.getElementById('seed-label').textContent = `Practice #${this.practiceCount}`;
      } else {
        this.seedMode = 'daily';
        document.getElementById('seed-label').textContent = 'Daily Seed';
      }
      this.startNewCycleRun();
      this.toast(`Loaded ${this.seedMode === 'daily' ? "Today's Daily Seed" : 'Practice Seed'}!`);
    });

    document.getElementById('btn-mute').addEventListener('click', (e) => {
      sfx.muted = !sfx.muted;
      e.currentTarget.textContent = sfx.muted ? '🔇' : '🔊';
    });

    document.getElementById('btn-help').addEventListener('click', () => this.showHelpModal());
    document.getElementById('btn-fast-forward').addEventListener('click', () => this.switchStage('apocalypse'));

    document.getElementById('modal-close').addEventListener('click', () => this.closeModal());
    document.getElementById('modal-overlay').addEventListener('click', (e) => {
      if (e.target.id === 'modal-overlay') this.closeModal();
    });
  }

  bindInput() {
    window.addEventListener('keydown', (e) => {
      if (this.stage === 'maze') {
        this.mazeLevel.setKey(e.key, true);
      }
      if (!document.getElementById('modal-overlay').classList.contains('hidden')) return;
      if (this.stage === 'machine') {
        if (e.key === 'r' || e.key === 'R') this.machineLevel.rotateSelectedOrTool();
        if (e.key === 'q' || e.key === 'Q') this.machineLevel.adjustElevation(-0.8);
        if (e.key === 'e' || e.key === 'E') this.machineLevel.adjustElevation(0.8);
        if (e.key === ' ') {
          e.preventDefault();
          this.machineLevel.runSimulation();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (this.stage === 'maze') {
        this.mazeLevel.setKey(e.key, false);
      }
    });

    let pointerDownPos = { x: 0, y: 0 };
    this.canvas.addEventListener('pointerdown', (e) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('pointerup', (e) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return;

      const rect = this.canvas.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);

      const activeGroup =
        this.stage === 'maze'
          ? this.mazeLevel.group
          : this.stage === 'machine'
          ? this.machineLevel.group
          : this.apocalypseLevel.group;

      const hits = this.raycaster.intersectObjects(activeGroup.children, true);
      if (this.stage === 'maze') {
        for (const hit of hits) {
          let obj = hit.object;
          while (obj && !obj.userData.grid) obj = obj.parent;
          if (obj?.userData.grid) {
            this.mazeLevel.onTileClick(obj.userData.grid.x, obj.userData.grid.z, obj.userData.grid.worldPos);
            break;
          }
        }
      } else if (this.stage === 'machine') {
        let hitPartUid = null;
        let hitTile = null;
        for (const hit of hits) {
          let obj = hit.object;
          while (obj && !obj.userData.partUid && !obj.userData.arenaTile) obj = obj.parent;
          if (obj?.userData.partUid && !hitPartUid) hitPartUid = obj.userData.partUid;
          if (obj?.userData.arenaTile && !hitTile) hitTile = obj.userData.arenaTile;
        }
        if (hitPartUid || hitTile) {
          this.machineLevel.onArenaClick(hitTile?.x, hitTile?.z, hitPartUid, e.button === 2);
        }
      } else if (this.stage === 'apocalypse') {
        for (const hit of hits) {
          let obj = hit.object;
          while (obj && !obj.userData.apocTile) obj = obj.parent;
          if (obj?.userData.apocTile) {
            this.apocalypseLevel.onTileClick(obj.userData.apocTile.x, obj.userData.apocTile.z);
            break;
          }
        }
      }
    });
  }

  renderHUD() {
    const eyebrow = document.getElementById('level-eyebrow');
    const title = document.getElementById('level-title');
    const desc = document.getElementById('level-desc');
    const statsBox = document.getElementById('stats-box');
    const rightPanel = document.getElementById('right-panel-content');
    const hints = document.getElementById('control-hints');
    const actions = document.getElementById('primary-actions');

    const totalItems = this.getTotalInventoryCount();
    const capPct = Math.min(100, (totalItems / INVENTORY_CAPACITY) * 100);

    if (this.stage === 'maze') {
      eyebrow.textContent = 'DAY 1 • PHYSICS LAB EXPLORATION';
      title.textContent = 'Scavenge & Unlock Rooms';
      desc.textContent =
        'Push the steel crate onto the amber Plate, use Volt-9 on the red Door terminal, and flip the cyan Bridge Winch!';
      statsBox.innerHTML = `
        <div class="stat-card" style="grid-column: span 2;">
          <div class="stat-label">🎒 Bag Capacity (${totalItems} / ${INVENTORY_CAPACITY} slots)</div>
          <div class="progress-track"><div class="progress-fill" style="width:${capPct}%"></div></div>
        </div>
      `;
      hints.textContent = 'Move: WASD / Arrows or Click floor • Push Crate physically • Reach green Airlock';
      actions.innerHTML = `
        <button class="btn-secondary" id="act-reset-maze">↺ Reset Lab</button>
        <button class="btn-primary" id="act-go-l2">Enter Level 2: Machine Arena →</button>
      `;
      document.getElementById('act-reset-maze').onclick = () => this.startNewCycleRun();
      document.getElementById('act-go-l2').onclick = () => this.switchStage('machine');

      rightPanel.innerHTML = this.buildAlchemyHTML() + this.buildLabChecklistHTML();
      this.bindAlchemyHandlers();
    } else if (this.stage === 'machine') {
      const ch = this.machineLevel.getChallenge();
      eyebrow.textContent = 'DAY 2 • 3D RAPIER MACHINE ARENA';
      title.textContent = ch.title;
      desc.textContent = ch.desc;
      statsBox.innerHTML = `
        <div class="stat-card">
          <div class="stat-label">Parts (Par ≤${ch.parComponents})</div>
          <div class="stat-value">${this.machineLevel.placed.length}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Dir / Height</div>
          <div class="stat-value">${DIRS[this.machineLevel.rotateDir].name} • Y:${this.machineLevel.placeHeight}</div>
        </div>
      `;
      hints.textContent = 'Click tile to place • R: Rotate • Q/E: Height • Right-Click: Remove • Space: PLAY';
      actions.innerHTML = `
        <button class="btn-secondary" id="act-rot">↻ (${DIRS[this.machineLevel.rotateDir].name})</button>
        <button class="btn-secondary" id="act-h-down">Q −H</button>
        <button class="btn-secondary" id="act-h-up">E +H</button>
        <button class="btn-secondary ${this.machineLevel.selectedTool.mode === 'wire' ? 'selected' : ''}" id="act-wire">🔌 Wire</button>
        <button class="btn-secondary" id="act-erase">🧹 Remove</button>
        <button class="btn-secondary" id="act-stop">↺ Reset</button>
        <button class="btn-primary" id="act-play">▶ PLAY PHYSICS</button>
      `;
      document.getElementById('act-rot').onclick = () => this.machineLevel.rotateSelectedOrTool();
      document.getElementById('act-h-down').onclick = () => this.machineLevel.adjustElevation(-0.8);
      document.getElementById('act-h-up').onclick = () => this.machineLevel.adjustElevation(0.8);
      document.getElementById('act-wire').onclick = () => {
        this.machineLevel.selectedTool = { mode: 'wire', id: null };
        this.machineLevel.wireStartUid = null;
        this.toast('Click a Relay Switch, then click a target mechanism to wire!');
        this.renderHUD();
      };
      document.getElementById('act-erase').onclick = () => {
        this.machineLevel.selectedTool = { mode: 'erase', id: null };
        this.renderHUD();
      };
      document.getElementById('act-stop').onclick = () => this.machineLevel.stopSimulation();
      document.getElementById('act-play').onclick = () => this.machineLevel.runSimulation();

      rightPanel.innerHTML =
        this.buildChallengeSwitcherHTML() +
        this.buildParameterInspectorHTML() +
        this.buildAlchemyHTML() +
        this.buildLeaderboardHTML();
      this.bindChallengeSwitcherHandlers();
      this.bindParameterInspectorHandlers();
      this.bindAlchemyHandlers();
    } else if (this.stage === 'apocalypse') {
      const ev = this.apocalypseLevel.getEvent();
      eyebrow.textContent = `DAY 4 • ${ev.name.toUpperCase()}`;
      title.textContent = `${ev.icon} ${ev.name}`;
      desc.textContent = ev.banner;
      const timeLeft = Math.max(0, Math.ceil(this.apocalypseLevel.waveDuration - this.apocalypseLevel.waveTime));
      statsBox.innerHTML = `
        <div class="stat-card">
          <div class="stat-label">🛡️ Bunker HP</div>
          <div class="stat-value">${this.apocalypseLevel.bunkerHP} / ${this.apocalypseLevel.maxBunkerHP}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">⏱️ Survive Timer</div>
          <div class="stat-value">${this.apocalypseLevel.waveActive ? `${timeLeft}s` : 'READY'}</div>
        </div>
      `;
      hints.textContent = 'Select Emergency Chemical Drop on right & click courtyard • Saved Black Box machines auto-deployed!';
      actions.innerHTML = `
        <button class="btn-secondary" id="act-back-l2">← Back to Machine Arena</button>
        <button class="btn-danger" id="act-apoc-go" ${
          this.apocalypseLevel.waveActive || this.apocalypseLevel.gameOver ? 'disabled' : ''
        }>${this.apocalypseLevel.waveActive ? '⚔️ SURVIVING WAVE...' : '🚨 START APOCALYPSE WAVE'}</button>
      `;
      document.getElementById('act-back-l2').onclick = () => this.switchStage('machine');
      document.getElementById('act-apoc-go').onclick = () => this.apocalypseLevel.startSurvivalWave();

      rightPanel.innerHTML = this.buildApocalypseRightHTML();
      this.bindApocalypseHandlers();
    }

    this.renderInventoryPalettes();
  }

  renderInventoryPalettes() {
    const partsEl = document.getElementById('parts-palette');
    const vialsEl = document.getElementById('vials-palette');

    document.getElementById('parts-count-badge').textContent = `${this.getTotalInventoryCount()} / ${INVENTORY_CAPACITY}`;

    partsEl.innerHTML = Object.values(PARTS)
      .map((p) => {
        const qty = this.inventory.parts[p.id] || 0;
        const selected =
          this.stage !== 'maze' &&
          this.machineLevel.selectedTool.mode === 'part' &&
          this.machineLevel.selectedTool.id === p.id;
        return `
          <div class="item-chip ${selected ? 'selected' : ''} ${qty === 0 ? 'disabled' : ''}" data-part="${p.id}">
            <div class="item-chip-left">
              <span class="item-icon">${p.icon}</span>
              <div>
                <div class="item-name">${p.name} ${p.rare ? '⭐' : ''}</div>
                <div class="item-sub">${this.stage === 'apocalypse' ? p.apocDesc : p.shortDesc}</div>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:4px;">
              ${this.stage === 'maze' && qty > 0 ? `<button class="btn-drop" data-drop-part="${p.id}" title="Drop 1">−</button>` : ''}
              <span class="item-qty">×${qty}</span>
            </div>
          </div>
        `;
      })
      .join('');

    partsEl.querySelectorAll('[data-part]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.dataset.dropPart) return;
        if (this.stage === 'maze') return;
        this.machineLevel.selectedTool = { mode: 'part', id: el.dataset.part };
        this.renderHUD();
      });
    });

    partsEl.querySelectorAll('[data-drop-part]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.dropOneItem('part', btn.dataset.dropPart);
      });
    });

    const chemCount = Object.values(this.inventory.chemicals).reduce((a, b) => a + b, 0);
    const mixCount = Object.values(this.inventory.mixes).reduce((a, b) => a + b, 0);
    document.getElementById('vials-count-badge').textContent = `${chemCount} raw • ${mixCount} mixes`;

    let html = Object.values(CHEMICALS)
      .map((c) => {
        const qty = this.inventory.chemicals[c.id] || 0;
        const selected =
          this.stage === 'machine' &&
          this.machineLevel.selectedTool.mode === 'chem' &&
          this.machineLevel.selectedTool.id === c.id;
        return `
          <div class="item-chip ${selected ? 'selected' : ''} ${qty === 0 ? 'disabled' : ''}" data-chem="${c.id}">
            <div class="item-chip-left">
              <span class="item-icon">${c.icon}</span>
              <div>
                <div class="item-name">${c.name} ${c.rare ? '⭐' : ''}</div>
                <div class="item-sub">${c.desc}</div>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:4px;">
              ${this.stage === 'maze' && qty > 0 ? `<button class="btn-drop" data-drop-chem="${c.id}" title="Drop 1">−</button>` : ''}
              <span class="item-qty">×${qty}</span>
            </div>
          </div>
        `;
      })
      .join('');

    const mixEntries = Object.entries(this.inventory.mixes).filter(([, q]) => q > 0);
    if (mixEntries.length > 0) {
      html += `<div class="section-head" style="margin-top:8px;"><span>⚗️ Mixed Compounds (Attach in L2)</span></div>`;
      html += mixEntries
        .map(([key, qty]) => {
          const [a, b] = key.split('+');
          const m = resolveMixture(a, b);
          const selected =
            this.stage === 'machine' &&
            this.machineLevel.selectedTool.mode === 'chem' &&
            this.machineLevel.selectedTool.id === key;
          return `
            <div class="item-chip ${selected ? 'selected' : ''}" data-mix="${key}">
              <div class="item-chip-left">
                <span class="item-icon">${m.icon}</span>
                <div>
                  <div class="item-name">${m.name}</div>
                  <div class="item-sub">${m.desc}</div>
                </div>
              </div>
              <span class="item-qty">×${qty}</span>
            </div>
          `;
        })
        .join('');
    }

    vialsEl.innerHTML = html;

    vialsEl.querySelectorAll('[data-chem]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.dataset.dropChem) return;
        const cid = el.dataset.chem;
        if ((this.inventory.chemicals[cid] || 0) <= 0) return;
        if (this.stage === 'machine') {
          // Select directly to attach OR queue in flask if user clicks Alchemy
          this.machineLevel.selectedTool = { mode: 'chem', id: cid };
          this.addChemToFlask(cid);
        } else {
          this.addChemToFlask(cid);
        }
      });
    });

    vialsEl.querySelectorAll('[data-drop-chem]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.dropOneItem('chem', btn.dataset.dropChem);
      });
    });

    vialsEl.querySelectorAll('[data-mix]').forEach((el) => {
      el.addEventListener('click', () => {
        if (this.stage !== 'machine') {
          this.toast('Enter Machine Arena (Level 2) to attach this compound to a mechanism!');
          return;
        }
        this.machineLevel.selectedTool = { mode: 'chem', id: el.dataset.mix };
        this.toast('Click a placed 3D component to attach this compound!');
        this.renderHUD();
      });
    });
  }

  addChemToFlask(cid) {
    const queued = this.flaskSlots.filter((s) => s === cid).length;
    if ((this.inventory.chemicals[cid] || 0) <= queued) {
      this.renderHUD();
      return;
    }
    if (!this.flaskSlots[0]) this.flaskSlots[0] = cid;
    else if (!this.flaskSlots[1]) this.flaskSlots[1] = cid;
    else this.flaskSlots = [this.flaskSlots[1], cid];
    sfx.place();
    this.renderHUD();
  }

  buildChallengeSwitcherHTML() {
    return `
      <div class="card-box">
        <div class="card-title"><span>🎯 Arena Challenge</span></div>
        <select id="sel-challenge" class="hud-select">
          ${CHALLENGES.map((c, idx) => `<option value="${idx}" ${idx === this.machineLevel.challengeIdx ? 'selected' : ''}>${c.title}</option>`).join('')}
        </select>
        <div style="font-size:11px;color:#94a3b8;line-height:1.4;">💡 ${this.machineLevel.getChallenge().hint}</div>
      </div>
    `;
  }

  bindChallengeSwitcherHandlers() {
    const sel = document.getElementById('sel-challenge');
    if (sel) {
      sel.onchange = () => {
        this.machineLevel.init(Number(sel.value), false);
        this.renderHUD();
      };
    }
  }

  buildParameterInspectorHTML() {
    const p = this.machineLevel.placed.find((item) => item.uid === this.machineLevel.selectedPartUid);
    if (!p) {
      return `
        <div class="card-box">
          <div class="card-title"><span>🎛️ Component Inspector</span></div>
          <div style="font-size:11px;color:#94a3b8;">Click any placed 3D mechanism to tune speed, spring tension, gear ratio, magnet polarity, or elevation.</div>
        </div>
      `;
    }
    const def = PARTS[p.partId];
    const val = p.param[def.paramKey];
    const inf = p.infusionId ? this.machineLevel.getInfusionVisual(p.infusionId) : null;
    return `
      <div class="card-box">
        <div class="card-title">
          <span>${def.icon} ${def.name}</span>
          <span style="font-size:10px;color:#38bdf8;">Y:${p.y} • ${DIRS[p.dir].name}</span>
        </div>
        <label style="font-size:11px;color:#cbd5e1;">${def.paramLabel}: <strong>${val}</strong></label>
        <input type="range" id="param-slider" class="param-slider" min="${def.min}" max="${def.max}" step="${def.step}" value="${val}" />
        <div style="font-size:11px;color:#c084fc;">Chemical: ${inf ? `${inf.icon} ${inf.name}` : 'None (Click chem + part)'}</div>
      </div>
    `;
  }

  bindParameterInspectorHandlers() {
    const slider = document.getElementById('param-slider');
    if (slider) {
      slider.oninput = () => {
        const p = this.machineLevel.placed.find((item) => item.uid === this.machineLevel.selectedPartUid);
        if (!p) return;
        const def = PARTS[p.partId];
        p.param[def.paramKey] = Number(slider.value);
        this.machineLevel.rebuildPlacedMeshes();
        this.renderHUD();
      };
    }
  }

  buildAlchemyHTML() {
    const s0 = this.flaskSlots[0] ? CHEMICALS[this.flaskSlots[0]] : null;
    const s1 = this.flaskSlots[1] ? CHEMICALS[this.flaskSlots[1]] : null;
    const preview = s0 && s1 ? resolveMixture(s0.id, s1.id) : null;

    return `
      <div class="card-box">
        <div class="card-title">
          <span>⚗️ Chemical Mixer</span>
          <span style="font-size:10px;color:#94a3b8;">Mix 2 substances</span>
        </div>
        <div class="alchemy-slots">
          <div class="flask-slot ${s0 ? 'filled' : ''}" id="flask-0">
            ${s0 ? `<span>${s0.icon}</span><small>${s0.name}</small>` : '<span>Slot 1</span>'}
          </div>
          <span style="font-weight:800;color:#94a3b8;">+</span>
          <div class="flask-slot ${s1 ? 'filled' : ''}" id="flask-1">
            ${s1 ? `<span>${s1.icon}</span><small>${s1.name}</small>` : '<span>Slot 2</span>'}
          </div>
        </div>
        ${
          preview
            ? `<div style="font-size:11px;color:#e2e8f0;background:rgba(192,132,252,0.12);padding:7px;border-radius:8px;">
                <strong>${preview.icon} ${preview.name}:</strong> ${preview.desc}
               </div>`
            : `<div style="font-size:11px;color:#94a3b8;">Click 2 chemicals in your inventory to combine properties.</div>`
        }
        <button class="btn-primary" id="btn-brew-now" ${preview ? '' : 'disabled'}>🧪 Synthesize Mixture</button>
      </div>
    `;
  }

  bindAlchemyHandlers() {
    const f0 = document.getElementById('flask-0');
    const f1 = document.getElementById('flask-1');
    const brewBtn = document.getElementById('btn-brew-now');
    if (f0) f0.onclick = () => { this.flaskSlots[0] = null; this.renderHUD(); };
    if (f1) f1.onclick = () => { this.flaskSlots[1] = null; this.renderHUD(); };
    if (brewBtn) {
      brewBtn.onclick = () => {
        const [a, b] = this.flaskSlots;
        if (!a || !b) return;
        this.inventory.chemicals[a] -= 1;
        this.inventory.chemicals[b] -= 1;
        const key = getMixKey(a, b);
        this.inventory.mixes[key] = (this.inventory.mixes[key] || 0) + 1;
        this.flaskSlots = [null, null];
        sfx.brew();
        this.toast(`⚗️ Synthesized ${resolveMixture(a, b).name}!`);
        this.renderHUD();
      };
    }
  }

  buildLabChecklistHTML() {
    const m = this.mazeLevel;
    return `
      <div class="card-box">
        <div class="card-title"><span>🧩 Lab Facility Puzzles</span></div>
        <div style="font-size:11px;line-height:1.65;color:#cbd5e1;">
          ${m.gateOpened ? '✅' : '⬜'} Push Steel Crate onto Amber Plate<br/>
          ${m.doorUnlocked ? '✅' : '⬜'} Power Red Door Terminal with Volt-9<br/>
          ${m.bridgeExtended ? '✅' : '⬜'} Activate Cyan Bridge Winch<br/>
          🚪 Reach Green Airlock (South-East) to extract
        </div>
      </div>
    `;
  }

  buildLeaderboardHTML() {
    const rows = [
      { user: 'u/MinimalistSnoo', parts: 3, total: 362 },
      { user: 'u/ChemAlchemist', parts: 5, total: 354 },
      { user: 'u/MadEngineer', parts: 7, total: 316 },
      ...this.dailyScores.slice(-2),
    ].sort((a, b) => b.total - a.total);

    return `
      <div class="card-box">
        <div class="card-title">
          <span>🏆 Reddit Machine Duel</span>
          <button class="btn-mini" id="btn-open-bb-inline">📦 Black Box</button>
        </div>
        ${rows
          .slice(0, 5)
          .map(
            (r, i) => `
            <div class="lb-row ${r.user === 'u/You' ? 'you' : ''}">
              <span>#${i + 1} ${r.user}</span>
              <span>${r.parts}p • ${r.total} pts</span>
            </div>`
          )
          .join('')}
      </div>
    `;
  }

  buildApocalypseRightHTML() {
    const cd = Math.ceil(this.apocalypseLevel.emergencyCooldown);
    const em = this.apocalypseLevel.emergencyMode;
    return `
      <div class="card-box">
        <div class="card-title"><span>🌋 Select Apocalypse Event</span></div>
        <select id="sel-apoc-event" class="hud-select" ${this.apocalypseLevel.waveActive ? 'disabled' : ''}>
          ${APOCALYPSE_EVENTS.map((ev, i) => `<option value="${i}" ${i === this.apocalypseLevel.eventIdx ? 'selected' : ''}>${ev.icon} ${ev.name}</option>`).join('')}
        </select>
      </div>
      <div class="card-box">
        <div class="card-title">
          <span>☄️ Emergency Chemical Drops</span>
          <span style="font-size:10px;color:#fbbf24;">${cd > 0 ? `${cd}s` : 'READY'}</span>
        </div>
        <button class="btn-secondary ${em === 'pyrofluid' ? 'selected' : ''}" data-em="pyrofluid" ${cd > 0 ? 'disabled' : ''}>
          🔥 Pyrofluid Blast (Thaws &amp; 3 DMG)
        </button>
        <button class="btn-secondary ${em === 'cryogel' ? 'selected' : ''}" data-em="cryogel" ${cd > 0 ? 'disabled' : ''}>
          ❄️ Cryogel Surge (Freezes 3s)
        </button>
        <button class="btn-secondary ${em === 'volt9' ? 'selected' : ''}" data-em="volt9" ${cd > 0 ? 'disabled' : ''}>
          ⚡ Volt-9 Arc (Strips Armor + 2 DMG)
        </button>
      </div>
      <div class="card-box">
        <div class="card-title"><span>🏭 Retained Bunker Garage</span></div>
        <div style="font-size:11px;color:#cbd5e1;line-height:1.5;">
          Cycle: <strong>#${this.cycleCount}</strong> ${this.unlockedVeteran ? '⭐ Veteran' : ''}<br/>
          Deployed Machines: <strong>${this.apocalypseLevel.deployed.length} parts</strong><br/>
          Threats Stopped: <strong>${this.apocalypseLevel.eliminated}</strong>
        </div>
      </div>
    `;
  }

  bindApocalypseHandlers() {
    const sel = document.getElementById('sel-apoc-event');
    if (sel) {
      sel.onchange = () => {
        this.apocalypseLevel.init(Number(sel.value));
        this.updateCalendarBanner();
        this.renderHUD();
      };
    }
    document.querySelectorAll('[data-em]').forEach((btn) => {
      btn.onclick = () => {
        this.apocalypseLevel.emergencyMode = btn.dataset.em;
        this.toast(`Click anywhere on the 3D courtyard to deploy ${CHEMICALS[btn.dataset.em].name}!`);
        this.renderHUD();
      };
    });
    const bbInline = document.getElementById('btn-open-bb-inline');
    if (bbInline) bbInline.onclick = () => this.showBlackBoxModal();
  }

  showMazeCompleteModal() {
    this.openModal(`
      <h2>🚪 Lab Extraction Complete!</h2>
      <p style="font-size:13px;color:#cbd5e1;margin:8px 0 14px;">
        You navigated the physics lab with <strong>${this.getTotalInventoryCount()} / ${INVENTORY_CAPACITY}</strong> strategic items. Now enter <strong>Day 2: The Machine Arena</strong>!
      </p>
      <button class="btn-primary" id="modal-go-l2" style="width:100%;">⚙️ Enter Machine Arena →</button>
    `);
    document.getElementById('modal-go-l2').onclick = () => {
      this.closeModal();
      this.switchStage('machine');
    };
  }

  showMachineWinModal(bb) {
    const code = encodeBlackBoxCode(bb);
    const shareText = [
      `⚙️ DOOMSDAY CONTRAPTION 3D (${this.getActiveSeed()})`,
      `🏆 ${bb.title}`,
      `📊 Efficiency: ${bb.metrics.efficiency} | Reliability: ${bb.metrics.reliability} | Creativity: ${bb.metrics.creativity} | Conservation: ${bb.metrics.conservation}`,
      `📦 Black Box Ready for Day-4 Apocalypse!`,
    ].join('\n');

    this.openModal(`
      <h2>🏆 Challenge Solved &amp; Recorded in Black Box!</h2>
      <div class="bb-metrics">
        <div><strong>${bb.metrics.efficiency}</strong><br/>Efficiency</div>
        <div><strong>${bb.metrics.reliability}</strong><br/>Reliability</div>
        <div><strong>${bb.metrics.creativity}</strong><br/>Creativity</div>
        <div><strong>${bb.metrics.conservation}</strong><br/>Conserve</div>
      </div>
      <div class="share-box">${shareText}</div>
      <div style="display:flex;gap:8px;margin-bottom:8px;">
        <button class="btn-secondary" id="bb-copy-card" style="flex:1;">📋 Copy Reddit Card</button>
        <button class="btn-secondary" id="bb-copy-code" style="flex:1;">📦 Copy Black Box Code</button>
      </div>
      <button class="btn-danger" id="bb-go-apoc" style="width:100%;">☢️ Advance to Day-4 Apocalypse →</button>
    `);

    document.getElementById('bb-copy-card').onclick = () => {
      navigator.clipboard?.writeText(shareText).catch(() => {});
      this.toast('Copied Reddit scorecard!');
    };
    document.getElementById('bb-copy-code').onclick = () => {
      navigator.clipboard?.writeText(code).catch(() => {});
      this.toast('Copied Black Box share code!');
    };
    document.getElementById('bb-go-apoc').onclick = () => {
      this.closeModal();
      this.switchStage('apocalypse');
    };
  }

  showBlackBoxModal() {
    const listHTML = this.blackBoxes
      .slice(0, 6)
      .map(
        (bb, idx) => `
        <div class="bb-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:13px;">${bb.title}</strong>
            <span style="font-size:11px;color:#38bdf8;">${bb.author} • ${bb.metrics.total} pts</span>
          </div>
          <div class="bb-metrics">
            <div>Eff: ${bb.metrics.efficiency}</div>
            <div>Rel: ${bb.metrics.reliability}</div>
            <div>Cre: ${bb.metrics.creativity}</div>
            <div>Con: ${bb.metrics.conservation}</div>
          </div>
          <div style="display:flex;gap:6px;">
            <button class="btn-secondary" data-bb-watch="${idx}" style="flex:1;font-size:11px;">🎬 Watch</button>
            <button class="btn-primary" data-bb-edit="${idx}" style="flex:1;font-size:11px;">🔧 Load &amp; Optimize</button>
            <button class="btn-danger" data-bb-apoc="${idx}" style="flex:1;font-size:11px;">☢️ Use in Apocalypse</button>
          </div>
        </div>
      `
      )
      .join('');

    this.openModal(`
      <h2>📦 The Black Box Archive</h2>
      <p style="font-size:12px;color:#94a3b8;margin:6px 0 12px;">
        Inspect community &amp; personal contraptions, watch their physics recording, optimize them with fewer parts, or repurpose them for Apocalypse survival!
      </p>
      ${listHTML}
      <div class="card-box" style="margin-top:10px;">
        <div class="card-title">📥 Import Shared Black Box Code</div>
        <textarea id="bb-import-input" rows="2" placeholder="Paste Black Box code from Reddit comments..." style="width:100%;background:#0a0d14;color:#fff;border:1px solid #334155;border-radius:8px;padding:6px;font-size:11px;"></textarea>
        <button class="btn-secondary" id="bb-import-btn">Load Imported Black Box</button>
      </div>
    `);

    document.querySelectorAll('[data-bb-watch]').forEach((btn) => {
      btn.onclick = () => {
        const bb = this.blackBoxes[Number(btn.dataset.bbWatch)];
        this.closeModal();
        this.switchStage('machine');
        this.machineLevel.playBlackBoxTrajectory(bb);
      };
    });
    document.querySelectorAll('[data-bb-edit]').forEach((btn) => {
      btn.onclick = () => {
        const bb = this.blackBoxes[Number(btn.dataset.bbEdit)];
        this.closeModal();
        this.switchStage('machine');
        this.machineLevel.loadBlackBoxIntoEditor(bb);
      };
    });
    document.querySelectorAll('[data-bb-apoc]').forEach((btn) => {
      btn.onclick = () => {
        const bb = this.blackBoxes[Number(btn.dataset.bbApoc)];
        this.savedBlueprints = [bb];
        this.closeModal();
        this.switchStage('apocalypse');
      };
    });
    document.getElementById('bb-import-btn').onclick = () => {
      try {
        const raw = document.getElementById('bb-import-input').value;
        const parsed = decodeBlackBoxCode(raw);
        this.blackBoxes.unshift(parsed);
        this.closeModal();
        this.switchStage('machine');
        this.machineLevel.loadBlackBoxIntoEditor(parsed);
      } catch {
        this.toast('Invalid Black Box code!');
      }
    };
  }

  showApocalypseResultModal(survived, kills, hpLeft, retained, destroyed) {
    const ev = this.apocalypseLevel.getEvent();
    const shareText = [
      `☢️ DOOMSDAY CONTRAPTION 3D — ${ev.name.toUpperCase()}`,
      survived ? `🛡️ SURVIVED! Bunker HP: ${hpLeft}/5 • Cycle #${this.cycleCount}` : `💀 BUNKER OVERRUN!`,
      `🔧 Retained Parts: ${retained} | Destroyed: ${destroyed} | Threats Stopped: ${kills}`,
    ].join('\n');

    this.openModal(`
      <h2>${survived ? `🛡️ SURVIVED ${ev.name.toUpperCase()}!` : '💀 BUNKER BREACHED!'}</h2>
      <p style="font-size:13px;color:#cbd5e1;margin:8px 0;">
        ${
          survived
            ? `Your machines held off ${kills} threats! ${retained} contraption parts survived into Cycle #${this.cycleCount}.`
            : `The ${ev.name} overwhelmed your defenses (${destroyed} parts destroyed). Return to the Lab to rebuild!`
        }
      </p>
      <div class="share-box">${shareText}</div>
      <div style="display:flex;gap:8px;">
        <button class="btn-secondary" id="apoc-copy" style="flex:1;">📋 Copy Share Card</button>
        <button class="btn-primary" id="apoc-next" style="flex:1;">🔁 Start Next Survival Cycle</button>
      </div>
    `);

    document.getElementById('apoc-copy').onclick = () => {
      navigator.clipboard?.writeText(shareText).catch(() => {});
      this.toast('Copied Apocalypse summary!');
    };
    document.getElementById('apoc-next').onclick = () => {
      this.closeModal();
      this.startNewCycleRun();
    };
  }

  showHelpModal() {
    this.openModal(`
      <h2>🧪 Doomsday Contraption 3D — Guide</h2>
      <p style="font-size:13px;color:#cbd5e1;line-height:1.55;margin:10px 0;">
        <strong>Day 1 (Physics Lab Maze):</strong> Move with <code>WASD</code>/Arrows or click the floor. Push the steel crate onto the amber plate, unlock the red door with <strong>Volt-9</strong>, activate the bridge winch, and choose up to <strong>8 items</strong>.<br/><br/>
        <strong>Day 2 (Rapier3D Machine Arena):</strong> Build multi-height contraptions across 3 challenges! Tune spring tension, fan speed, magnet polarity, and gear ratios; draw electrical <strong>Wires</strong> from switches; attach any of the <strong>6 Chemicals</strong>; and hit <strong>PLAY PHYSICS</strong>.<br/><br/>
        <strong>The Black Box:</strong> Every solved machine records its blueprint &amp; physics path so Redditors can watch, optimize, or repurpose it.<br/><br/>
        <strong>Day 4 (Apocalypse Survival):</strong> Survive Zombie Invasions, The Great Flood, The Freeze, and Meteor Storms using your saved machines!
      </p>
      <button class="btn-primary" id="help-ok" style="width:100%;">Let’s Engineer!</button>
    `);
    document.getElementById('help-ok').onclick = () => this.closeModal();
  }

  openModal(html) {
    document.getElementById('modal-body').innerHTML = html;
    document.getElementById('modal-overlay').classList.remove('hidden');
  }

  closeModal() {
    document.getElementById('modal-overlay').classList.add('hidden');
  }

  toast(msg) {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => el.remove(), 2700);
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const dt = Math.min(0.033, this.clock.getDelta());
    const time = this.clock.elapsedTime;

    this.controls.update();
    this.particles.update(dt);

    if (this.stage === 'maze') this.mazeLevel.update(dt, time);
    else if (this.stage === 'machine') this.machineLevel.update(dt, time);
    else if (this.stage === 'apocalypse') this.apocalypseLevel.update(dt, time);

    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', async () => {
  await ensureRapier();
  new GameApp();
});
