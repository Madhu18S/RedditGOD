import * as THREE from 'three';
import { DIRS, PARTS, CHEMICALS, INVENTORY_CAPACITY, mulberry32, hashString } from './constants.js';
import { PhysicsWorld } from './physics.js';
import {
  TILE_SIZE,
  gridToWorld,
  createTileMesh,
  createWallMesh,
  createScientistMesh,
  createLootMesh,
  animateMachineMesh,
} from './meshes.js';
import { sfx } from './audio.js';

export class MazeLevel {
  constructor(app) {
    this.app = app;
    this.cols = 13;
    this.rows = 13;
    this.group = new THREE.Group();
    this.physics = null;
    this.keys = {};
    this.clickTarget = null;
    this.lootNodes = [];
    this.animated = [];
    this.gateOpened = false;
    this.doorUnlocked = false;
    this.bridgeExtended = false;
    this.extracted = false;
    this.metrics = null;
    this.solverPathMeshes = [];
    this.showSolverPath = false;
  }

  init(seedStr) {
    this.clear();
    this.seedStr = seedStr;
    this.rng = mulberry32(hashString('maze-hard-v2:' + seedStr));
    this.physics = new PhysicsWorld(-18);

    this.gateOpened = false;
    this.doorUnlocked = false;
    this.bridgeExtended = false;
    this.extracted = false;
    this.clickTarget = null;
    this.lootNodes = [];
    this.animated = [];
    this.showSolverPath = false;

    const best = this.generateHardestMaze(16);
    this.layout = best.grid;
    this.metrics = best.metrics;
    this.solutionPath = best.path;

    this.build3DAndPhysics();
  }

  generateHardestMaze(candidates = 16) {
    let best = null;
    for (let i = 0; i < candidates; i++) {
      const candidate = this.carveAndBraidCandidate();
      const evalRes = this.evaluateMazeWithSolvers(
        candidate.grid,
        candidate.initialDeadEnds,
        candidate.braidedCount
      );
      if (evalRes && (!best || evalRes.metrics.score > best.metrics.score)) {
        best = evalRes;
      }
    }
    return best;
  }

  carveAndBraidCandidate() {
    const grid = Array.from({ length: this.rows }, () => Array(this.cols).fill(1));
    const start = { x: 1, z: 1 };
    grid[start.z][start.x] = 0;

    // Carve with slight turn-bias + long winding branches
    const stack = [{ x: start.x, z: start.z, lastDir: -1 }];
    while (stack.length > 0) {
      const cur = stack[stack.length - 1];
      const options = [];
      for (let d = 0; d < 4; d++) {
        const nx = cur.x + DIRS[d].dx * 2;
        const nz = cur.z + DIRS[d].dz * 2;
        if (nx > 0 && nx < this.cols - 1 && nz > 0 && nz < this.rows - 1 && grid[nz][nx] === 1) {
          options.push({ nx, nz, mx: cur.x + DIRS[d].dx, mz: cur.z + DIRS[d].dz, d });
        }
      }
      if (options.length === 0) {
        stack.pop();
      } else {
        // Shuffle options, slightly favoring turns over straight lines to create deceptive branches
        options.sort((a, b) => {
          const wa = (a.d !== cur.lastDir ? 0.15 : 0) + this.rng();
          const wb = (b.d !== cur.lastDir ? 0.15 : 0) + this.rng();
          return wb - wa;
        });
        const pick = options[0];
        grid[pick.mz][pick.mx] = 0;
        grid[pick.nz][pick.nx] = 0;
        stack.push({ x: pick.nx, z: pick.nz, lastDir: pick.d });
      }
    }

    // Reserve small 2x2 puzzle bay near (1, 1)->(2, 1) for crate maneuvering & keep exit open
    grid[1][2] = 0;
    grid[2][2] = 0;
    grid[this.rows - 2][this.cols - 2] = 0;

    // Count initial dead ends (degree === 1)
    const deadEnds = [];
    for (let z = 1; z < this.rows - 1; z++) {
      for (let x = 1; x < this.cols - 1; x++) {
        if (grid[z][x] !== 0) continue;
        if ((x === 1 && z === 1) || (x === this.cols - 2 && z === this.rows - 2)) continue;
        if (this.countOpenNeighbors(grid, x, z) === 1) {
          deadEnds.push({ x, z });
        }
      }
    }

    // Braid ~25% of dead ends into adjacent corridors to break wall-following without creating trivial shortcuts
    let braidedCount = 0;
    for (const de of deadEnds) {
      if (this.rng() > 0.25) continue;
      const wallCandidates = [];
      for (const d of DIRS) {
        const wx = de.x + d.dx;
        const wz = de.z + d.dz;
        const beyondX = de.x + d.dx * 2;
        const beyondZ = de.z + d.dz * 2;
        if (
          beyondX > 0 &&
          beyondX < this.cols - 1 &&
          beyondZ > 0 &&
          beyondZ < this.rows - 1 &&
          grid[wz][wx] === 1 &&
          grid[beyondZ][beyondX] === 0
        ) {
          wallCandidates.push({ wx, wz });
        }
      }
      if (wallCandidates.length > 0) {
        const pick = wallCandidates[Math.floor(this.rng() * wallCandidates.length)];
        grid[pick.wz][pick.wx] = 0;
        braidedCount += 1;
      }
    }

    return { grid, initialDeadEnds: deadEnds.length, braidedCount };
  }

  countOpenNeighbors(grid, x, z) {
    let c = 0;
    for (const d of DIRS) {
      const nx = x + d.dx;
      const nz = z + d.dz;
      if (nx >= 0 && nx < this.cols && nz >= 0 && nz < this.rows && grid[nz][nx] === 0) c++;
    }
    return c;
  }

  evaluateMazeWithSolvers(grid, initialDeadEnds, braidedCount) {
    const start = { x: 1, z: 1 };
    const exit = { x: this.cols - 2, z: this.rows - 2 };

    // 1. BFS Solver for optimal Solution Path Length + path cells
    const key = (x, z) => `${x},${z}`;
    const queue = [start];
    const parent = new Map();
    const visitedBFS = new Set([key(start.x, start.z)]);
    let found = false;

    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur.x === exit.x && cur.z === exit.z) {
        found = true;
        break;
      }
      for (const d of DIRS) {
        const nx = cur.x + d.dx;
        const nz = cur.z + d.dz;
        const k = key(nx, nz);
        if (
          nx >= 0 &&
          nx < this.cols &&
          nz >= 0 &&
          nz < this.rows &&
          grid[nz][nx] === 0 &&
          !visitedBFS.has(k)
        ) {
          visitedBFS.add(k);
          parent.set(k, cur);
          queue.push({ x: nx, z: nz });
        }
      }
    }
    if (!found) return null;

    const path = [];
    let trace = exit;
    while (trace) {
      path.unshift(trace);
      trace = parent.get(key(trace.x, trace.z));
    }
    const solutionLength = path.length - 1;

    // 2. Decision Points (3-way or 4-way intersections along optimal solution path)
    let decisionPoints = 0;
    for (let i = 1; i < path.length - 1; i++) {
      if (this.countOpenNeighbors(grid, path[i].x, path[i].z) >= 3) {
        decisionPoints += 1;
      }
    }

    // 3. Dead-End Ratio (% of open cells that are dead ends)
    let totalOpen = 0;
    let currentDeadEnds = 0;
    for (let z = 1; z < this.rows - 1; z++) {
      for (let x = 1; x < this.cols - 1; x++) {
        if (grid[z][x] === 0) {
          totalOpen += 1;
          if (this.countOpenNeighbors(grid, x, z) === 1) currentDeadEnds += 1;
        }
      }
    }
    const deadEndRatio = totalOpen > 0 ? (currentDeadEnds / totalOpen) * 100 : 0;

    // 4. Braid Factor (% of initial dead ends turned into loops)
    const braidFactor = initialDeadEnds > 0 ? (braidedCount / initialDeadEnds) * 100 : 0;

    // 5. DFS Solver for Exploration-to-Solution Ratio (total cells visited vs BFS path length)
    const dfsStack = [start];
    const visitedDFS = new Set([key(start.x, start.z)]);
    let dfsSteps = 0;
    // Standard N/W/S/E priority tends to explore misleading branches first
    const dfsOrder = [DIRS[0], DIRS[3], DIRS[2], DIRS[1]];
    while (dfsStack.length > 0) {
      const cur = dfsStack.pop();
      dfsSteps += 1;
      if (cur.x === exit.x && cur.z === exit.z) break;
      for (const d of dfsOrder) {
        const nx = cur.x + d.dx;
        const nz = cur.z + d.dz;
        const k = key(nx, nz);
        if (
          nx >= 0 &&
          nx < this.cols &&
          nz >= 0 &&
          nz < this.rows &&
          grid[nz][nx] === 0 &&
          !visitedDFS.has(k)
        ) {
          visitedDFS.add(k);
          dfsStack.push({ x: nx, z: nz });
        }
      }
    }
    const explorationRatio = solutionLength > 0 ? dfsSteps / solutionLength : 1;

    const score = Math.round(
      solutionLength * 2.5 +
        decisionPoints * 9 +
        deadEndRatio * 1.1 +
        braidFactor * 0.7 +
        explorationRatio * 28
    );

    return {
      grid,
      path,
      metrics: {
        solutionLength,
        decisionPoints,
        deadEndRatio: Number(deadEndRatio.toFixed(1)),
        braidFactor: Number(braidFactor.toFixed(1)),
        explorationRatio: Number(explorationRatio.toFixed(2)),
        dfsVisited: dfsSteps,
        score,
      },
    };
  }

  build3DAndPhysics() {
    // Identify strategic cells along/off the BFS path for puzzles & caches!
    const midIdx = Math.floor(this.solutionPath.length * 0.48);
    const lateIdx = Math.max(midIdx + 2, this.solutionPath.length - 3);
    const doorCell = this.solutionPath[midIdx];
    const chasmCell = this.solutionPath[lateIdx];

    // Pick adjacent floor tiles for terminal & bridge winch before the obstacles
    const termCell = this.solutionPath[Math.max(1, midIdx - 1)];
    const winchCell = this.solutionPath[Math.max(1, lateIdx - 1)];

    // Find a dead-end or branch cell for the Heavy Gate bonus cache
    const gateCell = this.findBranchDoorCell(doorCell, chasmCell);

    this.solverPathMeshes = [];

    for (let z = 0; z < this.rows; z++) {
      for (let x = 0; x < this.cols; x++) {
        const isWall = this.layout[z][x] === 1;
        const isChasm = x === chasmCell.x && z === chasmCell.z;
        const isDoor = x === doorCell.x && z === doorCell.z;
        const isGate = gateCell && x === gateCell.x && z === gateCell.z;
        const pos = gridToWorld(x, z, this.cols, this.rows, 0);

        if (isChasm) {
          const pit = createTileMesh(0x020617, 0.06, 0x0ea5e9);
          pit.position.set(pos.x, -0.35, pos.z);
          this.group.add(pit);
          continue;
        }

        const isExit = x === this.cols - 2 && z === this.rows - 2;
        const tile = createTileMesh(
          isExit ? 0x14532d : (x + z) % 2 === 0 ? 0x1e293b : 0x172030,
          0.18
        );
        tile.position.copy(pos);
        tile.userData.grid = { x, z, worldPos: pos };
        this.group.add(tile);
        this.physics.addFixedBox(
          { x: pos.x, y: 0, z: pos.z },
          { x: TILE_SIZE * 0.48, y: 0.1, z: TILE_SIZE * 0.48 },
          { friction: 0.4 }
        );

        if (isWall) {
          const wall = createWallMesh('solid');
          wall.position.copy(pos);
          this.group.add(wall);
          this.physics.addFixedBox(
            { x: pos.x, y: 0.75, z: pos.z },
            { x: TILE_SIZE * 0.46, y: 0.75, z: TILE_SIZE * 0.46 }
          );
        } else if (isDoor) {
          this.doorMesh = createWallMesh('locked');
          this.doorMesh.position.copy(pos);
          this.group.add(this.doorMesh);
          this.doorBody = this.physics.addKinematicBox(
            { x: pos.x, y: 0.75, z: pos.z },
            { x: TILE_SIZE * 0.44, y: 0.75, z: TILE_SIZE * 0.44 }
          ).body;
          this.doorBasePos = pos.clone();
        } else if (isGate) {
          this.gateMesh = createWallMesh('gate');
          this.gateMesh.position.copy(pos);
          this.group.add(this.gateMesh);
          this.gateBody = this.physics.addKinematicBox(
            { x: pos.x, y: 0.75, z: pos.z },
            { x: TILE_SIZE * 0.44, y: 0.75, z: TILE_SIZE * 0.44 }
          ).body;
          this.gateBasePos = pos.clone();
        }
      }
    }

    // Optional BFS Solver Path Preview Dots (toggled via HUD)
    for (const pt of this.solutionPath) {
      const p = gridToWorld(pt.x, pt.z, this.cols, this.rows, 0.16);
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
      );
      dot.position.copy(p);
      dot.visible = false;
      this.group.add(dot);
      this.solverPathMeshes.push(dot);
    }

    // 1. Pressure Plate (at (2,1)) & Pushable Crate (at (2,2))
    this.platePos = gridToWorld(2, 1, this.cols, this.rows, 0.12);
    const plateMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.56, 0.08, 18),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.75 })
    );
    plateMesh.position.copy(this.platePos);
    this.group.add(plateMesh);

    this.crateStartPos = gridToWorld(2, 2, this.cols, this.rows, 0.52);
    this.crateMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.82, 0.82, 0.82),
      new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.75, roughness: 0.3 })
    );
    this.crateMesh.castShadow = true;
    this.group.add(this.crateMesh);
    this.crateBody = this.physics.addDynamicBox(
      this.crateStartPos,
      { x: 0.41, y: 0.41, z: 0.41 },
      { mesh: this.crateMesh, density: 1.8, linearDamping: 2.8, angularDamping: 4.0 }
    ).body;

    // 2. Volt-9 Terminal before Locked Door
    this.terminalPos = gridToWorld(termCell.x, termCell.z, this.cols, this.rows, 0.45);
    this.terminalMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.28, 0.65, 14),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.8 })
    );
    this.terminalMesh.position.copy(this.terminalPos);
    this.group.add(this.terminalMesh);

    // 3. Bridge Winch & Chasm Bridge
    this.bridgeSwitchPos = gridToWorld(winchCell.x, winchCell.z, this.cols, this.rows, 0.45);
    this.bridgeSwitchMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.26, 0.6, 12),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.85 })
    );
    this.bridgeSwitchMesh.position.copy(this.bridgeSwitchPos);
    this.group.add(this.bridgeSwitchMesh);

    const chasmDown = gridToWorld(chasmCell.x, chasmCell.z, this.cols, this.rows, -0.35);
    this.bridgeTargetPos = gridToWorld(chasmCell.x, chasmCell.z, this.cols, this.rows, 0);
    this.bridgeMesh = createTileMesh(0x0ea5e9, 0.16, 0x0284c7);
    this.bridgeMesh.position.copy(chasmDown);
    this.group.add(this.bridgeMesh);
    this.bridgeBody = this.physics.addKinematicBox(
      { x: chasmDown.x, y: -0.35, z: chasmDown.z },
      { x: TILE_SIZE * 0.48, y: 0.1, z: TILE_SIZE * 0.48 }
    ).body;

    // 4. Exit Airlock at (11, 11)
    this.exitPos = gridToWorld(this.cols - 2, this.rows - 2, this.cols, this.rows, 0.15);
    const exitRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.08, 10, 28),
      new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: 0.9 })
    );
    exitRing.position.set(this.exitPos.x, 0.72, this.exitPos.z);
    this.group.add(exitRing);
    exitRing.userData.spin = exitRing;
    this.animated.push(exitRing);

    // 5. Distribute Loot Caches (guarantee Volt-9 appears before Locked Door!)
    this.populateLoot(midIdx, doorCell, chasmCell);

    // 6. Player Scientist Physics Body
    this.playerStartPos = gridToWorld(1, 1, this.cols, this.rows, 0.52);
    this.playerMesh = createScientistMesh();
    this.group.add(this.playerMesh);
    this.playerBody = this.physics.addDynamicBox(
      this.playerStartPos,
      { x: 0.3, y: 0.44, z: 0.3 },
      { mesh: null, density: 1.4, friction: 0.15, linearDamping: 4.5, lockRotations: true }
    ).body;
  }

  findBranchDoorCell(doorCell, chasmCell) {
    const solSet = new Set(this.solutionPath.map((p) => `${p.x},${p.z}`));
    for (let z = 3; z < this.rows - 2; z++) {
      for (let x = 2; x < this.cols - 2; x++) {
        if (this.layout[z][x] === 0 && !solSet.has(`${x},${z}`)) {
          if (!(x === doorCell.x && z === doorCell.z) && !(x === chasmCell.x && z === chasmCell.z)) {
            return { x, z };
          }
        }
      }
    }
    return null;
  }

  populateLoot(midIdx, doorCell, chasmCell) {
    const used = new Set([
      '1,1',
      '2,1',
      '2,2',
      `${this.cols - 2},${this.rows - 2}`,
      `${doorCell.x},${doorCell.z}`,
      `${chasmCell.x},${chasmCell.z}`,
    ]);

    // Put Volt-9 early along the path so Locked Door is always unlockable
    const voltSpot = this.solutionPath[Math.max(1, Math.floor(midIdx / 2))];
    used.add(`${voltSpot.x},${voltSpot.z}`);
    this.spawnLootAt(voltSpot.x, voltSpot.z, 'chem', 'volt9');

    const candidates = [];
    for (let z = 1; z < this.rows - 1; z++) {
      for (let x = 1; x < this.cols - 1; x++) {
        if (this.layout[z][x] === 0 && !used.has(`${x},${z}`)) {
          // Prioritize dead ends (degree 1) for juicy risk-reward caches!
          const deg = this.countOpenNeighbors(this.layout, x, z);
          candidates.push({ x, z, deg });
        }
      }
    }
    candidates.sort((a, b) => a.deg - b.deg || this.rng() - 0.5);

    const items = [
      { kind: 'part', id: 'spring' },
      { kind: 'part', id: 'conveyor' },
      { kind: 'part', id: 'fan' },
      { kind: 'part', id: 'ramp' },
      { kind: 'part', id: 'magnet' },
      { kind: 'part', id: 'gear' },
      { kind: 'part', id: 'switch' },
      { kind: 'part', id: 'conveyor' },
      { kind: 'chem', id: 'flexium' },
      { kind: 'chem', id: 'cryogel' },
      { kind: 'chem', id: 'pyrofluid' },
      { kind: 'chem', id: 'aerogel' },
      { kind: 'chem', id: 'catalyst7' },
      { kind: 'chem', id: 'volt9' },
    ];

    for (let i = 0; i < items.length && i < candidates.length; i++) {
      this.spawnLootAt(candidates[i].x, candidates[i].z, items[i].kind, items[i].id);
    }
  }

  spawnLootAt(x, z, kind, id) {
    const pos = gridToWorld(x, z, this.cols, this.rows, 0);
    const mesh = createLootMesh(kind, id);
    mesh.position.copy(pos);
    this.group.add(mesh);
    this.animated.push(mesh);
    this.lootNodes.push({ x, z, kind, id, pos, mesh, collected: false });
  }

  toggleSolverOverlay() {
    this.showSolverPath = !this.showSolverPath;
    for (const dot of this.solverPathMeshes) {
      dot.visible = this.showSolverPath;
    }
    this.app.toast(this.showSolverPath ? '🧭 BFS Optimal Path visible' : 'BFS Path hidden');
  }

  // Instant <2ms reset of player, crate, doors, and loot on current maze!
  instantResetPositions() {
    if (!this.physics) return;
    this.extracted = false;
    this.clickTarget = null;
    this.playerBody.setTranslation(this.playerStartPos, true);
    this.playerBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.crateBody.setTranslation(this.crateStartPos, true);
    this.crateBody.setLinvel({ x: 0, y: 0, z: 0 }, true);

    this.gateOpened = false;
    if (this.gateBody) {
      this.gateBody.setNextKinematicTranslation({ x: this.gateBasePos.x, y: 0.75, z: this.gateBasePos.z });
      this.gateMesh.position.y = 0;
    }
    this.doorUnlocked = false;
    if (this.doorBody) {
      this.doorBody.setNextKinematicTranslation({ x: this.doorBasePos.x, y: 0.75, z: this.doorBasePos.z });
      this.doorMesh.position.y = 0;
      this.terminalMesh.material.color.setHex(0xef4444);
      this.terminalMesh.material.emissive.setHex(0xdc2626);
    }
    this.bridgeExtended = false;
    if (this.bridgeBody) {
      this.bridgeBody.setNextKinematicTranslation({ x: this.bridgeTargetPos.x, y: -0.35, z: this.bridgeTargetPos.z });
      this.bridgeMesh.position.y = -0.35;
      this.bridgeSwitchMesh.material.color.setHex(0x38bdf8);
    }

    for (const node of this.lootNodes) {
      if (node.collected) {
        node.collected = false;
        this.group.add(node.mesh);
      }
    }
    this.app.resetInventoryOnly();
    sfx.place();
    this.app.toast('⚡ Instant Lab Reset!');
    this.app.renderHUD();
  }

  onTileClick(gx, gz, worldPos) {
    this.clickTarget = worldPos ? worldPos.clone() : gridToWorld(gx, gz, this.cols, this.rows, 0);
  }

  setKey(key, pressed) {
    this.keys[key.toLowerCase()] = pressed;
    if (pressed) this.clickTarget = null;
  }

  update(dt, time) {
    if (!this.physics || this.extracted) return;

    let vx = 0;
    let vz = 0;
    const speed = 5.8;
    if (this.keys['w'] || this.keys['arrowup']) vz -= 1;
    if (this.keys['s'] || this.keys['arrowdown']) vz += 1;
    if (this.keys['a'] || this.keys['arrowleft']) vx -= 1;
    if (this.keys['d'] || this.keys['arrowright']) vx += 1;

    const pPos = this.playerBody.translation();
    if (vx === 0 && vz === 0 && this.clickTarget) {
      const dx = this.clickTarget.x - pPos.x;
      const dz = this.clickTarget.z - pPos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.25) {
        vx = dx / d;
        vz = dz / d;
      } else {
        this.clickTarget = null;
      }
    }

    const len = Math.hypot(vx, vz);
    const curVel = this.playerBody.linvel();
    if (len > 0) {
      vx = (vx / len) * speed;
      vz = (vz / len) * speed;
      this.playerBody.setLinvel({ x: vx, y: curVel.y, z: vz }, true);
      this.playerMesh.rotation.y = Math.atan2(vx, vz);
    } else {
      this.playerBody.setLinvel({ x: 0, y: curVel.y, z: 0 }, true);
    }

    this.physics.step(dt);

    const np = this.playerBody.translation();
    this.playerMesh.position.set(np.x, np.y - 0.44, np.z);

    // Pressure Plate puzzle
    if (!this.gateOpened && this.gateBody) {
      const cp = this.crateBody.translation();
      if (Math.hypot(cp.x - this.platePos.x, cp.z - this.platePos.z) < 0.72) {
        this.gateOpened = true;
        this.gateBody.setNextKinematicTranslation({ x: this.gateBasePos.x, y: -1.6, z: this.gateBasePos.z });
        this.gateMesh.position.y = -1.6;
        sfx.win();
        this.app.particles.burst(this.gateBasePos.clone().add(new THREE.Vector3(0, 0.8, 0)), 0xfbbf24, 22);
        this.app.toast('🪨 Pressure Plate depressed! Heavy Gate opened!');
        this.app.renderHUD();
      }
    }

    // Volt-9 Locked Door puzzle
    if (!this.doorUnlocked && this.doorBody) {
      if (Math.hypot(np.x - this.terminalPos.x, np.z - this.terminalPos.z) < 1.1) {
        if ((this.app.inventory.chemicals.volt9 || 0) > 0) {
          this.doorUnlocked = true;
          this.app.inventory.chemicals.volt9 -= 1;
          this.doorBody.setNextKinematicTranslation({ x: this.doorBasePos.x, y: -1.6, z: this.doorBasePos.z });
          this.doorMesh.position.y = -1.6;
          this.terminalMesh.material.color.setHex(0x4ade80);
          this.terminalMesh.material.emissive.setHex(0x22c55e);
          sfx.zap();
          this.app.particles.burst(this.doorBasePos.clone().add(new THREE.Vector3(0, 0.8, 0)), 0xfacc15, 22);
          this.app.toast('⚡ Volt-9 discharged! Locked Lab Door unlocked!');
          this.app.renderHUD();
        }
      }
    }

    // Bridge Winch puzzle
    if (!this.bridgeExtended && this.bridgeBody) {
      if (Math.hypot(np.x - this.bridgeSwitchPos.x, np.z - this.bridgeSwitchPos.z) < 1.05) {
        this.bridgeExtended = true;
        this.bridgeBody.setNextKinematicTranslation({
          x: this.bridgeTargetPos.x,
          y: 0,
          z: this.bridgeTargetPos.z,
        });
        this.bridgeMesh.position.copy(this.bridgeTargetPos);
        this.bridgeSwitchMesh.material.color.setHex(0x4ade80);
        sfx.brew();
        this.app.particles.burst(this.bridgeTargetPos.clone().add(new THREE.Vector3(0, 0.4, 0)), 0x38bdf8, 20);
        this.app.toast('🌉 Bridge Winch activated! Chasm bridge extended.');
        this.app.renderHUD();
      }
    }

    // Loot Pickup
    for (const node of this.lootNodes) {
      if (node.collected) continue;
      if (Math.hypot(np.x - node.pos.x, np.z - node.pos.z) < 0.85) {
        if (this.app.getTotalInventoryCount() >= INVENTORY_CAPACITY) {
          if (!this._fullHinted) {
            this._fullHinted = true;
            this.app.toast(`🎒 Bag Full (${INVENTORY_CAPACITY}/${INVENTORY_CAPACITY})! Drop an item to swap.`);
            setTimeout(() => (this._fullHinted = false), 2200);
          }
          continue;
        }
        node.collected = true;
        this.group.remove(node.mesh);
        this.app.addLoot(node.kind, node.id);
        const col = node.kind === 'chem' ? CHEMICALS[node.id].color : PARTS[node.id].color;
        const label = node.kind === 'chem' ? CHEMICALS[node.id].name : PARTS[node.id].name;
        this.app.particles.burst(node.pos.clone().add(new THREE.Vector3(0, 0.6, 0)), col, 14);
        sfx.pickup();
        this.app.toast(`Collected ${label} (${this.app.getTotalInventoryCount()}/${INVENTORY_CAPACITY})`);
        this.app.renderHUD();
      }
    }

    // Exit Airlock
    if (Math.hypot(np.x - this.exitPos.x, np.z - this.exitPos.z) < 0.95) {
      this.extracted = true;
      this.app.ensureStarterKit();
      sfx.win();
      this.app.showMazeCompleteModal();
    }

    for (const m of this.animated) {
      animateMachineMesh(m, dt, time);
    }
  }

  clear() {
    if (this.physics) {
      this.physics.dispose();
      this.physics = null;
    }
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.lootNodes = [];
    this.solverPathMeshes = [];
    this.animated = [];
  }
}
