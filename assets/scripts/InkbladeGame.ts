import {
  _decorator,
  Color,
  Component,
  EventKeyboard,
  Graphics,
  input,
  Input,
  KeyCode,
  Label,
  Layers,
  Node,
  resources,
  Sprite,
  SpriteFrame,
  UITransform,
} from 'cc';

const { ccclass, property } = _decorator;

type EnemyType =
  | 'shanmenSoldier'
  | 'bambooGhost'
  | 'bambooAssassin'
  | 'inkSpirit'
  | 'brokenSwordPuppet'
  | 'steleSwordGuard'
  | 'ghostMonk'
  | 'inkArmorGeneral'
  | 'mountainBeast';
type EnemyAnim = 'idle' | 'walk' | 'attack' | 'hurt' | 'death';
type HeroAnim =
  | 'idle'
  | 'run'
  | 'attack'
  | 'attack2'
  | 'attack3'
  | 'dash'
  | 'hurt'
  | 'death'
  | 'skill'
  | 'jump'
  | 'fall'
  | 'land';
type MeleeAttackStage = 1 | 2 | 3;
type AttackFxLayer = 'trail' | 'main' | 'impact';

interface AttackFxSet {
  trail: SpriteFrame | null;
  main: SpriteFrame | null;
  impact: SpriteFrame | null;
}

interface AttackFxTuning {
  trailHeight: number;
  trailOffsetX: number;
  trailOffsetY: number;
  trailWidthScale: number;
  trailAngle: number;
  mainHeight: number;
  mainOffsetX: number;
  mainOffsetY: number;
  mainWidthScale: number;
  mainAngle: number;
  impactHeight: number;
  impactOffsetX: number;
  impactOffsetY: number;
}

interface TerrainSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface Enemy {
  x: number;
  y: number;
  vx: number;
  knockRemaining: number;
  knockTime: number;
  hp: number;
  maxHp: number;
  type: EnemyType;
  radius: number;
  attackCd: number;
  hit: number;
  deathTimer: number;
  alive: boolean;
  facing: number;
  state: string;
  actionTimer: number;
  actionDuration: number;
  strikeDone: boolean;
  aiTimer: number;
  shield: number;
  maxShield: number;
  warningX: number;
}

interface EnemyConfig {
  hp: number;
  radius: number;
  speed: number;
  scale: number;
  spriteHeight: number;
  footOffset?: number;
  attackSpriteScale?: number;
  attackRange: number;
  attackStartRange?: number;
  cooldown: number;
  damage: number;
}

interface TimedFx {
  type: 'enemySlash' | 'ring' | 'afterimage' | 'ultimate' | 'leafWarning' | 'thrustWarning' | 'groundWarning' | 'swordWave' | 'slam' | 'inkMist';
  x: number;
  y: number;
  facing: number;
  life: number;
  maxLife: number;
  radius?: number;
}

interface Projectile {
  x: number;
  y: number;
  vx: number;
  life: number;
  owner: 'hero' | 'enemy';
  damage: number;
  radius: number;
  color: Color;
  hit: Set<Enemy>;
}

interface FloatText {
  text: string;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  color: Color;
  size: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: Color;
  life: number;
  maxLife: number;
}

@ccclass('InkbladeGame')
export class InkbladeGame extends Component {
  @property({ displayName: '山门妖兵整体脚底偏移', tooltip: '数值变大时山门妖兵整体向下，数值变小时整体向上。' })
  public shanmenSoldierFootOffset = 20;

  @property({ displayName: 'Shanmen idle offset', tooltip: 'Runtime-applied idle action vertical offset. Larger moves down, smaller moves up.' })
  public shanmenSoldierIdleFootOffset = -7;

  @property({ displayName: '山门妖兵行走脚底偏移', tooltip: '只影响山门妖兵行走动画。数值变大向下，变小向上。' })
  public shanmenSoldierWalkFootOffset = -9;

  @property({ displayName: '山门妖兵攻击脚底偏移', tooltip: '只影响山门妖兵攻击动画。数值变大向下，变小向上。' })
  public shanmenSoldierAttackFootOffset = 0;

  @property({ displayName: '山门妖兵攻击左右互换', tooltip: '开启后，山门妖兵攻击朝左/朝右的显示方向互换。' })
  public shanmenSoldierSwapAttackFacing = true;

  @property({ type: Node, displayName: 'Shanmen visual offset node', tooltip: 'Drag a scene node here, then move that node in the scene view to offset shanmenSoldier visually.' })
  public shanmenSoldierVisualOffsetNode: Node | null = null;

  private sceneG!: Graphics;
  private spriteLayer!: Node;
  private actorG!: Graphics;
  private fxG!: Graphics;
  private hudG!: Graphics;
  private hpLabel!: Label;
  private qiLabel!: Label;
  private soulLabel!: Label;
  private progressLabel!: Label;
  private comboLabel!: Label;
  private helpLabel!: Label;

  private readonly held = new Set<KeyCode>();
  private readonly pressed = new Set<KeyCode>();
  private readonly enemies: Enemy[] = [];
  private readonly effects: TimedFx[] = [];
  private readonly projectiles: Projectile[] = [];
  private readonly texts: FloatText[] = [];
  private readonly particles: Particle[] = [];
  private heroSprite!: Sprite;
  private attackFxTrailSprite!: Sprite;
  private attackFxMainSprite!: Sprite;
  private attackFxImpactSprite!: Sprite;
  private readonly attackFxFrames: Record<MeleeAttackStage, AttackFxSet> = {
    1: { trail: null, main: null, impact: null },
    2: { trail: null, main: null, impact: null },
    3: { trail: null, main: null, impact: null },
  };
  private readonly enemySprites: Sprite[] = [];
  private readonly heroFrames: Record<HeroAnim, SpriteFrame[]> = {
    idle: [],
    run: [],
    attack: [],
    attack2: [],
    attack3: [],
    dash: [],
    hurt: [],
    death: [],
    skill: [],
    jump: [],
    fall: [],
    land: [],
  };
  private readonly enemyFrames: Record<EnemyType, Record<EnemyAnim, SpriteFrame[]>> = {
    shanmenSoldier: { idle: [], walk: [], attack: [], hurt: [], death: [] },
    bambooGhost: { idle: [], walk: [], attack: [], hurt: [], death: [] },
    bambooAssassin: { idle: [], walk: [], attack: [], hurt: [], death: [] },
    inkSpirit: { idle: [], walk: [], attack: [], hurt: [], death: [] },
    brokenSwordPuppet: { idle: [], walk: [], attack: [], hurt: [], death: [] },
    steleSwordGuard: { idle: [], walk: [], attack: [], hurt: [], death: [] },
    ghostMonk: { idle: [], walk: [], attack: [], hurt: [], death: [] },
    inkArmorGeneral: { idle: [], walk: [], attack: [], hurt: [], death: [] },
    mountainBeast: { idle: [], walk: [], attack: [], hurt: [], death: [] },
  };
  private heroSpritesReady = false;
  private enemySpritesReady = false;
  private readonly combatCell = 100;
  private readonly jumpSpriteHeight = 205;
  private readonly landSpriteHeight = 193;
  private readonly normalizedAttackSpriteHeight = 185;
  private readonly thirdAttackSpriteHeight = 175;
  private readonly fullActionSpriteHeight = 185;
  private readonly hurtDuration = 0.34;
  private readonly skillDuration = 0.42;
  private readonly deathResetDelay = 2.2;
  private readonly enemyConfigs: Record<EnemyType, EnemyConfig> = {
    shanmenSoldier: { hp: 86, radius: 34, speed: 138, scale: 1.25, spriteHeight: 230, attackSpriteScale: 0.94, attackRange: 194, attackStartRange: 238, cooldown: 1.05, damage: 38 },
    bambooGhost: { hp: 92, radius: 35, speed: 118, scale: 1.34, spriteHeight: 235, footOffset: 7, attackRange: 300, attackStartRange: 300, cooldown: 1.22, damage: 44 },
    bambooAssassin: { hp: 74, radius: 32, speed: 176, scale: 1.18, spriteHeight: 230, attackRange: 360, cooldown: 1.85, damage: 46 },
    inkSpirit: { hp: 66, radius: 35, speed: 92, scale: 1.2, spriteHeight: 205, attackRange: 420, cooldown: 1.45, damage: 34 },
    brokenSwordPuppet: { hp: 150, radius: 55, speed: 62, scale: 1.75, spriteHeight: 300, attackRange: 150, cooldown: 1.9, damage: 68 },
    steleSwordGuard: { hp: 175, radius: 50, speed: 54, scale: 1.65, spriteHeight: 285, attackRange: 280, cooldown: 2.1, damage: 58 },
    ghostMonk: { hp: 185, radius: 55, speed: 96, scale: 1.65, spriteHeight: 275, attackRange: 265, cooldown: 2.0, damage: 72 },
    inkArmorGeneral: { hp: 230, radius: 62, speed: 76, scale: 1.9, spriteHeight: 315, footOffset: 22, attackRange: 108, cooldown: 1.55, damage: 62 },
    mountainBeast: { hp: 520, radius: 92, speed: 92, scale: 2.4, spriteHeight: 400, attackRange: 210, cooldown: 2.3, damage: 92 },
  };
  private readonly debugEnemySequence: EnemyType[] = [
    'shanmenSoldier',
    'bambooGhost',
    'bambooAssassin',
    'inkSpirit',
    'brokenSwordPuppet',
    'steleSwordGuard',
    'ghostMonk',
    'inkArmorGeneral',
  ];
  private debugEnemyIndex = 0;
  private readonly attackFxTuning: Record<MeleeAttackStage, AttackFxTuning> = {
    1: {
      trailHeight: 90,
      trailOffsetX: 76,
      trailOffsetY: 48,
      trailWidthScale: 1,
      trailAngle: 3,
      mainHeight: 82,
      mainOffsetX: 76,
      mainOffsetY: 58,
      mainWidthScale: 1,
      mainAngle: -2,
      impactHeight: 55,
      impactOffsetX: 126,
      impactOffsetY: 86,
    },
    2: {
      trailHeight: 112,
      trailOffsetX: 78,
      trailOffsetY: 41,
      trailWidthScale: 1,
      trailAngle: 0,
      mainHeight: 166,
      mainOffsetX: 82,
      mainOffsetY: 70,
      mainWidthScale: 1.24,
      mainAngle: -1,
      impactHeight: 126,
      impactOffsetX: 148,
      impactOffsetY: 49,
    },
    3: {
      trailHeight: 112,
      trailOffsetX: 78,
      trailOffsetY: 46,
      trailWidthScale: 1,
      trailAngle: -9,
      mainHeight: 126,
      mainOffsetX: 80,
      mainOffsetY: 54,
      mainWidthScale: 1,
      mainAngle: -8,
      impactHeight: 95,
      impactOffsetX: 100,
      impactOffsetY: 39,
    },
  };
  private readonly firstAttack = {
    startup: 0.08,
    active: 0.12,
    recovery: 0.12,
    range: 290,
    verticalRange: 118,
    damage: 28,
    lungeCells: 0.6,
    hitStun: 0.15,
    knockCells: 0.3,
  };
  private readonly secondAttack = {
    frameDurations: [0.07, 0.06, 0.07, 0.07, 0.07],
    frameLungeCells: [0, 0.04, 0.08, 0.06, 0.02],
    activeStart: 0.13,
    activeEnd: 0.27,
    range: 310,
    verticalRange: 118,
    damage: 34,
    hitStun: 0.15,
    knockCells: 0.3,
  };
  private readonly thirdAttack = {
    frameDurations: [0.09, 0.07, 0.07, 0.12, 0.11],
    frameLungeCells: [0, 0.08, 0.07, 0.03, 0],
    activeStart: 0.23,
    activeEnd: 0.35,
    range: 330,
    verticalRange: 130,
    damage: 44,
    hitStun: 0.18,
    knockCells: 0.36,
  };
  private readonly heroFootBottomMargins: Record<string, number> = {
    attack_01: 24,
    attack_02: 24,
    attack_03: 24,
    attack_04: 24,
    attack_05: 24,
    attack2_01: 24,
    attack2_02: 24,
    attack2_03: 24,
    attack2_04: 24,
    attack2_05: 24,
    attack3_01: 24,
    attack3_02: 24,
    attack3_03: 24,
    attack3_04: 24,
    attack3_05: 24,
    fall_01: 24,
    fall_02: 25,
    idle_01: 25,
    idle_02: 25,
    idle_03: 25,
    idle_04: 24,
    jump_01: 24,
    jump_02: 25,
    land_01: 24,
    land_02: 24,
    run_01: 24,
    run_02: 24,
    run_03: 24,
    run_04: 25,
    run_05: 24,
    run_06: 24,
    dash_01: 24,
    dash_02: 24,
    dash_03: 24,
    dash_04: 24,
    dash_05: 24,
    hurt_01: 24,
    hurt_02: 24,
    hurt_03: 24,
    hurt_04: 24,
    hurt_05: 24,
    death_01: 24,
    death_02: 24,
    death_03: 24,
    death_04: 24,
    death_05: 24,
    skill_01: 24,
    skill_02: 24,
    skill_03: 24,
    skill_04: 24,
    skill_05: 24,
  };
  private readonly meleeHitEnemies = new Set<Enemy>();
  private readonly cooldowns = {
    attack: 0,
    crescent: 0,
    shadow: 0,
    ultimate: 0,
    potion: 0,
  };

  private viewW = 1280;
  private viewH = 720;
  private worldWidth = 3200;
  private levelBackground: Node | null = null;
  private readonly terrainSegments: TerrainSegment[] = [];
  private cameraX = 0;
  private time = 0;
  private shake = 0;
  private souls = 1286;
  private progress = 0.36;

  private player = {
    x: 420,
    y: 0,
    vx: 0,
    vy: 0,
    facing: 1,
    hp: 812,
    maxHp: 1000,
    qi: 120,
    maxQi: 150,
    combo: 0,
    comboTimer: 0,
    invuln: 0,
    attacking: 0,
    attackAnim: 0,
    attackFacing: 1,
    attackStage: 1 as MeleeAttackStage,
    queuedAttackStage: 0 as 0 | MeleeAttackStage,
    meleeAttack: false,
    dash: 0,
    hurt: 0,
    skill: 0,
    jumpStart: 0,
    fallStart: 0,
    land: 0,
    deadTimer: 0,
  };

  onLoad() {
    this.node.layer = Layers.Enum.UI_2D;
    this.ensureCanvasSize();
    this.setupLevelBackground();
    this.setupTerrainSegments();
    this.sceneG = this.makeGraphics('Ink Scene');
    this.spriteLayer = this.makeLayer('Ink Sprite Actors');
    this.actorG = this.makeGraphics('Ink Actors');
    this.fxG = this.makeGraphics('Ink FX');
    this.hudG = this.makeGraphics('Ink HUD');
    this.hpLabel = this.makeLabel('hp', 16);
    this.qiLabel = this.makeLabel('qi', 15);
    this.soulLabel = this.makeLabel('souls', 28);
    this.progressLabel = this.makeLabel('progress', 22);
    this.comboLabel = this.makeLabel('combo', 64);
    this.helpLabel = this.makeLabel('help', 18);
    this.helpLabel.string = 'A/D 移动  W/Space 跳跃  J 普攻  K 剑气  L 闪身  R 绝技  Q 回血';
    this.setupSpriteNodes();
    this.loadSpriteAssets();
    this.seedWave();
  }

  onEnable() {
    input.on(Input.EventType.KEY_DOWN, this.onKeyDown, this);
    input.on(Input.EventType.KEY_UP, this.onKeyUp, this);
  }

  onDisable() {
    input.off(Input.EventType.KEY_DOWN, this.onKeyDown, this);
    input.off(Input.EventType.KEY_UP, this.onKeyUp, this);
  }

  update(dt: number) {
    const safeDt = Math.min(dt, 0.033);
    this.time += safeDt;
    this.shake = Math.max(0, this.shake - safeDt * 28);
    this.tickCooldowns(safeDt);
    this.handleActions();
    this.updatePlayer(safeDt);
    this.updateEnemyRoster(safeDt);
    this.updateProjectiles(safeDt);
    this.updateTimed(this.effects, safeDt);
    this.updateTexts(safeDt);
    this.updateParticles(safeDt);

    const target = this.player.x - this.viewW * 0.46;
    this.cameraX += (this.clamp(target, 0, this.worldWidth - this.viewW) - this.cameraX) * (1 - Math.pow(0.001, safeDt));
    this.progress = this.clamp(Math.max(this.progress, this.player.x / this.worldWidth), 0, 0.99);
    this.updateLevelBackground();
    this.pressed.clear();

    this.draw();
  }

  private ensureCanvasSize() {
    const transform = this.node.getComponent(UITransform) ?? this.node.addComponent(UITransform);
    const size = transform.contentSize;
    this.viewW = Math.max(960, size.width || 1280);
    this.viewH = Math.max(540, size.height || 720);
  }

  private setupLevelBackground() {
    this.levelBackground = this.node.getChildByName('Level1Background');
    const transform = this.levelBackground?.getComponent(UITransform);
    if (transform) {
      this.worldWidth = Math.max(this.viewW, transform.contentSize.width);
    }
    this.updateLevelBackground();
  }

  private setupTerrainSegments() {
    this.terrainSegments.length = 0;
    this.collectTerrainSegments(this.node, this.terrainSegments);
    this.terrainSegments.sort((a, b) => Math.min(a.x1, a.x2) - Math.min(b.x1, b.x2));
  }

  private collectTerrainSegments(root: Node, segments: TerrainSegment[]) {
    if (root.name.startsWith('GroundSegment')) {
      segments.push(this.nodeToTerrainSegment(root));
    }

    for (const child of root.children) {
      this.collectTerrainSegments(child, segments);
    }
  }

  private nodeToTerrainSegment(segment: Node): TerrainSegment {
    const transform = segment.getComponent(UITransform);
    const length = Math.max(1, (transform?.contentSize.width ?? 300) * Math.abs(segment.scale.x || 1));
    const halfLength = length * 0.5;
    const angle = segment.eulerAngles.z * Math.PI / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const center = this.terrainNodeCenter(segment);

    return {
      x1: center.x - cos * halfLength,
      y1: center.y - sin * halfLength,
      x2: center.x + cos * halfLength,
      y2: center.y + sin * halfLength,
    };
  }

  private terrainNodeCenter(node: Node) {
    if (node.parent === this.levelBackground) {
      return {
        x: node.position.x + this.worldWidth * 0.5,
        y: node.position.y,
      };
    }

    return {
      x: node.position.x + this.viewW * 0.5,
      y: node.position.y,
    };
  }

  private updateLevelBackground() {
    if (!this.levelBackground) return;
    this.levelBackground.setPosition(this.worldWidth * 0.5 - this.cameraX - this.viewW * 0.5, 0, 0);
  }

  private makeGraphics(name: string) {
    const node = this.makeLayer(name);
    return node.addComponent(Graphics);
  }

  private makeLayer(name: string) {
    const node = new Node(name);
    node.layer = Layers.Enum.UI_2D;
    node.setParent(this.node);
    node.setPosition(0, 0, 0);
    node.addComponent(UITransform).setContentSize(this.viewW, this.viewH);
    return node;
  }

  private makeLabel(name: string, size: number) {
    const node = new Node(name);
    node.layer = Layers.Enum.UI_2D;
    node.setParent(this.node);
    const label = node.addComponent(Label);
    label.fontSize = size;
    label.lineHeight = size + 4;
    label.color = new Color(245, 238, 218, 255);
    return label;
  }

  private setupSpriteNodes() {
    this.heroSprite = this.makeSprite('Hero Sprite', 128, 128);
    for (let i = 0; i < 12; i += 1) {
      const sprite = this.makeSprite(`Enemy Sprite ${i + 1}`, 128, 128);
      sprite.node.active = false;
      this.enemySprites.push(sprite);
    }
    this.attackFxTrailSprite = this.makeSprite('Attack FX Trail Sprite', 320, 140);
    this.attackFxMainSprite = this.makeSprite('Attack FX Main Sprite', 420, 190);
    this.attackFxImpactSprite = this.makeSprite('Attack FX Impact Sprite', 140, 140);
    this.hideAttackFxSprites();
  }

  private makeSprite(name: string, width: number, height: number) {
    const node = new Node(name);
    node.layer = Layers.Enum.UI_2D;
    node.setParent(this.spriteLayer);
    node.addComponent(UITransform).setContentSize(width, height);
    const sprite = node.addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    return sprite;
  }

  private async loadSpriteAssets() {
    await Promise.all([
      this.loadFrames('sprites/hero/idle', this.heroFrames.idle, () => this.markHeroSpritesReady()),
      this.loadFrames('sprites/enemy/shanmenSoldier/idle', this.enemyFrames.shanmenSoldier.idle, () => this.markEnemySpritesReady()),
      this.loadFrames('sprites/enemy/bambooGhost/idle', this.enemyFrames.bambooGhost.idle, () => this.markEnemySpritesReady()),
    ]);

    const jobs: Array<Promise<void>> = [
      this.loadFramesIfEmpty('sprites/hero/idle', this.heroFrames.idle, () => this.markHeroSpritesReady()),
      this.loadFramesIfEmpty('sprites/hero/run', this.heroFrames.run),
      this.loadFramesIfEmpty('sprites/hero/attack', this.heroFrames.attack),
      this.loadFramesIfEmpty('sprites/hero/attack2', this.heroFrames.attack2),
      this.loadFramesIfEmpty('sprites/hero/attack3', this.heroFrames.attack3),
      this.loadFramesIfEmpty('sprites/hero/dash', this.heroFrames.dash),
      this.loadFramesIfEmpty('sprites/hero/hurt', this.heroFrames.hurt),
      this.loadFramesIfEmpty('sprites/hero/death', this.heroFrames.death),
      this.loadFramesIfEmpty('sprites/hero/skill', this.heroFrames.skill),
      this.loadFramesIfEmpty('sprites/hero/jump', this.heroFrames.jump),
      this.loadFramesIfEmpty('sprites/hero/fall', this.heroFrames.fall),
      this.loadFramesIfEmpty('sprites/hero/land', this.heroFrames.land),
      this.loadAttackFxFrame(1, 'trail'),
      this.loadAttackFxFrame(1, 'main'),
      this.loadAttackFxFrame(1, 'impact'),
      this.loadAttackFxFrame(2, 'trail'),
      this.loadAttackFxFrame(2, 'main'),
      this.loadAttackFxFrame(2, 'impact'),
      this.loadAttackFxFrame(3, 'trail'),
      this.loadAttackFxFrame(3, 'main'),
      this.loadAttackFxFrame(3, 'impact'),
    ];
    for (const type of this.enemyTypes()) {
      for (const anim of this.enemyAnimTypes()) {
        jobs.push(this.loadFramesIfEmpty(
          `sprites/enemy/${type}/${anim}`,
          this.enemyFrames[type][anim],
          anim === 'idle' ? () => this.markEnemySpritesReady() : undefined,
        ));
      }
    }

    Promise.all(jobs).then(() => {
      this.heroSpritesReady = this.heroFrames.idle.length > 0;
      this.enemySpritesReady = this.enemyTypes().some((type) => this.enemyFrames[type].idle.length > 0);
      this.spriteLayer.active = this.heroSpritesReady || this.enemySpritesReady;
    }).catch(() => {
      this.heroSpritesReady = false;
      this.enemySpritesReady = false;
      this.spriteLayer.active = false;
    });
  }

  private enemyTypes() {
    return Object.keys(this.enemyFrames) as EnemyType[];
  }

  private enemyAnimTypes(): EnemyAnim[] {
    return ['idle', 'walk', 'attack', 'hurt', 'death'];
  }

  private markHeroSpritesReady() {
    if (!this.heroFrames.idle.length) return;
    this.heroSpritesReady = true;
    this.spriteLayer.active = true;
  }

  private markEnemySpritesReady() {
    if (!this.enemyTypes().some((type) => this.enemyFrames[type].idle.length > 0)) return;
    this.enemySpritesReady = true;
    this.spriteLayer.active = true;
  }

  private hasEnemySpriteFrames(type: EnemyType) {
    return this.enemyFrames[type].idle.length > 0;
  }

  private loadFrames(path: string, target: SpriteFrame[], onLoaded?: () => void) {
    return new Promise<void>((resolve) => {
      resources.loadDir(path, SpriteFrame, (error, frames) => {
        if (!error && frames) {
          target.splice(0, target.length, ...frames.sort((a, b) => a.name.localeCompare(b.name)));
          onLoaded?.();
        }
        resolve();
      });
    });
  }

  private loadFramesIfEmpty(path: string, target: SpriteFrame[], onLoaded?: () => void) {
    if (target.length > 0) {
      onLoaded?.();
      return Promise.resolve();
    }
    return this.loadFrames(path, target, onLoaded);
  }

  private loadSingleFrame(path: string, assign: (frame: SpriteFrame | null) => void) {
    return new Promise<void>((resolve) => {
      resources.load(`${path}/spriteFrame`, SpriteFrame, (error, frame) => {
        assign(error || !frame ? null : frame);
        resolve();
      });
    });
  }

  private loadAttackFxFrame(stage: MeleeAttackStage, layer: AttackFxLayer) {
    return this.loadSingleFrame(`sprites/hero/attack_effects/attack${stage}_${layer}`, (frame) => {
      this.attackFxFrames[stage][layer] = frame;
    });
  }

  private onKeyDown(event: EventKeyboard) {
    if (!this.held.has(event.keyCode)) {
      this.pressed.add(event.keyCode);
    }
    this.held.add(event.keyCode);
  }

  private onKeyUp(event: EventKeyboard) {
    this.held.delete(event.keyCode);
  }

  private tickCooldowns(dt: number) {
    for (const key of Object.keys(this.cooldowns) as Array<keyof typeof this.cooldowns>) {
      this.cooldowns[key] = Math.max(0, this.cooldowns[key] - dt);
    }
  }

  private handleActions() {
    if (this.player.deadTimer > 0) return;
    if (this.wasPressed(KeyCode.KEY_J)) this.meleeAttack();
    if (this.wasPressed(KeyCode.KEY_K, KeyCode.DIGIT_2)) this.crescentSkill();
    if (this.wasPressed(KeyCode.KEY_L, KeyCode.DIGIT_3)) this.shadowStep();
    if (this.wasPressed(KeyCode.KEY_R, KeyCode.DIGIT_4)) this.ultimate();
    if (this.wasPressed(KeyCode.KEY_Q)) this.potion();
  }

  private isDown(...keys: KeyCode[]) {
    return keys.some((key) => this.held.has(key));
  }

  private wasPressed(...keys: KeyCode[]) {
    return keys.some((key) => this.pressed.has(key));
  }

  private groundY(worldX = this.player.x) {
    if (!this.terrainSegments.length) return -this.viewH * 0.175;

    let nearestY = this.segmentYAt(this.terrainSegments[0], worldX);
    let nearestDistance = Number.POSITIVE_INFINITY;

    for (const segment of this.terrainSegments) {
      const minX = Math.min(segment.x1, segment.x2);
      const maxX = Math.max(segment.x1, segment.x2);
      if (worldX >= minX && worldX <= maxX) {
        return this.segmentYAt(segment, worldX);
      }

      const distance = Math.min(Math.abs(worldX - segment.x1), Math.abs(worldX - segment.x2));
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestY = this.segmentYAt(segment, worldX);
      }
    }

    return nearestY;
  }

  private segmentYAt(segment: TerrainSegment, worldX: number) {
    const span = segment.x2 - segment.x1;
    if (Math.abs(span) < 0.001) {
      return Math.max(segment.y1, segment.y2);
    }

    const ratio = this.clamp((worldX - segment.x1) / span, 0, 1);
    return segment.y1 + (segment.y2 - segment.y1) * ratio;
  }

  private sx(x: number, parallax = 1) {
    return x - this.cameraX * parallax - this.viewW * 0.5;
  }

  private sy(y: number, worldX = this.player.x) {
    return this.groundY(worldX) + y;
  }

  private clamp(value: number, min: number, max: number) {
    return Math.max(min, Math.min(max, value));
  }

  private rand(min: number, max: number) {
    return min + Math.random() * (max - min);
  }

  private spawnEnemy(x: number, type: EnemyType = 'shanmenSoldier') {
    const config = this.enemyConfigs[type];
    this.enemies.push({
      x,
      y: type === 'inkSpirit' ? 86 : 0,
      vx: 0,
      knockRemaining: 0,
      knockTime: 0,
      hp: config.hp,
      maxHp: config.hp,
      type,
      radius: config.radius,
      attackCd: this.rand(0.45, config.cooldown),
      hit: 0,
      deathTimer: 0,
      alive: true,
      facing: -1,
      state: 'idle',
      actionTimer: 0,
      actionDuration: 0,
      strikeDone: false,
      aiTimer: this.rand(0, 0.8),
      shield: type === 'inkArmorGeneral' ? 95 : 0,
      maxShield: type === 'inkArmorGeneral' ? 95 : 0,
      warningX: x,
    });
  }

  private seedWave() {
    this.enemies.length = 0;
    const type = this.debugEnemySequence[this.debugEnemyIndex % this.debugEnemySequence.length];
    const spawnX = this.clamp(this.player.x + 520, 720, this.worldWidth - 170);
    this.spawnEnemy(spawnX, type);
    this.debugEnemyIndex += 1;
  }

  private resetPlayer() {
    this.player.x = 420;
    this.player.y = 0;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.hp = this.player.maxHp;
    this.player.qi = 85;
    this.player.combo = 0;
    this.player.comboTimer = 0;
    this.player.attacking = 0;
    this.player.attackAnim = 0;
    this.player.attackStage = 1;
    this.player.queuedAttackStage = 0;
    this.player.hurt = 0;
    this.player.skill = 0;
    this.player.jumpStart = 0;
    this.player.fallStart = 0;
    this.player.land = 0;
    this.player.deadTimer = 0;
    this.player.meleeAttack = false;
    this.debugEnemyIndex = 0;
    this.souls = 1286;
    this.seedWave();
  }

  private spendQi(amount: number) {
    if (this.player.qi < amount) return false;
    this.player.qi -= amount;
    return true;
  }

  private rewardCombo() {
    this.player.combo += 1;
    this.player.comboTimer = 1.45;
    this.player.qi = this.clamp(this.player.qi + 8, 0, this.player.maxQi);
  }

  private hitEnemy(enemy: Enemy, damage: number, knock = 120, hitStun = 0.22, knockFacing = this.player.facing) {
    if (!enemy.alive) return;
    if (enemy.shield > 0) {
      const frontHit = Math.sign(knockFacing) === -Math.sign(enemy.facing || 1);
      const shieldDamage = frontHit ? Math.max(12, damage * (damage >= this.thirdAttack.damage ? 0.9 : 0.45)) : damage * 1.35;
      enemy.shield = Math.max(0, enemy.shield - shieldDamage);
      enemy.hit = Math.max(enemy.hit, 0.1);
      this.addText(enemy.shield > 0 ? '破盾' : '盾碎', enemy.x, enemy.y + 112, new Color(127, 249, 239), enemy.shield > 0 ? 22 : 30);
      this.addParticles(enemy.x, this.sy(enemy.y, enemy.x) + 58, new Color(88, 248, 235, 150), enemy.shield > 0 ? 8 : 24, 0.55);
      this.shake = Math.max(this.shake, enemy.shield > 0 ? 4 : 8);
      if (enemy.shield > 0) return;
    }
    const bonus = 1 + Math.min(this.player.combo, 30) * 0.012;
    const total = Math.round(damage * bonus);
    enemy.hp -= total;
    enemy.hit = hitStun;
    enemy.vx += knockFacing * knock;
    this.rewardCombo();
    this.addText(String(total), enemy.x, enemy.y + 92, total > 80 ? new Color(255, 251, 243) : new Color(247, 217, 196), total > 80 ? 38 : 25);
    this.addParticles(enemy.x, this.sy(enemy.y, enemy.x) + 45, new Color(6, 7, 7, 220), total > 80 ? 34 : 18, 0.8);
    this.addParticles(enemy.x, this.sy(enemy.y, enemy.x) + 46, new Color(83, 239, 229, 170), 8, 0.55);
    this.shake = Math.max(this.shake, total > 80 ? 10 : 5);

    if (enemy.hp <= 0) {
      enemy.alive = false;
      enemy.deathTimer = 0.68;
      enemy.state = 'death';
      enemy.actionTimer = 0;
      this.souls += this.enemyConfigs[enemy.type].hp >= 170 ? 46 : 23;
      this.addText('+魂', enemy.x, enemy.y + 120, new Color(125, 249, 238), 26);
      this.addParticles(enemy.x, this.sy(enemy.y, enemy.x) + 50, new Color(2, 2, 2, 240), 46, 1.1);
      this.effects.push({ type: 'inkMist', x: enemy.x, y: enemy.y + 45, facing: enemy.facing, life: 0.7, maxLife: 0.7, radius: enemy.radius * 2.2 });
    }
  }

  private meleeAttack() {
    if (this.player.meleeAttack && this.player.attackStage < 3) {
      this.player.queuedAttackStage = (this.player.attackStage + 1) as MeleeAttackStage;
      return;
    }
    if (this.cooldowns.attack > 0) return;
    this.startMeleeAttack(1);
  }

  private startMeleeAttack(stage: MeleeAttackStage) {
    const duration = this.getMeleeAttackDuration(stage);
    this.cooldowns.attack = duration;
    this.player.attacking = duration;
    this.player.attackAnim = 0;
    this.player.attackFacing = this.player.facing;
    this.player.attackStage = stage;
    this.player.queuedAttackStage = 0;
    this.player.meleeAttack = true;
    this.meleeHitEnemies.clear();
  }

  private crescentSkill() {
    if (this.cooldowns.crescent > 0 || !this.spendQi(24)) return;
    this.cooldowns.crescent = 1.8;
    this.player.attacking = 0.28;
    this.player.attackAnim = 0;
    this.player.meleeAttack = false;
    this.player.skill = this.skillDuration;
    this.projectiles.push({
      x: this.player.x + this.player.facing * 58,
      y: this.player.y + 60,
      vx: this.player.facing * 720,
      life: 0.85,
      owner: 'hero',
      damage: 48,
      radius: 58,
      color: new Color(100, 254, 246, 240),
      hit: new Set<Enemy>(),
    });
    this.effects.push({ type: 'ring', x: this.player.x, y: this.player.y + 48, facing: this.player.facing, life: 0.3, maxLife: 0.3 });
  }

  private shadowStep() {
    if (this.cooldowns.shadow > 0 || !this.spendQi(18)) return;
    this.cooldowns.shadow = 2.2;
    this.player.dash = 0.22;
    this.player.hurt = 0;
    this.player.skill = 0;
    this.player.invuln = 0.46;
    this.player.vx = this.player.facing * 980;
    this.effects.push({ type: 'afterimage', x: this.player.x, y: this.player.y, facing: this.player.facing, life: 0.38, maxLife: 0.38 });
    this.addParticles(this.player.x, this.sy(this.player.y) - 38, new Color(82, 241, 230, 140), 22, 0.6);
  }

  private ultimate() {
    if (this.cooldowns.ultimate > 0 || !this.spendQi(80)) return;
    this.cooldowns.ultimate = 7.5;
    this.player.attacking = 0.55;
    this.player.attackAnim = 0;
    this.player.meleeAttack = false;
    this.player.skill = this.skillDuration;
    this.shake = 18;
    this.effects.push({ type: 'ultimate', x: this.player.x, y: this.player.y + 60, facing: this.player.facing, life: 0.72, maxLife: 0.72 });
    for (const enemy of this.enemies) {
      if (enemy.alive && Math.abs(enemy.x - this.player.x) < 360) {
        this.hitEnemy(enemy, 118, enemy.x > this.player.x ? 360 : -360);
      }
    }
  }

  private potion() {
    if (this.cooldowns.potion > 0 || this.player.hp >= this.player.maxHp) return;
    this.cooldowns.potion = 5.2;
    this.player.hp = this.clamp(this.player.hp + 180, 0, this.player.maxHp);
    this.addText('+180', this.player.x, this.player.y + 100, new Color(125, 249, 238), 26);
    this.addParticles(this.player.x, this.sy(this.player.y) - 40, new Color(91, 249, 231, 175), 22, 0.65);
  }

  private updatePlayer(dt: number) {
    if (this.player.deadTimer > 0) {
      this.player.deadTimer -= dt;
      if (this.player.deadTimer <= 0) this.resetPlayer();
      return;
    }

    const left = this.isDown(KeyCode.KEY_A, KeyCode.ARROW_LEFT);
    const right = this.isDown(KeyCode.KEY_D, KeyCode.ARROW_RIGHT);
    const isAttacking = this.player.attacking > 0 || this.player.hurt > 0;
    const accel = this.player.dash > 0 || isAttacking ? 0 : 2350;
    const maxSpeed = this.player.dash > 0 ? 920 : 360;
    const canTurn = !isAttacking;

    if (isAttacking) {
      this.player.vx = 0;
    } else if (left) {
      this.player.vx -= accel * dt;
      if (canTurn) this.player.facing = -1;
    }
    if (!isAttacking && right) {
      this.player.vx += accel * dt;
      if (canTurn) this.player.facing = 1;
    }
    if (!isAttacking && !left && !right && this.player.dash <= 0) {
      this.player.vx *= Math.pow(0.001, dt);
    }

    if (this.wasPressed(KeyCode.KEY_W, KeyCode.ARROW_UP, KeyCode.SPACE) && this.player.y <= 0.5) {
      this.player.vy = 650;
      this.player.jumpStart = 0.12;
      this.player.fallStart = 0;
      this.player.land = 0;
      this.addParticles(this.player.x, this.groundY() - 10, new Color(11, 11, 11, 150), 10, 0.45);
    }

    const wasAirborne = this.player.y > 0.5;
    const wasRising = this.player.vy > 0;
    this.player.vy -= 1720 * dt;
    if (wasAirborne && wasRising && this.player.vy <= 0) {
      this.player.fallStart = 0.12;
    }
    this.player.x += this.player.vx * dt;
    this.player.y += this.player.vy * dt;
    this.player.x = this.clamp(this.player.x, 160, this.worldWidth - 160);
    this.player.vx = this.clamp(this.player.vx, -maxSpeed, maxSpeed);

    if (this.player.y < 0) {
      this.player.y = 0;
      if (wasAirborne && this.player.vy < 0) this.player.land = 0.18;
      this.player.jumpStart = 0;
      this.player.fallStart = 0;
      this.player.vy = 0;
    }

    this.player.invuln = Math.max(0, this.player.invuln - dt);
    this.updateMeleeAttack(dt);
    this.player.dash = Math.max(0, this.player.dash - dt);
    this.player.hurt = Math.max(0, this.player.hurt - dt);
    this.player.skill = Math.max(0, this.player.skill - dt);
    this.player.jumpStart = Math.max(0, this.player.jumpStart - dt);
    this.player.fallStart = Math.max(0, this.player.fallStart - dt);
    this.player.land = Math.max(0, this.player.land - dt);

    if (this.player.comboTimer > 0) {
      this.player.comboTimer -= dt;
    } else {
      this.player.combo = 0;
    }

    this.player.qi = this.clamp(this.player.qi + dt * 3, 0, this.player.maxQi);
  }

  private updateMeleeAttack(dt: number) {
    if (this.player.attacking <= 0) {
      this.player.attackAnim = 0;
      this.player.meleeAttack = false;
      return;
    }

    const before = this.player.attackAnim;
    const total = this.player.meleeAttack ? this.getMeleeAttackDuration(this.player.attackStage) : Number.POSITIVE_INFINITY;
    const after = Math.min(total, before + dt);
    this.player.attackAnim = after;

    if (this.player.meleeAttack) {
      this.applyAttackLunge(before, after);

      const activeStart = this.getMeleeActiveStart(this.player.attackStage);
      const activeEnd = this.getMeleeActiveEnd(this.player.attackStage);
      if (after >= activeStart && before <= activeEnd) {
        this.resolveMeleeHits();
      }
    }

    this.player.attacking = Math.max(0, this.player.attacking - dt);
    if (this.player.attacking <= 0) {
      const queuedStage = this.player.queuedAttackStage;
      if (this.player.meleeAttack && queuedStage > 0) {
        this.startMeleeAttack(queuedStage as MeleeAttackStage);
        return;
      }
      this.player.attackAnim = 0;
      this.player.meleeAttack = false;
      this.player.attackStage = 1;
      this.player.queuedAttackStage = 0;
      this.meleeHitEnemies.clear();
    }
  }

  private applyAttackLunge(before: number, after: number) {
    if (this.player.attackStage > 1) {
      const attack = this.player.attackStage === 3 ? this.thirdAttack : this.secondAttack;
      const from = this.getFrameLungeCellsAt(attack.frameDurations, attack.frameLungeCells, before);
      const to = this.getFrameLungeCellsAt(attack.frameDurations, attack.frameLungeCells, after);
      if (to <= from) return;
      this.player.x += this.player.attackFacing * (to - from) * this.combatCell;
      this.player.x = this.clamp(this.player.x, 160, this.worldWidth - 160);
      return;
    }

    const lungeEnd = this.firstAttack.startup + this.firstAttack.active;
    const from = this.clamp(before, 0, lungeEnd);
    const to = this.clamp(after, 0, lungeEnd);
    if (to <= from) return;

    const distance = this.firstAttack.lungeCells * this.combatCell;
    this.player.x += this.player.attackFacing * distance * ((to - from) / lungeEnd);
    this.player.x = this.clamp(this.player.x, 160, this.worldWidth - 160);
  }

  private resolveMeleeHits() {
    const attack = this.getCurrentMeleeAttackConfig();
    for (const enemy of this.enemies) {
      if (!enemy.alive || this.meleeHitEnemies.has(enemy)) continue;
      const dx = (enemy.x - this.player.x) * this.player.attackFacing;
      if (dx > 8 && dx < attack.range && Math.abs(enemy.y - this.player.y) < attack.verticalRange) {
        this.meleeHitEnemies.add(enemy);
        this.hitEnemy(enemy, attack.damage, 0, attack.hitStun, this.player.attackFacing);
        enemy.knockRemaining += this.player.attackFacing * attack.knockCells * this.combatCell;
        enemy.knockTime = Math.max(enemy.knockTime, attack.hitStun);
      }
    }
  }

  private getMeleeAttackDuration(stage: MeleeAttackStage) {
    if (stage === 3) return this.thirdAttack.frameDurations.reduce((sum, duration) => sum + duration, 0);
    if (stage === 2) return this.secondAttack.frameDurations.reduce((sum, duration) => sum + duration, 0);
    return this.firstAttack.startup + this.firstAttack.active + this.firstAttack.recovery;
  }

  private getMeleeActiveStart(stage: MeleeAttackStage) {
    if (stage === 3) return this.thirdAttack.activeStart;
    return stage === 2 ? this.secondAttack.activeStart : this.firstAttack.startup;
  }

  private getMeleeActiveEnd(stage: MeleeAttackStage) {
    if (stage === 3) return this.thirdAttack.activeEnd;
    return stage === 2 ? this.secondAttack.activeEnd : this.firstAttack.startup + this.firstAttack.active;
  }

  private getCurrentMeleeAttackConfig() {
    if (this.player.attackStage === 3) return this.thirdAttack;
    if (this.player.attackStage === 2) return this.secondAttack;
    return this.firstAttack;
  }

  private getFrameLungeCellsAt(frameDurations: number[], frameLungeCells: number[], time: number) {
    let elapsed = 0;
    let cells = 0;
    for (let i = 0; i < frameDurations.length; i += 1) {
      const duration = frameDurations[i];
      const frameStart = elapsed;
      const frameEnd = elapsed + duration;
      if (time >= frameEnd) {
        cells += frameLungeCells[i];
      } else if (time > frameStart) {
        const ratio = this.clamp((time - frameStart) / duration, 0, 1);
        cells += frameLungeCells[i] * ratio;
        break;
      } else {
        break;
      }
      elapsed = frameEnd;
    }
    return cells;
  }

  private updateEnemyRoster(dt: number) {
    for (const enemy of this.enemies) {
      if (!enemy.alive) {
        enemy.deathTimer = Math.max(0, enemy.deathTimer - dt);
        continue;
      }
      enemy.hit = Math.max(0, enemy.hit - dt);
      this.updateEnemyKnock(enemy, dt);

      const dx = this.player.x - enemy.x;
      const dist = Math.abs(dx);
      const dir = Math.sign(dx) || enemy.facing || 1;
      const config = this.enemyConfigs[enemy.type];
      enemy.facing = dir;
      enemy.attackCd = Math.max(0, enemy.attackCd - dt);

      if (this.updateEnemyAction(enemy, dt)) {
        enemy.vx *= Math.pow(0.08, dt);
        enemy.x += this.clamp(enemy.vx, -360, 360) * dt;
        continue;
      }

      if (enemy.hit <= 0 && this.player.deadTimer <= 0) {
        this.updateEnemyBrain(enemy, config, dist, dir, dt);
      }

      enemy.vx *= Math.pow(0.015, dt);
      enemy.x += this.clamp(enemy.vx, -360, 360) * dt;
      enemy.x = this.clamp(enemy.x, 160, this.worldWidth - 140);
      if (enemy.type === 'inkSpirit') {
        enemy.y = 88 + Math.sin(this.time * 2.6 + enemy.x * 0.01) * 18;
      }
    }

    if (this.enemies.every((enemy) => !enemy.alive && enemy.deathTimer <= 0)) {
      this.seedWave();
    }
  }

  private updateEnemyBrain(enemy: Enemy, config: EnemyConfig, dist: number, dir: number, dt: number) {
    const attackStartRange = config.attackStartRange ?? config.attackRange;

    if (enemy.type === 'inkSpirit') {
      if (dist < 230) enemy.vx -= dir * config.speed * 3.2 * dt;
      else if (dist > 390) enemy.vx += dir * config.speed * 2.8 * dt;
      else enemy.vx += Math.sin(this.time * 1.7 + enemy.x) * 18 * dt;
      if (dist < config.attackRange && enemy.attackCd <= 0) this.startEnemyAction(enemy, 'spiritShot', 0.48);
      return;
    }

    if (enemy.type === 'bambooAssassin' && dist < config.attackRange && enemy.attackCd <= 0) {
      enemy.warningX = this.player.x - dir * 112;
      this.effects.push({ type: 'leafWarning', x: enemy.warningX, y: 62, facing: dir, life: 0.52, maxLife: 0.52, radius: 90 });
      this.startEnemyAction(enemy, 'assassinStrike', 0.62);
      return;
    }

    if (enemy.type === 'ghostMonk' && dist < config.attackRange && enemy.attackCd <= 0) {
      enemy.warningX = this.player.x;
      this.effects.push({ type: 'groundWarning', x: enemy.warningX, y: 0, facing: dir, life: 0.68, maxLife: 0.68, radius: 130 });
      this.startEnemyAction(enemy, 'monkSlam', 0.82);
      return;
    }

    if (enemy.type === 'steleSwordGuard' && dist < config.attackRange && enemy.attackCd <= 0) {
      enemy.warningX = enemy.x + dir * 150;
      this.effects.push({ type: 'groundWarning', x: enemy.warningX, y: 0, facing: dir, life: 0.58, maxLife: 0.58, radius: 190 });
      this.startEnemyAction(enemy, 'steleWave', 0.66);
      return;
    }

    if (enemy.type === 'brokenSwordPuppet' && dist < config.attackRange && enemy.attackCd <= 0) {
      enemy.warningX = enemy.x + dir * 74;
      this.effects.push({ type: 'groundWarning', x: enemy.warningX, y: 0, facing: dir, life: 0.58, maxLife: 0.58, radius: 140 });
      this.startEnemyAction(enemy, 'puppetSlam', 0.76);
      return;
    }

    if (enemy.type === 'bambooGhost' && dist < attackStartRange && enemy.attackCd <= 0) {
      enemy.warningX = enemy.x;
      enemy.vx = 0;
      this.effects.push({ type: 'thrustWarning', x: enemy.x, y: enemy.y + 48, facing: dir, life: 0.62, maxLife: 0.62, radius: config.attackRange });
      this.startEnemyAction(enemy, 'thrust', 0.95);
      return;
    }

    if (dist > attackStartRange) {
      enemy.vx += dir * config.speed * 4.2 * dt;
      return;
    }

    enemy.vx *= Math.pow(0.04, dt);
    if (enemy.attackCd <= 0) {
      const slashDuration = enemy.type === 'shanmenSoldier' ? 0.42 : 0.28;
      this.startEnemyAction(enemy, enemy.type === 'inkArmorGeneral' ? 'generalStrike' : 'slash', enemy.type === 'inkArmorGeneral' ? 0.42 : slashDuration);
    }
  }

  private startEnemyAction(enemy: Enemy, state: string, duration: number) {
    const config = this.enemyConfigs[enemy.type];
    enemy.state = state;
    enemy.actionTimer = duration;
    enemy.actionDuration = duration;
    enemy.strikeDone = false;
    enemy.attackCd = config.cooldown;
  }

  private updateEnemyAction(enemy: Enemy, dt: number) {
    if (enemy.actionTimer <= 0) return false;
    const config = this.enemyConfigs[enemy.type];
    enemy.actionTimer = Math.max(0, enemy.actionTimer - dt);
    const progress = this.clamp(1 - enemy.actionTimer / Math.max(0.001, enemy.actionDuration), 0, 1);
    const elapsed = enemy.actionDuration - enemy.actionTimer;
    const dir = enemy.facing || 1;

    if (enemy.state === 'thrust' && enemy.type === 'bambooGhost') {
      const lungeStart = 0.62;
      const lungeDuration = 0.2;
      if (elapsed >= lungeStart) {
        const t = this.clamp((elapsed - lungeStart) / lungeDuration, 0, 1);
        const eased = 1 - Math.pow(1 - t, 2);
        enemy.x = this.clamp(enemy.warningX + dir * config.attackRange * eased, 160, this.worldWidth - 160);
      }
    } else if (enemy.state === 'thrust' && progress > 0.18 && progress < 0.72) {
      enemy.vx += dir * 1700 * dt;
    }
    if (enemy.state === 'assassinStrike' && progress > 0.44 && !enemy.strikeDone) {
      enemy.x = this.clamp(enemy.warningX, 160, this.worldWidth - 160);
      this.effects.push({ type: 'enemySlash', x: enemy.x, y: enemy.y + 52, facing: dir, life: 0.24, maxLife: 0.24, radius: 120 });
      this.damagePlayer(config.damage, enemy.x, 115, 82);
      enemy.strikeDone = true;
    }
    if (enemy.state === 'spiritShot' && progress > 0.56 && !enemy.strikeDone) {
      this.spawnEnemyProjectile(enemy, config.damage);
      enemy.strikeDone = true;
    }
    if (enemy.state === 'monkSlam') {
      enemy.y = Math.max(0, Math.sin(progress * Math.PI) * 145);
      if (progress > 0.72 && !enemy.strikeDone) {
        enemy.y = 0;
        this.effects.push({ type: 'slam', x: enemy.warningX, y: 0, facing: dir, life: 0.32, maxLife: 0.32, radius: 145 });
        this.damagePlayer(config.damage, enemy.warningX, 150, 105);
        enemy.strikeDone = true;
      }
    }
    if (enemy.state === 'puppetSlam' && progress > 0.62 && !enemy.strikeDone) {
      this.effects.push({ type: 'slam', x: enemy.warningX, y: 0, facing: dir, life: 0.36, maxLife: 0.36, radius: 155 });
      this.damagePlayer(config.damage, enemy.warningX, 145, 92);
      enemy.strikeDone = true;
    }
    if (enemy.state === 'steleWave' && progress > 0.58 && !enemy.strikeDone) {
      this.effects.push({ type: 'swordWave', x: enemy.x + dir * 145, y: 0, facing: dir, life: 0.42, maxLife: 0.42, radius: 240 });
      this.damagePlayer(config.damage, enemy.x + dir * 145, 240, 92);
      enemy.strikeDone = true;
    }
    const canStrike = enemy.state === 'thrust' && enemy.type === 'bambooGhost'
      ? elapsed >= 0.72
      : progress > 0.48;
    if ((enemy.state === 'slash' || enemy.state === 'generalStrike' || enemy.state === 'thrust') && canStrike && !enemy.strikeDone) {
      const hitRange = enemy.state === 'thrust'
        ? (enemy.type === 'bambooGhost' ? config.attackRange : 118)
        : enemy.type === 'shanmenSoldier'
          ? config.attackRange
          : 92;
      if (enemy.type !== 'shanmenSoldier') {
        this.effects.push({ type: 'enemySlash', x: enemy.x, y: enemy.y + 45, facing: dir, life: 0.24, maxLife: 0.24, radius: hitRange });
      }
      this.damagePlayer(config.damage, enemy.x, hitRange, 90);
      enemy.strikeDone = true;
    }

    if (enemy.actionTimer <= 0) {
      enemy.state = 'idle';
      if (enemy.type !== 'inkSpirit') enemy.y = 0;
      return false;
    }
    return true;
  }

  private spawnEnemyProjectile(enemy: Enemy, damage: number) {
    const dir = Math.sign(this.player.x - enemy.x) || enemy.facing || 1;
    this.projectiles.push({
      x: enemy.x + dir * 34,
      y: enemy.y + 58,
      vx: dir * 420,
      life: 1.25,
      owner: 'enemy',
      damage,
      radius: 28,
      color: new Color(88, 248, 235, 230),
      hit: new Set<Enemy>(),
    });
  }

  private damagePlayer(damage: number, sourceX: number, horizontalRange: number, verticalRange: number) {
    if (this.player.invuln > 0 || this.player.deadTimer > 0) return;
    if (Math.abs(this.player.x - sourceX) > horizontalRange || Math.abs(this.player.y) > verticalRange) return;
    this.player.hp = Math.max(0, this.player.hp - damage);
    this.player.invuln = 0.42;
    this.player.hurt = this.hurtDuration;
    this.player.skill = 0;
    this.player.attacking = 0;
    this.player.meleeAttack = false;
    this.player.combo = 0;
    this.player.vx += Math.sign(this.player.x - sourceX || 1) * 180;
    this.shake = Math.max(this.shake, damage >= 65 ? 14 : 10);
    this.addText(String(damage), this.player.x, this.player.y + 96, new Color(243, 208, 201), damage >= 65 ? 35 : 28);
    if (this.player.hp <= 0) {
      this.player.deadTimer = this.deathResetDelay;
      this.player.hurt = 0;
      this.player.skill = 0;
      this.player.dash = 0;
      this.player.vx = 0;
      this.player.vy = 0;
      this.addText('再入江湖', this.player.x, this.player.y + 130, new Color(255, 242, 224), 40);
    }
  }

  private updateEnemies(dt: number) {
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      enemy.hit = Math.max(0, enemy.hit - dt);
      this.updateEnemyKnock(enemy, dt);
      const dx = this.player.x - enemy.x;
      const dist = Math.abs(dx);
      const speed = this.enemyConfigs[enemy.type].speed;

      if (enemy.hit <= 0 && this.player.deadTimer <= 0) {
        if (dist > 64) {
          enemy.vx += Math.sign(dx) * speed * 4.5 * dt;
        } else {
          enemy.vx *= Math.pow(0.04, dt);
          enemy.attackCd -= dt;
          if (enemy.attackCd <= 0) {
            enemy.attackCd = this.enemyConfigs[enemy.type].cooldown;
            this.effects.push({ type: 'enemySlash', x: enemy.x, y: enemy.y + 45, facing: Math.sign(dx), life: 0.24, maxLife: 0.24 });
            if (this.player.invuln <= 0 && Math.abs(this.player.x - enemy.x) < 90 && Math.abs(this.player.y - enemy.y) < 90) {
              this.player.hp -= this.enemyConfigs[enemy.type].damage;
              this.player.invuln = 0.42;
              this.player.hurt = this.hurtDuration;
              this.player.skill = 0;
              this.player.attacking = 0;
              this.player.meleeAttack = false;
              this.player.combo = 0;
              this.shake = Math.max(this.shake, 11);
              this.addText('破', this.player.x, this.player.y + 96, new Color(243, 208, 201), 33);
              if (this.player.hp <= 0) {
                this.player.hp = 0;
                this.player.deadTimer = this.deathResetDelay;
                this.player.hurt = 0;
                this.player.skill = 0;
                this.player.dash = 0;
                this.player.vx = 0;
                this.player.vy = 0;
                this.addText('再入江湖', this.player.x, this.player.y + 130, new Color(255, 242, 224), 40);
              }
            }
          }
        }
      }

      enemy.vx *= Math.pow(0.015, dt);
      enemy.x += this.clamp(enemy.vx, -270, 270) * dt;
    }

    if (this.enemies.every((enemy) => !enemy.alive)) {
      this.seedWave();
      this.player.x = 420;
      this.progress = this.clamp(this.progress + 0.08, 0, 0.98);
    }
  }

  private updateEnemyKnock(enemy: Enemy, dt: number) {
    if (enemy.knockTime <= 0) return;

    const ratio = this.clamp(dt / enemy.knockTime, 0, 1);
    const step = enemy.knockRemaining * ratio;
    enemy.x += step;
    enemy.knockRemaining -= step;
    enemy.knockTime = Math.max(0, enemy.knockTime - dt);
    if (enemy.knockTime <= 0) {
      enemy.knockRemaining = 0;
    }
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const p = this.projectiles[i];
      p.x += p.vx * dt;
      p.life -= dt;
      if (p.owner === 'hero') {
        for (const enemy of this.enemies) {
          if (!enemy.alive || p.hit.has(enemy)) continue;
          if (Math.abs(enemy.x - p.x) < p.radius + enemy.radius && Math.abs(enemy.y + 55 - p.y) < 70) {
            p.hit.add(enemy);
            this.hitEnemy(enemy, p.damage, Math.sign(p.vx) * 280);
          }
        }
      } else if (Math.abs(this.player.x - p.x) < p.radius + 26 && Math.abs(this.player.y + 58 - p.y) < 64) {
        this.damagePlayer(p.damage, p.x, p.radius + 35, 90);
        p.life = 0;
        this.addParticles(p.x, this.sy(p.y, p.x), new Color(92, 246, 236, 150), 16, 0.45);
        }
      if (p.life <= 0) this.projectiles.splice(i, 1);
    }
  }

  private updateTimed(list: TimedFx[], dt: number) {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      list[i].life -= dt;
      if (list[i].life <= 0) list.splice(i, 1);
    }
  }

  private updateTexts(dt: number) {
    for (let i = this.texts.length - 1; i >= 0; i -= 1) {
      const text = this.texts[i];
      text.y += text.vy * dt;
      text.vy += 60 * dt;
      text.life -= dt;
      if (text.life <= 0) this.texts.splice(i, 1);
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy -= 460 * dt;
      p.vx *= Math.pow(0.02, dt);
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  private addText(text: string, x: number, y: number, color: Color, size: number) {
    this.texts.push({ text, x, y, vy: -42, life: 0.82, maxLife: 0.82, color, size });
  }

  private addParticles(x: number, y: number, color: Color, count: number, spread = 1) {
    for (let i = 0; i < count; i += 1) {
      this.particles.push({
        x,
        y,
        vx: this.rand(-210, 210) * spread,
        vy: this.rand(35, 240) * spread,
        r: this.rand(2, 9),
        color,
        life: this.rand(0.32, 0.82),
        maxLife: this.rand(0.5, 1),
      });
    }
  }

  private draw() {
    this.drawScene();
    this.drawActors();
    this.drawFx();
    this.drawHud();
  }

  private drawScene() {
    const g = this.sceneG;
    g.clear();
    if (this.node.getChildByName('Level1Background')) return;

    this.fillRect(g, -this.viewW / 2, -this.viewH / 2, this.viewW, this.viewH, new Color(202, 199, 190));

    for (let layer = 0; layer < 4; layer += 1) {
      const alpha = [35, 48, 64, 80][layer];
      const base = -this.viewH * (0.02 + layer * 0.06);
      const height = this.viewH * (0.16 + layer * 0.04);
      const offset = this.cameraX * (0.08 + layer * 0.06);
      g.fillColor = layer < 2 ? new Color(63, 67, 66, alpha) : new Color(14, 16, 16, alpha);
      g.moveTo(-this.viewW / 2 - 60, -this.viewH / 2);
      for (let x = -this.viewW / 2 - 60; x <= this.viewW / 2 + 80; x += 34) {
        const n =
          Math.sin((x + offset) * 0.008 + layer * 1.7) * 0.52 +
          Math.sin((x + offset) * 0.017 + layer * 0.8) * 0.24 +
          Math.sin((x + offset) * 0.032) * 0.12;
        g.lineTo(x, base - height * (0.78 + n));
      }
      g.lineTo(this.viewW / 2 + 80, -this.viewH / 2);
      g.close();
      g.fill();
    }

    g.strokeColor = new Color(17, 17, 17, 110);
    g.lineWidth = 4;
    for (let i = 0; i < 12; i += 1) {
      const x = ((i * 310 - this.cameraX * 0.48) % (this.viewW + 240)) - this.viewW / 2 - 100;
      this.strokeBezier(g, x, -this.viewH / 2, x + 20, this.viewH * 0.04, x + 8, this.viewH * 0.28);
      for (let j = 0; j < 6; j += 1) {
        const y = this.viewH * (0.26 - j * 0.08);
        this.strokeBezier(g, x + 8, y, x + 70, y - 20, x + 118, y - 7);
      }
    }

    const gy = this.groundY();
    this.fillRect(g, -this.viewW / 2, gy + 17, this.viewW, 26, new Color(6, 7, 7, 235));
    this.fillRect(g, -this.viewW / 2, gy - 1, this.viewW, 25, new Color(40, 38, 34, 245));
    for (let x = -180; x < this.worldWidth + 120; x += 120) {
      const px = this.sx(x);
      if (px < -this.viewW / 2 - 160 || px > this.viewW / 2 + 160) continue;
      this.fillRect(g, px, gy - 7 + Math.sin(x) * 2, 108, 12, new Color(9, 10, 10, 235));
      this.fillRect(g, px + 14, gy + 32, 10, 138, new Color(9, 10, 10, 235));
      this.fillRect(g, px + 82, gy + 28, 9, 112, new Color(9, 10, 10, 235));
    }
  }

  private drawActors() {
    const g = this.actorG;
    g.clear();
    const ox = this.shake ? this.rand(-this.shake, this.shake) : 0;
    const oy = this.shake ? this.rand(-this.shake, this.shake) : 0;
    g.node.setPosition(ox, oy);
    this.spriteLayer.setPosition(ox, oy);

    for (const p of this.particles) {
      const a = this.clamp(p.life / p.maxLife, 0, 1);
      const c = p.color.clone();
      c.a = Math.floor(c.a * a);
      this.ellipse(g, this.sx(p.x), p.y, p.r * (1 + (1 - a) * 1.8), p.r * 0.72, c);
    }

    let spriteIndex = 0;
    for (const enemy of this.enemies) {
      if (!enemy.alive && enemy.deathTimer <= 0) continue;
      if (this.hasEnemySpriteFrames(enemy.type)) {
        this.updateEnemySprite(enemy, spriteIndex);
        if (enemy.alive) this.drawEnemyHealth(g, enemy);
        spriteIndex += 1;
      }
    }
    for (let i = spriteIndex; i < this.enemySprites.length; i += 1) {
      this.enemySprites[i].node.active = false;
    }

    if (this.player.deadTimer <= 0 || Math.sin(this.time * 20) > -0.15) {
      if (this.heroSpritesReady) {
        this.updateHeroSprite();
      } else {
        this.hideAttackFxSprites();
      }
    } else if (this.heroSpritesReady) {
      this.heroSprite.node.active = false;
      this.hideAttackFxSprites();
    }
  }

  private updateHeroSprite() {
    const anim = this.getHeroAnim();
    const frames = this.heroFrames[anim].length ? this.heroFrames[anim] : this.heroFrames.idle;
    const frame = this.pickHeroFrame(anim, frames);
    this.heroSprite.node.active = !!frame;
    if (!frame) return;
    this.heroSprite.spriteFrame = frame;
    this.heroSprite.trim = false;
    const { width: displayWidth, height: displayHeight } = this.getHeroDisplaySize(anim, frame);
    const footPadding = this.getHeroFootPadding(frame, displayHeight);
    this.heroSprite.node.setPosition(this.sx(this.player.x), this.sy(this.player.y) + displayHeight * 0.5 - footPadding, 0);
    this.heroSprite.node.setScale(this.player.facing, 1, 1);
    this.heroSprite.node.getComponent(UITransform)?.setContentSize(displayWidth, displayHeight);
    this.updateAttackFxSprites();
  }

  private updateAttackFxSprites() {
    if (!this.player.meleeAttack || this.player.attacking <= 0) {
      this.hideAttackFxSprites();
      return;
    }

    const stage = this.player.attackStage;
    const frames = this.attackFxFrames[stage];
    const tuning = this.attackFxTuning[stage];
    const activeStart = Math.max(0, this.getMeleeActiveStart(stage) - 0.04);
    const activeEnd = this.getMeleeActiveEnd(stage) + (stage === 3 ? 0.12 : 0.1);
    const t = this.player.attackAnim;
    if (!frames.main || !frames.trail || !frames.impact || t < activeStart || t > activeEnd) {
      this.hideAttackFxSprites();
      return;
    }

    const p = this.clamp((t - activeStart) / Math.max(0.001, activeEnd - activeStart), 0, 1);
    const fade = 0.035;
    const fadeAlpha = this.clamp(Math.min((t - activeStart) / fade, (activeEnd - t) / fade, 1), 0, 1);
    const mainAlpha = Math.floor(245 * fadeAlpha * (1 - p * 0.18));
    const trailAlpha = Math.floor(150 * fadeAlpha * (1 - p * 0.36));
    const fxLift = stage === 1 ? p * 8 : 0;
    const trailAdvance = stage === 3 ? p * this.combatCell * 0.5 : p * 16;
    const mainAdvance = stage === 3 ? p * this.combatCell * 0.5 : p * 18;
    const impactAdvance = stage === 3 ? p * this.combatCell * 0.5 : 0;

    this.placeAttackFxSprite(
      this.attackFxTrailSprite,
      frames.trail,
      tuning.trailOffsetX + trailAdvance,
      tuning.trailOffsetY + fxLift,
      tuning.trailHeight,
      tuning.trailWidthScale,
      trailAlpha,
      tuning.trailAngle,
    );
    this.placeAttackFxSprite(
      this.attackFxMainSprite,
      frames.main,
      tuning.mainOffsetX + mainAdvance,
      tuning.mainOffsetY + fxLift,
      tuning.mainHeight,
      tuning.mainWidthScale,
      mainAlpha,
      tuning.mainAngle,
    );

    const impactStart = this.getMeleeActiveStart(stage) + 0.02;
    const impactEnd = this.getMeleeActiveEnd(stage) + 0.04;
    if (t >= impactStart && t <= impactEnd) {
      const impactFade = this.clamp(Math.min((t - impactStart) / 0.025, (impactEnd - t) / 0.04, 1), 0, 1);
      this.placeAttackFxSprite(
        this.attackFxImpactSprite,
        frames.impact,
        tuning.impactOffsetX + impactAdvance,
        tuning.impactOffsetY,
        tuning.impactHeight,
        1,
        Math.floor(220 * impactFade),
        0,
      );
    } else {
      this.attackFxImpactSprite.node.active = false;
    }
  }

  private hideAttackFxSprites() {
    this.attackFxTrailSprite.node.active = false;
    this.attackFxMainSprite.node.active = false;
    this.attackFxImpactSprite.node.active = false;
  }

  private placeAttackFxSprite(
    sprite: Sprite,
    frame: SpriteFrame,
    offsetX: number,
    offsetY: number,
    displayHeight: number,
    widthScale: number,
    alpha: number,
    angle: number,
  ) {
    const sourceWidth = Math.max(1, frame.rect.width || frame.originalSize.width || 1);
    const sourceHeight = Math.max(1, frame.rect.height || frame.originalSize.height || 1);
    const displayWidth = displayHeight * (sourceWidth / sourceHeight) * widthScale;
    sprite.node.active = alpha > 0;
    if (!sprite.node.active) return;
    sprite.node.setSiblingIndex(this.spriteLayer.children.length - 1);
    sprite.spriteFrame = frame;
    sprite.trim = false;
    sprite.color = new Color(255, 255, 255, this.clamp(alpha, 0, 255));
    sprite.node.angle = angle * this.player.attackFacing;
    sprite.node.setPosition(
      this.sx(this.player.x) + this.player.attackFacing * offsetX,
      this.sy(this.player.y, this.player.x) + offsetY,
      0,
    );
    sprite.node.setScale(this.player.attackFacing, 1, 1);
    sprite.node.getComponent(UITransform)?.setContentSize(displayWidth, displayHeight);
  }

  private getHeroDisplaySize(anim: HeroAnim, frame: SpriteFrame) {
    const sourceWidth = Math.max(1, frame.originalSize.width || frame.rect.width || 1);
    const sourceHeight = Math.max(1, frame.originalSize.height || frame.rect.height || 1);
    const height = anim === 'attack3'
      ? this.thirdAttackSpriteHeight
      : anim === 'attack' || anim === 'attack2'
      ? this.normalizedAttackSpriteHeight
      : anim === 'dash' || anim === 'hurt' || anim === 'death' || anim === 'skill'
        ? this.fullActionSpriteHeight
      : anim === 'jump' || anim === 'fall'
        ? this.jumpSpriteHeight
        : anim === 'land'
          ? this.landSpriteHeight
          : 173;
    return {
      width: height * (sourceWidth / sourceHeight),
      height,
    };
  }

  private getHeroFootPadding(frame: SpriteFrame, displayHeight: number) {
    const sourceHeight = Math.max(1, frame.originalSize.height || frame.rect.height || 1);
    const frameName = frame.name.replace(/\.png$/, '');
    const bottomMargin = this.heroFootBottomMargins[frameName] ?? 24;
    return bottomMargin * (displayHeight / sourceHeight);
  }

  private getSpriteFootPadding(frame: SpriteFrame, displayHeight: number, fallbackBottomMargin: number) {
    const sourceHeight = Math.max(1, frame.originalSize.height || frame.rect.height || 1);
    const rectHeight = Math.max(1, frame.rect.height || sourceHeight);
    const bottomMargin = Math.max(0, sourceHeight - (frame.rect.y + rectHeight));
    return (bottomMargin || fallbackBottomMargin) * (displayHeight / sourceHeight);
  }

  private getEnemyFootOffset(type: EnemyType, anim: EnemyAnim, config: EnemyConfig) {
    if (type !== 'shanmenSoldier') return config.footOffset ?? 0;
    return this.shanmenSoldierFootOffset
      + (anim === 'idle' ? this.shanmenSoldierIdleFootOffset : 0)
      + (anim === 'walk' ? this.shanmenSoldierWalkFootOffset : 0)
      + (anim === 'attack' ? this.shanmenSoldierAttackFootOffset : 0);
  }

  private getEnemyVisualOffset(type: EnemyType) {
    if (type !== 'shanmenSoldier' || !this.shanmenSoldierVisualOffsetNode) {
      return { x: 0, y: 0 };
    }
    const position = this.shanmenSoldierVisualOffsetNode.position;
    return { x: position.x, y: position.y };
  }

  private getEnemyFrameVisualOffsetY(type: EnemyType, anim: EnemyAnim, frame: SpriteFrame) {
    if (type !== 'shanmenSoldier') return 0;
    if (anim === 'idle') return 2;
    if (anim !== 'attack') return 0;
    const frameName = frame.name.replace(/\.png$/, '');
    if (frameName === 'attack_01' || frameName === 'attack_02') return 25;
    if (frameName === 'attack_03' || frameName === 'attack_04') return 25;
    return 0;
  }

  private pickHeroFrame(anim: HeroAnim, frames: SpriteFrame[]) {
    if (!frames.length) return null;
    if (anim === 'attack') return frames[Math.min(frames.length - 1, Math.floor(this.player.attackAnim * this.getHeroFps(anim)))];
    if (anim === 'attack2') return frames[this.getFrameIndexByDurations(this.player.attackAnim, this.secondAttack.frameDurations, frames.length)];
    if (anim === 'attack3') return frames[this.getFrameIndexByDurations(this.player.attackAnim, this.thirdAttack.frameDurations, frames.length)];
    if (anim === 'hurt') return frames[Math.min(frames.length - 1, Math.floor((this.hurtDuration - this.player.hurt) * this.getHeroFps(anim)))];
    if (anim === 'death') return frames[Math.min(frames.length - 1, Math.floor((this.deathResetDelay - this.player.deadTimer) * this.getHeroFps(anim)))];
    if (anim === 'skill') return frames[Math.min(frames.length - 1, Math.floor((this.skillDuration - this.player.skill) * this.getHeroFps(anim)))];
    if (anim === 'jump' && frames.length > 1) return frames[this.player.jumpStart > 0 ? 0 : 1];
    if (anim === 'fall' && frames.length > 1) return frames[this.player.fallStart > 0 ? 0 : 1];
    if (anim === 'land' && frames.length > 1) return frames[this.player.land > 0.09 ? 0 : 1];
    return frames[Math.floor(this.time * this.getHeroFps(anim)) % frames.length];
  }

  private getFrameIndexByDurations(time: number, durations: number[], frameCount: number) {
    let elapsed = 0;
    for (let i = 0; i < Math.min(durations.length, frameCount); i += 1) {
      elapsed += durations[i];
      if (time < elapsed) return i;
    }
    return Math.max(0, frameCount - 1);
  }

  private updateEnemySprite(enemy: Enemy, index: number) {
    const sprite = this.enemySprites[index];
    if (!sprite) return;
    const anim = this.getEnemyAnim(enemy);
    const frames = this.enemyFrames[enemy.type][anim].length
      ? this.enemyFrames[enemy.type][anim]
      : this.enemyFrames[enemy.type].idle;
    const frame = this.pickEnemyFrame(enemy, anim, frames, index);
    sprite.node.active = !!frame;
    if (!frame) return;
    const config = this.enemyConfigs[enemy.type];
    const sourceWidth = Math.max(1, frame.originalSize.width || frame.rect.width || 1);
    const sourceHeight = Math.max(1, frame.originalSize.height || frame.rect.height || 1);
    const displayHeight = config.spriteHeight * (anim === 'attack' ? (config.attackSpriteScale ?? 1) : 1);
    const displayWidth = displayHeight * (sourceWidth / sourceHeight);
    const footPadding = this.getSpriteFootPadding(frame, displayHeight, 8)
      + this.getEnemyFootOffset(enemy.type, anim, config);
    const visualOffset = this.getEnemyVisualOffset(enemy.type);
    const frameOffsetY = this.getEnemyFrameVisualOffsetY(enemy.type, anim, frame);
    sprite.spriteFrame = frame;
    sprite.trim = false;
    sprite.node.setPosition(
      this.sx(enemy.x) + visualOffset.x,
      this.sy(enemy.y, enemy.x) + displayHeight * 0.5 - footPadding + visualOffset.y + frameOffsetY,
      0,
    );
    const scaleX = anim === 'walk' && Math.abs(enemy.vx) > 16
      ? enemy.type === 'bambooGhost'
        ? (enemy.vx > 0 ? -1 : 1)
        : (enemy.vx > 0 ? 1 : -1)
      : anim === 'attack' && enemy.type === 'bambooGhost'
        ? (enemy.facing > 0 ? 1 : -1)
      : anim === 'attack' && enemy.type === 'shanmenSoldier' && this.shanmenSoldierSwapAttackFacing
        ? (enemy.facing > 0 ? 1 : -1)
        : (enemy.facing > 0 ? -1 : 1);
    sprite.node.setScale(scaleX, 1, 1);
    sprite.node.getComponent(UITransform)?.setContentSize(displayWidth, displayHeight);
  }

  private getEnemyAnim(enemy: Enemy): EnemyAnim {
    if (!enemy.alive) return 'death';
    if (enemy.hit > 0) return 'hurt';
    if (enemy.actionTimer > 0) return 'attack';
    if (Math.abs(enemy.vx) > 16 || enemy.type === 'inkSpirit') return 'walk';
    return 'idle';
  }

  private pickEnemyFrame(enemy: Enemy, anim: EnemyAnim, frames: SpriteFrame[], index: number) {
    if (!frames.length) return null;
    if (anim === 'attack') {
      if (enemy.type === 'bambooGhost' && enemy.state === 'thrust') {
        const elapsed = enemy.actionDuration - enemy.actionTimer;
        if (elapsed < 0.12) return frames[0];
        if (elapsed < 0.62) return frames[Math.min(1, frames.length - 1)];
        if (elapsed < 0.78) return frames[Math.min(2, frames.length - 1)];
        return frames[Math.min(3, frames.length - 1)];
      }
      const progress = this.clamp(1 - enemy.actionTimer / Math.max(0.001, enemy.actionDuration), 0, 1);
      return frames[Math.min(frames.length - 1, Math.floor(progress * frames.length))];
    }
    if (anim === 'hurt') {
      const progress = this.clamp(1 - enemy.hit / 0.24, 0, 1);
      return frames[Math.min(frames.length - 1, Math.floor(progress * frames.length))];
    }
    if (anim === 'death') {
      const progress = this.clamp(1 - enemy.deathTimer / 0.68, 0, 1);
      return frames[Math.min(frames.length - 1, Math.floor(progress * frames.length))];
    }
    const fps = anim === 'walk' ? 8 : 5;
    return frames[Math.floor((this.time * fps + index) % frames.length)];
  }

  private getHeroAnim(): HeroAnim {
    if (this.player.deadTimer > 0) return 'death';
    if (this.player.hurt > 0) return 'hurt';
    if (this.player.dash > 0) return 'dash';
    if (this.player.skill > 0) return 'skill';
    if (this.player.attacking > 0) {
      if (!this.player.meleeAttack) return 'skill';
      if (this.player.meleeAttack && this.player.attackStage === 3) return 'attack3';
      if (this.player.meleeAttack && this.player.attackStage === 2) return 'attack2';
      return 'attack';
    }
    if (this.player.y > 1) return this.player.vy >= 0 ? 'jump' : 'fall';
    if (this.player.land > 0) return 'land';
    if (Math.abs(this.player.vx) > 40) return 'run';
    return 'idle';
  }

  private getHeroFps(anim: HeroAnim) {
    if (anim === 'attack') return 16;
    if (anim === 'run' || anim === 'dash') return 14;
    if (anim === 'hurt') return 15;
    if (anim === 'death') return 7;
    if (anim === 'skill') return 12;
    if (anim === 'land') return 12;
    if (anim === 'jump') return 7;
    if (anim === 'fall') return 7;
    return 6;
  }

  private drawFx() {
    const g = this.fxG;
    g.clear();
    g.node.setPosition(this.actorG.node.position);
    for (const effect of this.effects) {
      const t = 1 - effect.life / effect.maxLife;
      if (effect.type === 'enemySlash') {
        g.strokeColor = new Color(145, 18, 20, Math.floor(220 * (1 - t)));
        g.lineWidth = 5 + (effect.radius ?? 80) * 0.02;
        g.arc(this.sx(effect.x), this.sy(effect.y, effect.x), effect.radius ?? 72, -0.5, 0.6, false);
        g.stroke();
      } else if (effect.type === 'thrustWarning') {
        g.strokeColor = new Color(102, 250, 239, Math.floor(180 * (1 - t)));
        g.lineWidth = 3;
        this.strokeLine(g, this.sx(effect.x), this.sy(effect.y, effect.x), this.sx(effect.x) + effect.facing * (effect.radius ?? 120), this.sy(effect.y + 8, effect.x), g.strokeColor, 3);
      } else if (effect.type === 'leafWarning') {
        const alpha = Math.floor(190 * (1 - t));
        for (let i = 0; i < 7; i += 1) {
          const lx = this.sx(effect.x) + Math.sin(i * 2.1 + t * 8) * (effect.radius ?? 80) * 0.55;
          const ly = this.sy(effect.y, effect.x) + Math.cos(i * 1.7 + t * 6) * 35;
          this.ellipse(g, lx, ly, 10, 3, new Color(104, 247, 228, alpha));
        }
      } else if (effect.type === 'groundWarning') {
        this.ellipseStroke(g, this.sx(effect.x), this.sy(4, effect.x), effect.radius ?? 120, 18, new Color(231, 38, 50, Math.floor(170 * (1 - t))), 4);
      } else if (effect.type === 'swordWave') {
        g.strokeColor = new Color(104, 247, 238, Math.floor(225 * (1 - t)));
        g.lineWidth = 8 * (1 - t) + 2;
        const sx = this.sx(effect.x);
        const sy = this.sy(34, effect.x);
        this.strokeCubic(g, sx - effect.facing * 150, sy + 35, sx - effect.facing * 50, sy - 42, sx + effect.facing * 70, sy + 42, sx + effect.facing * 170, sy - 12);
      } else if (effect.type === 'slam') {
        this.ellipseStroke(g, this.sx(effect.x), this.sy(8, effect.x), (effect.radius ?? 140) * (0.7 + t * 0.5), 20 + t * 24, new Color(230, 244, 241, Math.floor(205 * (1 - t))), 8 * (1 - t) + 2);
      } else if (effect.type === 'inkMist') {
        const alpha = Math.floor(160 * (1 - t));
        for (let i = 0; i < 10; i += 1) {
          this.ellipse(g, this.sx(effect.x) + Math.sin(i * 1.9) * (effect.radius ?? 70) * t, this.sy(effect.y, effect.x) + Math.cos(i * 2.3) * 28 * t, 18 + i % 3 * 6, 10, new Color(2, 3, 3, alpha));
        }
      } else if (effect.type === 'ring') {
        g.strokeColor = new Color(103, 253, 244, Math.floor(205 * (1 - t)));
        g.lineWidth = 7 * (1 - t);
        this.ellipseStroke(g, this.sx(effect.x), this.sy(effect.y, effect.x), 70 + t * 115, 20 + t * 30, g.strokeColor);
      } else if (effect.type === 'afterimage') {
        this.drawHero(g, effect.x - effect.facing * 80 * t, effect.y, effect.facing, Math.floor(105 * (1 - t)));
      } else if (effect.type === 'ultimate') {
        g.strokeColor = new Color(255, 255, 255, Math.floor(235 * (1 - t)));
        g.lineWidth = 18 * (1 - t) + 3;
        for (let i = 0; i < 5; i += 1) {
          const y = this.sy(effect.y, effect.x) - 85 + i * 42;
          this.strokeCubic(g, this.sx(effect.x) - 360, y + Math.sin(t * 5 + i) * 24, this.sx(effect.x) - 120, y - 65, this.sx(effect.x) + 120, y + 60, this.sx(effect.x) + 360, y - 18);
        }
      }
    }

    for (const p of this.projectiles) {
      const alpha = Math.floor(240 * this.clamp(p.life / 0.85, 0, 1));
      const color = p.color.clone();
      color.a = alpha;
      this.ellipseStroke(g, this.sx(p.x), this.sy(p.y, p.x), p.owner === 'hero' ? 74 : 30, p.owner === 'hero' ? 22 : 24, color, p.owner === 'hero' ? 9 : 5);
    }

    for (const text of this.texts) {
      const alpha = this.clamp(text.life / text.maxLife, 0, 1);
      const node = this.helpLabel.node;
      void node;
      g.fillColor = new Color(17, 17, 17, Math.floor(255 * alpha));
      this.drawPseudoText(g, text.text, this.sx(text.x) + 3, this.sy(text.y, text.x) + 3, text.size, g.fillColor);
      const c = text.color.clone();
      c.a = Math.floor(255 * alpha);
      this.drawPseudoText(g, text.text, this.sx(text.x), this.sy(text.y, text.x), text.size, c);
    }
  }

  private drawHud() {
    const g = this.hudG;
    g.clear();
    g.node.setPosition(0, 0);
    const left = -this.viewW / 2 + 56;
    const top = this.viewH / 2 - 54;

    this.ellipse(g, left + 30, top - 22, 54, 54, new Color(7, 8, 8, 240));
    this.ellipse(g, left + 30, top - 22, 32, 32, new Color(28, 57, 55, 255));
    this.ellipse(g, left + 24, top + 3, 13, 14, new Color(213, 192, 164, 255));
    this.fillRect(g, left + 4, top - 70, 26, 24, new Color(12, 12, 12, 240));

    this.drawBar(g, left + 92, top, 310, 18, this.player.hp / this.player.maxHp, new Color(224, 24, 37), new Color(123, 7, 13));
    this.drawBar(g, left + 92, top - 28, 280, 16, this.player.qi / this.player.maxQi, new Color(81, 231, 220), new Color(22, 117, 111));

    this.hpLabel.node.setPosition(left + 235, top + 1, 0);
    this.hpLabel.string = `${Math.ceil(this.player.hp)} / ${this.player.maxHp}`;
    this.qiLabel.node.setPosition(left + 220, top - 28, 0);
    this.qiLabel.string = `${Math.floor(this.player.qi)} / ${this.player.maxQi}`;

    this.drawCharges(g, left + 105, top - 58, Math.floor(this.player.qi / 25));
    this.drawPoem(g);
    this.drawMap(g);
    this.drawSkillDock(g);
    this.drawCombo(g);

    this.soulLabel.node.setPosition(this.viewW / 2 - 108, this.viewH / 2 - 40, 0);
    this.soulLabel.string = `${this.souls}`;
    this.progressLabel.node.setPosition(this.viewW / 2 - 88, this.viewH / 2 - 182, 0);
    this.progressLabel.string = `青云崖 ${Math.round(this.progress * 100)}%`;
    this.helpLabel.node.setPosition(0, -this.viewH / 2 + 24, 0);
  }

  private drawHero(g: Graphics, x: number, y: number, facing: number, alpha = 255) {
    const sx = this.sx(x);
    const sy = this.sy(y, x);
    const f = facing;
    this.ellipse(g, sx, sy + 8, 52, 12, new Color(0, 0, 0, Math.floor(alpha * 0.2)));
    this.strokeBezier(g, sx - 18 * f, sy + 46, sx - 65 * f, sy + 76, sx - 95 * f, sy + 58, new Color(13, 14, 14, alpha), 11);
    this.strokeBezier(g, sx - 16 * f, sy + 43, sx - 70 * f, sy + 28, sx - 104 * f, sy + 48, new Color(13, 14, 14, alpha), 7);
    this.ellipse(g, sx, sy + 28, 23, 33, new Color(17, 17, 17, alpha));
    this.ellipse(g, sx + 7 * f, sy + 68, 23, 21, new Color(217, 192, 164, alpha));
    this.ellipse(g, sx + 3 * f, sy + 79, 31, 21, new Color(9, 9, 9, alpha));
    this.ellipse(g, sx - 8 * f, sy + 79, 39, 13, new Color(9, 9, 9, alpha));
    this.ellipse(g, sx + 12 * f, sy + 70, 3, 3, new Color(23, 23, 23, alpha));
    this.ellipse(g, sx + 24 * f, sy + 68, 3, 3, new Color(23, 23, 23, alpha));
    this.strokeLine(g, sx + 6 * f, sy + 18, sx - 22 * f, sy - 2, new Color(19, 47, 48, alpha), 9);
    this.strokeLine(g, sx + 12 * f, sy + 17, sx + 42 * f, sy, new Color(19, 47, 48, alpha), 9);
    this.strokeLine(g, sx + 20 * f, sy + 40, sx + 108 * f, sy + 57, new Color(192, 255, 249, alpha), 4);
  }

  private drawEnemy(g: Graphics, enemy: Enemy) {
    const sx = this.sx(enemy.x);
    const sy = this.sy(enemy.y, enemy.x);
    const config = this.enemyConfigs[enemy.type];
    const scale = config.scale;
    const dir = enemy.facing || (this.player.x >= enemy.x ? 1 : -1);
    const alpha = enemy.hit > 0 ? 200 : 255;
    const cyan = new Color(72, 227, 217, alpha);
    const dark = new Color(10, 11, 11, alpha);
    const armor = new Color(32, 36, 36, alpha);
    this.ellipse(g, sx, sy + 8, 38 * scale, 9 * scale, new Color(0, 0, 0, 70));

    if (enemy.type === 'inkSpirit') {
      this.ellipse(g, sx, sy + 58 * scale, 24 * scale, 28 * scale, new Color(20, 45, 45, Math.floor(alpha * 0.8)));
      this.ellipse(g, sx + 5 * dir * scale, sy + 64 * scale, 9 * scale, 12 * scale, new Color(118, 251, 241, alpha));
      this.strokeBezier(g, sx - 18 * dir * scale, sy + 34 * scale, sx - 45 * dir * scale, sy + 8 * scale, sx - 18 * dir * scale, sy - 12 * scale, new Color(85, 240, 229, Math.floor(alpha * 0.65)), 5);
      this.drawEnemyHealth(g, enemy);
      return;
    }

    if (enemy.type === 'brokenSwordPuppet') {
      for (let i = 0; i < 5; i += 1) {
        this.strokeLine(g, sx + (-30 + i * 16) * scale, sy + 18 * scale, sx + (-12 + i * 10) * scale, sy + 92 * scale, dark, 8);
      }
    } else if (enemy.type === 'steleSwordGuard') {
      this.fillRect(g, sx - 20 * scale, sy + 18 * scale, 40 * scale, 68 * scale, new Color(28, 41, 39, alpha));
      this.strokeLine(g, sx - 28 * scale, sy + 88 * scale, sx + 28 * scale, sy + 88 * scale, cyan, 3);
    } else if (enemy.type === 'ghostMonk') {
      for (let i = 0; i < 7; i += 1) this.ellipse(g, sx + (-24 + i * 8) * scale, sy + 54 * scale, 4 * scale, 4 * scale, new Color(120, 226, 214, alpha));
    } else if (enemy.type === 'inkArmorGeneral') {
      this.ellipse(g, sx - 22 * dir * scale, sy + 48 * scale, 18 * scale, 34 * scale, new Color(40, 49, 49, alpha));
      if (enemy.shield > 0) this.ellipseStroke(g, sx - 20 * dir * scale, sy + 50 * scale, 35 * scale, 48 * scale, new Color(94, 247, 235, 155), 4);
    } else if (enemy.type === 'bambooAssassin') {
      this.strokeBezier(g, sx - 8 * dir * scale, sy + 68 * scale, sx - 58 * dir * scale, sy + 86 * scale, sx - 85 * dir * scale, sy + 48 * scale, new Color(33, 74, 67, Math.floor(alpha * 0.8)), 6);
    }

    for (let i = 0; i < 5; i += 1) {
      this.strokeLine(g, sx + (-15 + i * 8) * dir * scale, sy + 66 * scale, sx + (-34 + i * 15) * dir * scale, sy + (100 + Math.sin(i) * 13) * scale, dark, 5 + scale);
    }
    this.ellipse(g, sx, sy + 36 * scale, 24 * scale, 31 * scale, armor);
    this.ellipse(g, sx, sy + 72 * scale, 21 * scale, 19 * scale, enemy.type === 'bambooGhost' ? new Color(132, 217, 208, Math.floor(alpha * 0.75)) : new Color(169, 201, 196, alpha));
    this.ellipse(g, sx + 8 * dir * scale, sy + 73 * scale, 4 * scale, 4 * scale, new Color(221, 255, 255, alpha));
    const weaponLength = enemy.type === 'bambooGhost' ? 95 : enemy.type === 'inkArmorGeneral' ? 72 : 58;
    this.strokeLine(g, sx + 5 * dir * scale, sy + 28 * scale, sx + weaponLength * dir * scale, sy + (enemy.type === 'bambooGhost' ? 30 : 39) * scale, cyan, enemy.type === 'inkArmorGeneral' ? 5 : 3);
    this.drawEnemyHealth(g, enemy);
  }

  private drawEnemyHealth(g: Graphics, enemy: Enemy) {
    const sx = this.sx(enemy.x);
    const sy = this.sy(enemy.y, enemy.x);
    const config = this.enemyConfigs[enemy.type];
    const scale = config.scale;
    const barW = config.hp >= 170 ? 64 : 44;
    this.fillRect(g, sx - barW / 2, sy + 112 * scale, barW, 4, new Color(0, 0, 0, 165));
    this.fillRect(g, sx - barW / 2, sy + 112 * scale, barW * this.clamp(enemy.hp / enemy.maxHp, 0, 1), 4, new Color(187, 16, 24, 255));
    if (enemy.maxShield > 0 && enemy.shield > 0) {
      this.fillRect(g, sx - barW / 2, sy + 119 * scale, barW, 3, new Color(0, 0, 0, 150));
      this.fillRect(g, sx - barW / 2, sy + 119 * scale, barW * this.clamp(enemy.shield / enemy.maxShield, 0, 1), 3, new Color(83, 239, 229, 255));
    }
  }

  private drawBar(g: Graphics, x: number, y: number, w: number, h: number, ratio: number, a: Color, b: Color) {
    this.fillRect(g, x, y, w, h, new Color(0, 0, 0, 160));
    this.fillRect(g, x + 2, y + 2, (w - 4) * this.clamp(ratio, 0, 1), h - 4, a);
    g.fillColor = b;
    g.moveTo(x + w - 45, y);
    g.lineTo(x + w + 18, y + h / 2);
    g.lineTo(x + w - 45, y + h);
    g.close();
    g.fill();
  }

  private drawCharges(g: Graphics, x: number, y: number, count: number) {
    for (let i = 0; i < Math.min(6, count); i += 1) {
      this.ellipse(g, x + i * 22, y, 6, 8, new Color(95, 245, 233, 235));
      this.ellipse(g, x + i * 22, y + 4, 2, 2, new Color(233, 255, 251, 255));
    }
  }

  private drawPoem(g: Graphics) {
    this.drawPseudoText(g, '山河如墨', -this.viewW / 2 + 70, this.viewH / 2 - 170, 30, new Color(8, 8, 8, 220), true);
    this.drawPseudoText(g, '剑意凌云', -this.viewW / 2 + 116, this.viewH / 2 - 170, 30, new Color(8, 8, 8, 220), true);
  }

  private drawMap(g: Graphics) {
    const x = this.viewW / 2 - 270;
    const y = this.viewH / 2 - 145;
    this.fillRect(g, x, y, 230, 98, new Color(5, 6, 6, 150));
    this.strokeRect(g, x, y, 230, 98, new Color(225, 216, 194, 70), 1);
    const rooms = [
      [38, 36, 48, 24],
      [82, 28, 54, 38],
      [138, 18, 42, 26],
      [180, 36, 38, 24],
    ];
    for (const [rx, ry, rw, rh] of rooms) {
      this.fillRect(g, x + rx, y + ry, rw, rh, new Color(173, 180, 162, 70));
      this.strokeRect(g, x + rx, y + ry, rw, rh, new Color(225, 222, 205, 90), 1);
    }
    this.ellipse(g, x + this.clamp(this.progress, 0.12, 0.9) * 230, y + 49 + Math.sin(this.progress * Math.PI * 2) * 13, 6, 6, new Color(255, 217, 137, 255));
  }

  private drawSkillDock(g: Graphics) {
    const labels = ['Q', 'J', 'K', 'L', 'R'];
    const keys = ['potion', 'attack', 'crescent', 'shadow', 'ultimate'] as const;
    const start = -this.viewW / 2 + 86;
    const y = -this.viewH / 2 + 68;
    for (let i = 0; i < labels.length; i += 1) {
      const x = start + i * 94;
      const cooling = this.cooldowns[keys[i]] > 0;
      this.ellipse(g, x, y, 34, 34, cooling ? new Color(25, 28, 28, 190) : new Color(7, 9, 9, 235));
      this.ellipseStroke(g, x, y, 21, 21, cooling ? new Color(120, 130, 128, 160) : new Color(82, 244, 233, 225), 3);
      this.strokeLine(g, x - 10, y - 22, x + 18, y - 6, cooling ? new Color(150, 150, 150, 160) : new Color(240, 255, 252, 255), 4);
      this.drawPseudoText(g, labels[i], x, y - 48, 18, new Color(255, 249, 233, 255));
    }
  }

  private drawCombo(g: Graphics) {
    if (this.player.combo <= 2) {
      this.comboLabel.node.active = false;
      return;
    }
    this.comboLabel.node.active = true;
    this.comboLabel.node.setPosition(this.viewW / 2 - 150, this.viewH / 2 - 250, 0);
    this.comboLabel.string = `${this.player.combo} 连击\n伤害 +${Math.min(45, Math.round(this.player.combo * 1.2))}%`;
    this.comboLabel.color = new Color(255, 255, 255);
  }

  private drawPseudoText(g: Graphics, text: string, x: number, y: number, size: number, color: Color, vertical = false) {
    g.fillColor = color;
    const chars = Array.from(text);
    chars.forEach((char, i) => {
      const cx = vertical ? x : x + (i - chars.length / 2) * size * 0.55;
      const cy = vertical ? y - i * size * 0.92 : y;
      if (char.trim() === '') return;
      const w = size * 0.36;
      const h = size * 0.72;
      g.roundRect(cx - w / 2, cy - h / 2, w, h, Math.max(2, size * 0.08));
      g.fill();
    });
  }

  private fillRect(g: Graphics, x: number, y: number, w: number, h: number, color: Color) {
    g.fillColor = color;
    g.rect(x, y, w, h);
    g.fill();
  }

  private strokeRect(g: Graphics, x: number, y: number, w: number, h: number, color: Color, width = 1) {
    g.strokeColor = color;
    g.lineWidth = width;
    g.rect(x, y, w, h);
    g.stroke();
  }

  private ellipse(g: Graphics, x: number, y: number, rx: number, ry: number, color: Color) {
    g.fillColor = color;
    g.ellipse(x, y, rx, ry);
    g.fill();
  }

  private ellipseStroke(g: Graphics, x: number, y: number, rx: number, ry: number, color: Color, width = 3) {
    g.strokeColor = color;
    g.lineWidth = width;
    g.ellipse(x, y, rx, ry);
    g.stroke();
  }

  private strokeLine(g: Graphics, x1: number, y1: number, x2: number, y2: number, color: Color, width: number) {
    g.strokeColor = color;
    g.lineWidth = width;
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  }

  private strokeBezier(g: Graphics, x1: number, y1: number, cx: number, cy: number, x2: number, y2: number, color = new Color(17, 17, 17, 110), width = 4) {
    g.strokeColor = color;
    g.lineWidth = width;
    g.moveTo(x1, y1);
    g.quadraticCurveTo(cx, cy, x2, y2);
    g.stroke();
  }

  private strokeCubic(g: Graphics, x1: number, y1: number, c1x: number, c1y: number, c2x: number, c2y: number, x2: number, y2: number) {
    g.moveTo(x1, y1);
    g.bezierCurveTo(c1x, c1y, c2x, c2y, x2, y2);
    g.stroke();
  }
}
