import { _decorator, Button, Color, Component, director, EventTouch, game, Graphics, Label, Node, resources, Sprite, SpriteFrame, UITransform } from 'cc';

const { ccclass } = _decorator;

@ccclass('MainMenuController')
export class MainMenuController extends Component {
  private readonly mainMenuNodeNames = [
    'Background',
    'BtnStart',
    'BtnContinue',
    'BtnTalents',
    'BtnGallery',
    'BtnSettings',
    'BtnQuit',
  ];

  private levelSelectRoot: Node | null = null;
  private loadingRoot: Node | null = null;
  private loadingBar: Graphics | null = null;
  private loadingStatus: Label | null = null;
  private loadingPercent: Label | null = null;
  private loadingStarted = false;
  private loadingProgress = 0;

  private readonly preloadSpriteDirs = [
    'sprites/hero/idle',
    'sprites/hero/run',
    'sprites/hero/attack',
    'sprites/hero/attack2',
    'sprites/hero/attack3',
    'sprites/hero/dash',
    'sprites/hero/hurt',
    'sprites/hero/death',
    'sprites/hero/skill',
    'sprites/hero/jump',
    'sprites/hero/fall',
    'sprites/hero/land',
    'sprites/hero/attack_effects',
    'sprites/enemy/shanmenSoldier/idle',
    'sprites/enemy/shanmenSoldier/walk',
    'sprites/enemy/shanmenSoldier/attack',
    'sprites/enemy/shanmenSoldier/hurt',
    'sprites/enemy/shanmenSoldier/death',
    'sprites/enemy/bambooGhost/idle',
    'sprites/enemy/bambooGhost/walk',
    'sprites/enemy/bambooGhost/attack',
    'sprites/enemy/bambooGhost/hurt',
    'sprites/enemy/bambooGhost/death',
    'sprites/enemy/bambooAssassin/idle',
    'sprites/enemy/bambooAssassin/walk',
    'sprites/enemy/bambooAssassin/attack',
    'sprites/enemy/bambooAssassin/hurt',
    'sprites/enemy/bambooAssassin/death',
    'sprites/enemy/inkSpirit/idle',
    'sprites/enemy/inkSpirit/walk',
    'sprites/enemy/inkSpirit/attack',
    'sprites/enemy/inkSpirit/hurt',
    'sprites/enemy/inkSpirit/death',
    'sprites/enemy/brokenSwordPuppet/idle',
    'sprites/enemy/brokenSwordPuppet/walk',
    'sprites/enemy/brokenSwordPuppet/attack',
    'sprites/enemy/brokenSwordPuppet/hurt',
    'sprites/enemy/brokenSwordPuppet/death',
    'sprites/enemy/steleSwordGuard/idle',
    'sprites/enemy/steleSwordGuard/walk',
    'sprites/enemy/steleSwordGuard/attack',
    'sprites/enemy/steleSwordGuard/hurt',
    'sprites/enemy/steleSwordGuard/death',
    'sprites/enemy/ghostMonk/idle',
    'sprites/enemy/ghostMonk/walk',
    'sprites/enemy/ghostMonk/attack',
    'sprites/enemy/ghostMonk/hurt',
    'sprites/enemy/ghostMonk/death',
    'sprites/enemy/inkArmorGeneral/idle',
    'sprites/enemy/inkArmorGeneral/walk',
    'sprites/enemy/inkArmorGeneral/attack',
    'sprites/enemy/inkArmorGeneral/hurt',
    'sprites/enemy/inkArmorGeneral/death',
  ];

  onLoad() {
    this.levelSelectRoot = this.findChild(this.node, 'LevelSelectRoot');

    this.bindButton('BtnStart', () => this.showLevelSelect());
    this.bindButton('BtnContinue', () => this.startLoadingGame());
    this.bindButton('BtnTalents', () => this.logUnavailable('Talents'));
    this.bindButton('BtnGallery', () => this.logUnavailable('Gallery'));
    this.bindButton('BtnSettings', () => this.logUnavailable('Settings'));
    this.bindButton('BtnQuit', () => {
      game.end();
    });

    this.bindButton('BtnLevelBack', () => this.showMainMenu());
    this.bindButton('BtnDepart', () => this.startLoadingGame());

    this.showMainMenu();
  }

  private showMainMenu() {
    for (const name of this.mainMenuNodeNames) {
      const node = this.findChild(this.node, name);
      if (node) node.active = true;
    }

    if (this.levelSelectRoot) {
      this.levelSelectRoot.active = false;
    }
  }

  private showLevelSelect() {
    for (const name of this.mainMenuNodeNames) {
      const node = this.findChild(this.node, name);
      if (node) node.active = false;
    }

    if (this.levelSelectRoot) {
      this.levelSelectRoot.active = true;
    }
  }

  private bindButton(name: string, handler: () => void) {
    const node = this.findChild(this.node, name);
    const button = node?.getComponent(Button);
    if (!node || !button) return;
    node.on(Button.EventType.CLICK, (_event: EventTouch) => handler(), this);
  }

  private startLoadingGame() {
    if (this.loadingStarted) return;
    this.loadingStarted = true;
    this.showLoadingPage();
    void this.loadGameResources();
  }

  private showLoadingPage() {
    if (this.loadingRoot) {
      this.loadingRoot.active = true;
      return;
    }

    const root = new Node('LoadingRoot');
    root.setParent(this.node);
    root.layer = this.node.layer;
    root.setPosition(0, 0, 0);
    root.addComponent(UITransform).setContentSize(1280, 720);
    this.loadingRoot = root;

    const bg = new Node('LoadingBackground');
    bg.setParent(root);
    bg.layer = root.layer;
    bg.addComponent(UITransform).setContentSize(1280, 720);
    const bgSprite = bg.addComponent(Sprite);
    bgSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    const levelBg = this.findChild(this.node, 'LevelMapBackground')?.getComponent(Sprite);
    if (levelBg?.spriteFrame) bgSprite.spriteFrame = levelBg.spriteFrame;
    resources.load('ui/loading/loading-bg/spriteFrame', SpriteFrame, (error, frame) => {
      if (!error && frame && bgSprite.isValid) bgSprite.spriteFrame = frame;
    });

    const veil = new Node('LoadingInkVeil');
    veil.setParent(root);
    veil.layer = root.layer;
    veil.addComponent(UITransform).setContentSize(1280, 720);
    const veilG = veil.addComponent(Graphics);
    veilG.fillColor = new Color(0, 0, 0, 68);
    veilG.fillRect(-640, -360, 1280, 720);

    this.loadingStatus = this.makeLoadingLabel(root, 'LoadingStatus', 'PREPARING', -430, -205, 18, new Color(218, 232, 225, 235));
    this.loadingPercent = this.makeLoadingLabel(root, 'LoadingPercent', '0%', 420, -205, 18, new Color(103, 253, 244, 245));

    const barNode = new Node('LoadingProgressBar');
    barNode.setParent(root);
    barNode.layer = root.layer;
    barNode.setPosition(0, -242, 0);
    barNode.addComponent(UITransform).setContentSize(920, 28);
    this.loadingBar = barNode.addComponent(Graphics);
    this.setLoadingProgress(0, 'PREPARING');
  }

  private makeLoadingLabel(root: Node, name: string, text: string, x: number, y: number, size: number, color: Color) {
    const node = new Node(name);
    node.setParent(root);
    node.layer = root.layer;
    node.setPosition(x, y, 0);
    node.addComponent(UITransform).setContentSize(260, size + 10);
    const label = node.addComponent(Label);
    label.string = text;
    label.fontSize = size;
    label.lineHeight = size + 4;
    label.color = color;
    return label;
  }

  private setLoadingProgress(value: number, status: string) {
    this.loadingProgress = Math.max(this.loadingProgress, Math.min(1, value));
    if (this.loadingStatus) this.loadingStatus.string = status;
    if (this.loadingPercent) this.loadingPercent.string = `${Math.floor(this.loadingProgress * 100)}%`;
    if (!this.loadingBar) return;

    const g = this.loadingBar;
    const w = 920;
    const h = 18;
    const fillW = Math.max(4, w * this.loadingProgress);
    g.clear();
    g.fillColor = new Color(3, 5, 5, 205);
    g.fillRect(-w * 0.5, -h * 0.5, w, h);
    g.strokeColor = new Color(229, 236, 220, 115);
    g.lineWidth = 2;
    g.rect(-w * 0.5, -h * 0.5, w, h);
    g.stroke();
    g.fillColor = new Color(67, 235, 224, 230);
    g.fillRect(-w * 0.5, -h * 0.5, fillW, h);
    g.fillColor = new Color(238, 255, 249, 105);
    g.fillRect(-w * 0.5, -h * 0.5 + 2, fillW, 4);
  }

  private async loadGameResources() {
    const units = this.preloadSpriteDirs.length + 1;
    let done = 0;

    for (const path of this.preloadSpriteDirs) {
      await this.loadSpriteDir(path, (completed, total) => {
        const local = total > 0 ? completed / total : 0;
        this.setLoadingProgress((done + local) / units, `LOADING ASSETS ${done + 1}/${this.preloadSpriteDirs.length}`);
      });
      done += 1;
      this.setLoadingProgress(done / units, `LOADING ASSETS ${done}/${this.preloadSpriteDirs.length}`);
    }

    await this.preloadGameScene((completed, total) => {
      const local = total > 0 ? completed / total : 0;
      this.setLoadingProgress((done + local) / units, 'LOADING SCENE');
    });

    this.setLoadingProgress(1, 'READY');
    director.loadScene('Game');
  }

  private loadSpriteDir(path: string, onProgress: (completed: number, total: number) => void) {
    return new Promise<void>((resolve) => {
      resources.loadDir(
        path,
        SpriteFrame,
        (completed, total) => onProgress(completed, total),
        () => resolve(),
      );
    });
  }

  private preloadGameScene(onProgress: (completed: number, total: number) => void) {
    return new Promise<void>((resolve) => {
      director.preloadScene(
        'Game',
        (completed, total) => onProgress(completed, total),
        () => resolve(),
      );
    });
  }

  private findChild(root: Node, name: string): Node | null {
    if (root.name === name) return root;
    for (const child of root.children) {
      const found = this.findChild(child, name);
      if (found) return found;
    }
    return null;
  }

  private logUnavailable(label: string) {
    console.log(`${label} will be implemented in a later menu pass.`);
  }
}
