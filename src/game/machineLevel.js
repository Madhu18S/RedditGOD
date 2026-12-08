import * as THREE from 'three';
import {
  DIRS,
  PARTS,
  CHEMICALS,
  CHALLENGES,
  resolveMixture,
} from './constants.js';
import { PhysicsWorld, eulerToRapierQuat } from './physics.js';
import {
  TILE_SIZE,
  createTileMesh,
  createPartGeometryGroup,
  createWireMesh,
  createPowerCoreMesh,
  createBasketGoalMesh,
  animateMachineMesh,
} from './meshes.js';
import { createBlackBoxRecord } from './blackbox.js';
import { sfx } from './audio.js';
export class MachineLevel {
  constructor(app) {
    this.app = app;
    this.cols = 8;
    this.rows = 6;
    this.group = new THREE.Group();
    this.challengeIdx = 0;
    this.placed = []; // { uid, x, y, z, partId, dir, param, infusionId, mesh, triggered }
    this.wires = []; // { fromUid, toUid, mesh }
    this.selectedTool = { mode: 'part', id: 'conveyor' }; // 'part' | 'chem' | 'wire' | 'erase' | 'select'
    this.selectedPartUid = null;
    this.wireStartUid = null;
    this.rotateDir = 1; // East
    this.placeHeight = 0;
    this.cursorGrid = { gx: 0, gz: 3 };
    this.cursorMesh = null;
    this.physics = null;
    this.running = false;
    this.replaying = false;
    this.replayFrames = [];
    this.replayIdx = 0;
    this.ballBody = null;
    this.ballMesh = null;
    this.animated = [];
    this.simTime = 0;
    this.trajectory = [];
    this.activatedSwitches = new Set();
    this.vaultOpen = false;
    this.won = false;
    this.uidCounter = 1;
  }
  getChallenge() {
    return CHALLENGES[this.challengeIdx] || CHALLENGES[0];
  }
  init(challengeIndex = this.challengeIdx, keepPlaced = false) {
    this.stopSimulation();
    this.challengeIdx = challengeIndex;
    if (!keepPlaced) {
      this.placed = [];
      this.wires = [];
      this.selectedPartUid = null;
      this.wireStartUid = null;
