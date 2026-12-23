// ========================================
// Canvas
// ========================================

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

// 중앙 알림: 1초간 표시한 뒤 1초 동안 서서히 사라집니다.
let gameMessageFadeTimer = null;
let gameMessageClearTimer = null;
function showGameMessage(text) {
  const message = document.getElementById("message");
  if (!message) return;
  if (gameMessageFadeTimer) clearTimeout(gameMessageFadeTimer);
  if (gameMessageClearTimer) clearTimeout(gameMessageClearTimer);
  message.style.transition = "none";
  message.style.opacity = "1";
  message.textContent = text;
  // 브라우저가 표시 상태를 먼저 반영한 다음 페이드아웃을 시작합니다.
  requestAnimationFrame(() => {
    message.style.transition = "opacity 1s ease";
    gameMessageFadeTimer = setTimeout(() => { message.style.transition = "opacity 1s ease"; message.style.opacity = "0"; }, 1000);
  });
  gameMessageClearTimer = setTimeout(() => { message.textContent = ""; }, 2000);
}

// ========================================
// 게임 변수
// ========================================

let floor = 1;
let gold = 0;
let kills = 0;

let level = 1;
let experience = 0;
let experienceToNextLevel = 30;
let pendingLevelUps = 0;
let floorEventHandled = false;

let gameRunning = false;
let gamePaused = false;

let enemies = [];
let items = [];
let enemyProjectiles = [];
let floorHazards = [];
let biomeHazardCooldown = 540;
let eventSelecting = false;
let activeDungeonEvent = null;
let countdownToEvent = false;
let eventEncounterCompleted = false;
let pendingTrialReward = false;
let bossKillsThisRun = 0;
let runRecorded = false;
let autosaveFrameCounter = 0;
let routeSelecting = false;
let nextRoomModifier = "normal";
let runOwnerId;

function runSaveKey(ownerId = DDAccount.user?.id) {
  const key = "dungeonDescentActiveRunV1";
  if (debugState.enabled) return key + ":debug";
  return ownerId ? key + ":" + ownerId : key;
}

window.addEventListener("ddaccountchange", updateResumeButton);
document.addEventListener("DOMContentLoaded", updateResumeButton);
const routeOverlay = document.getElementById("routeOverlay");
const routeChoices = document.getElementById("routeChoices");
let lastRunShardReward = 0;
let activeSynergies = [];
let activatedSynergies = new Set();

// 다음 층 카운트다운
let floorCountdownActive = false;
let floorTransition = 0;
let floorCountdownTime = 2;
// 카운트다운 종료 후 상점으로 갈지 여부
let countdownToShop = false;

// 5초를 밀리초로 저장
const FLOOR_COUNTDOWN_DURATION = 2000;

// 카운트다운 HTML 요소
const floorCountdown = document.getElementById("floorCountdown");
const countdownText = document.getElementById("countdownText");
const countdownNumber = document.getElementById("countdownNumber");
const countdownProgress = document.getElementById("countdownProgress");

// ========================================
// 플레이어
// ========================================

const player = {
  x: 400,
  y: 250,

  size: 24,

  speed: 3,

  hp: 100,
  maxHp: 100,

  damage: 25,

  attackRange: 90,

  attackSpeedMultiplier: 1,
  finalDamageMultiplier: 1,
  defense: 0,
  thirdHitBonus: 0,
  attackCount: 0,

  attackCooldown: 0,

  invincible: 0,

  direction: "down",

  attacking: false,

  attackTimer: 0,
  attackTimerMax: 12,
  attackSwingCount: 1,
  attackSwingDuration: 12,
  attackSwingIndex: -1,
  moving: false,
  facing: "down",
  attackStyle: "slash",

  // 현재 공격에서 이미 맞은 적
  hitEnemies: [],

  // 확장 콘텐츠 전투 능력치
  characterId: "knight",
  critChance: 0,
  lifeSteal: 0,
  burnChance: 0,
  goldBonusMultiplier: 1,
  flatGoldBonus: 0,
  eventGoldMultiplier: 1,
  xpMultiplier: 1,
  executeBonus: 0,
  doubleStrikeChance: 0,
  lowHpDamageBonus: 0,
  bossDamageMultiplier: 1,
  damageReduction: 0,
  healOnKill: 0,
  thornDamage: 0,
  reviveAvailable: false,
  burnTimer: 0,
  poisonTimer: 0,
  slowTimer: 0
};

// ========================================
// 능력 선택 시스템
// ========================================

let abilitySelecting = false;

const abilityOverlay = document.getElementById("abilityOverlay");

const abilityChoices = document.getElementById("abilityChoices");
const eventOverlay = document.getElementById("eventOverlay");
const eventChoices = document.getElementById("eventChoices");

// ========================================
// 상점 시스템
// ========================================

let shopSelecting = false;


const shopOverlay = document.getElementById("shopOverlay");

const shopItems = document.getElementById("shopItems");

const shopGold = document.getElementById("shopGold");

const shopPurchaseCountText = null; // 상점 전체 구매 횟수 표시 제거

const shopMessage = document.getElementById("shopMessage");

const nextFloorButton = document.getElementById("nextFloorButton");
const shopRerollButton = document.getElementById("shopRerollButton");
const shopRelicButton = document.getElementById("shopRelicButton");
let shopRerollCount = 0;

// ========================================
// 유물 및 스탯 성장
// ========================================

// 보스 처치 후 아직 보유하지 않은 유물 중 3개를 제시합니다.
const baseRelics = [
  { id: "feather", name: "질풍의 깃털", icon: "🪶", image: "images/relics/gust_feather.png", rarity: "일반", tags: ["speed", "wind"], description: "공격 속도 +12%", apply() { player.attackSpeedMultiplier *= 1.12; } },
  { id: "heart", name: "생명의 심장", icon: "❤️", image: "images/relics/life_heart.png", rarity: "일반", tags: ["life", "defense"], description: "최대 체력 +35", apply() { player.maxHp += 35; player.hp = Math.min(player.maxHp, player.hp + 35); } },
  { id: "rune", name: "파멸의 룬", icon: "🔮", image: "images/relics/ruin_rune.png", rarity: "희귀", tags: ["arcane", "damage"], description: "최종 대미지 +8%", apply() { player.finalDamageMultiplier *= 1.08; } },
  { id: "triple", name: "삼중의 맹격", icon: "⚔️", image: "images/relics/triple_strike.png", rarity: "희귀", tags: ["physical", "speed"], description: "3번째 타격 대미지 +35%", apply() { player.thirdHitBonus += 0.35; } },
  { id: "wind", name: "바람의 발걸음", icon: "👟", image: "images/relics/windstep_boots.png", rarity: "일반", tags: ["speed", "wind"], description: "이동 속도 +0.15", apply() { player.speed += 0.15; } },
  { id: "eye", name: "확장의 눈", icon: "👁️", image: "images/relics/expansion_eye.png", rarity: "일반", tags: ["range", "physical"], description: "공격 범위 +15%", apply() { player.attackRange *= 1.15; } },
  { id: "hourglass", name: "성장의 모래시계", icon: "⌛", image: "images/relics/growth_hourglass.png", rarity: "희귀", tags: ["growth", "gold"], description: "층마다 대미지 +1, 최대 체력 +4", apply() { player.hourglass = true; }, onFloor() { player.damage += 1; player.maxHp += 4; } },
  { id: "guardian", name: "철벽의 수호자", icon: "🛡️", image: "images/relics/iron_guardian.png", rarity: "일반", tags: ["defense", "life"], description: "방어력 +7", apply() { player.defense += 7; } },
];

const relics = [...baseRelics, ...EXTRA_RELICS];
let ownedRelics = [];

// 모든 유물을 획득한 뒤에는 일반 스탯 선택이 표시됩니다.
const abilities = [
  { name: "대미지 증가", icon: "⚔️", description: "공격 대미지 +10", apply() { player.damage += 10; } },
  { name: "체력 증가", icon: "❤️", description: "최대 체력 +20, 현재 체력 +20", apply() { player.maxHp += 20; player.hp = Math.min(player.maxHp, player.hp + 20); } },
  { name: "방어력 증가", icon: "🛡️", description: "방어력 +2", apply() { player.defense += 2; } },
];

// 추후 장비 등에서 활용할 수 있도록 이동 속도/공격 범위 능력 정의는 유지합니다.
const reservedAbilities = [
  { name: "이동속도 증가", icon: "👟", description: "이동속도 +0.5", apply() { player.speed += 0.5; } },
  { name: "공격 범위 증가", icon: "🗡️", description: "공격 범위 +15", apply() { player.attackRange += 15; } },
];

// ========================================
// 상점 상품 목록
// ========================================

// 상점은 능력치 상품 대신 실제 미보유 유물을 판매합니다.
function getShopPrice(product) {
  const rarityPrice = { "일반": 105, "희귀": 155 };
  const basePrice = product.basePrice || rarityPrice[product.rarity] || 130;
  const depthMultiplier = 1 + Math.max(0, floor - 1) * 0.035;
  return Math.round(basePrice * depthMultiplier / 5) * 5;
}

let currentShopProducts = [];

// ========================================
// 메인 메뉴 / 일시정지
// ========================================

const mainMenuOverlay = document.getElementById("mainMenuOverlay");
const pauseOverlay = document.getElementById("pauseOverlay");

function startGame() {
  try { localStorage.removeItem(runSaveKey()); } catch(e) {}
  updateResumeButton();
  closeMetaMenu();
  closeCodexMenu();
  mainMenuOverlay.style.display = "none";
  pauseOverlay.style.display = "none";
  const idle = document.getElementById("pauseIdle");
  if (idle) idle.style.display = "block";
  restartGame();
}

function returnToMainMenu() {
  if (typeof closeSettingsPanel === "function") closeSettingsPanel();
  gameRunning = false;
  gamePaused = false;
  abilitySelecting = false;
  shopSelecting = false;
  eventSelecting = false;
  abilityOverlay.style.display = "none";
  shopOverlay.style.display = "none";
  eventOverlay.style.display = "none";
  closeMetaMenu();
  closeCodexMenu();
  document.getElementById("gameOver").style.display = "none";
  pauseOverlay.style.display = "none";
  const idle = document.getElementById("pauseIdle");
  if (idle) idle.style.display = "block";
  mainMenuOverlay.style.display = "flex";
  renderCharacterSelection();
  updateGameBGM();
}

const exitDialog = document.getElementById("exitDialog");
const exitHint = document.getElementById("exitHint");
const resumeCountdown = document.getElementById("resumeCountdown");
const RESUME_SECONDS = 2;
let resumeAt = 0;

function confirmExit() {
  if (!gamePaused || resumeAt) return;
  exitHint.textContent = "‘아니요’를 선택하면 이어하기가 삭제되고 게임 오버와 같은 영혼 파편 보상을 받습니다.";
  exitDialog.showModal();
}

function finishExit(save) {
  if (!exitDialog.open || !gamePaused || runRecorded) return;
  if (save) {
    if (!saveActiveRun()) {
      exitHint.textContent = "저장에 실패했습니다. 저장 공간을 확인해 주세요.";
      return;
    }
  } else {
    try {
      localStorage.removeItem(runSaveKey(runOwnerId));
    } catch {
      exitHint.textContent = "이어하기를 삭제할 수 없습니다.";
      return;
    }
    runRecorded = true;
    finishRunProgress();
    updateResumeButton();
  }
  exitDialog.close();
  floorCountdown.style.display = "none";
  returnToMainMenu();
}

function resumeGame() {
  if (!gamePaused || resumeAt || exitDialog.open) return;
  closeSettingsPanel();
  closeCodexMenu();
  pauseOverlay.style.display = "none";
  resumeAt = performance.now() + RESUME_SECONDS * 1000;
  resumeCountdown.querySelector("strong").textContent = RESUME_SECONDS;
  resumeCountdown.hidden = false;
}

function updateResumeCountdown() {
  const remaining = Math.ceil((resumeAt - performance.now()) / 1000);
  if (remaining > 0) {
    const number = resumeCountdown.querySelector("strong");
    if (number.textContent !== String(remaining)) number.textContent = remaining;
    return;
  }
  resumeAt = 0;
  resumeCountdown.hidden = true;
  gamePaused = false;
  gameRunning = true;
  pauseOverlay.style.display = "none";
  const idle = document.getElementById("pauseIdle");
  if (idle) idle.style.display = "block";
  updateGameBGM();
}

document.addEventListener("keydown", function (e) {
  if (e.key !== "Escape" || document.querySelector("dialog[open]") || e.repeat) return;
  if (resumeAt) {
    resumeAt = 0;
    resumeCountdown.hidden = true;
    pauseOverlay.style.display = "flex";
    return;
  }
  e.preventDefault();

  // 이벤트/성장 선택/상점에서는 선택을 취소하지 않고, 일반 플레이만 일시정지합니다.
  if (mainMenuOverlay.style.display !== "none" ||
      document.getElementById("gameOver").style.display === "flex" ||
      abilitySelecting || shopSelecting || eventSelecting) return;

  if (gamePaused) {
    resumeGame();
  } else if (gameRunning) {
    openPauseMenu();
    updateGameBGM();
  }
});

// ========================================
// 키 입력
// ========================================

const keys = {};
const DEFAULT_KEY_BINDS = { up: "w", down: "s", left: "a", right: "d", attackUp: "arrowup", attackDown: "arrowdown", attackLeft: "arrowleft", attackRight: "arrowright" };
let keyBinds = (() => { try { return { ...DEFAULT_KEY_BINDS, ...JSON.parse(localStorage.getItem("descentKeyBinds") || "{}") }; } catch (_) { return { ...DEFAULT_KEY_BINDS }; } })();

// 이동 키
document.addEventListener("keydown", function (e) {
  if (gameRunning && (e.code === "Space" || e.key === "Shift") &&
      !abilitySelecting && !shopSelecting && !eventSelecting && !routeSelecting) {
    e.preventDefault();
    if (!e.repeat) startDash();
    return;
  }
  keys[e.key.toLowerCase()] = true;
});

document.addEventListener("keyup", function (e) {
  keys[e.key.toLowerCase()] = false;
});

// ========================================
// 방향키 공격
// ========================================

document.addEventListener("keydown", function (e) {
  if (!gameRunning) {
    return;
  }

  let direction = null;

  const pressed = e.key.toLowerCase();
  if (pressed === keyBinds.attackUp) direction = "up";
  else if (pressed === keyBinds.attackDown) direction = "down";
  else if (pressed === keyBinds.attackLeft) direction = "left";
  else if (pressed === keyBinds.attackRight) direction = "right";

  if (direction !== null) {
    e.preventDefault();

    attack(direction);
  }
});

// ========================================
// 아이템 생성
// ========================================

function createItems() {
  items = [];

  const itemCount = Math.floor(random(1, 4));

  for (let i = 0; i < itemCount; i++) {
    items.push({
      x: random(50, 750),

      y: random(50, 450),

      type: "gold", // 층 시작 시 맵에 회복 구슬은 배치하지 않음
    });
  }
}

// ========================================
// 아이템 업데이트
// ========================================

function updateItems() {
  if (abilitySelecting || shopSelecting || eventSelecting || routeSelecting) {
    return;
  }

  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];

    const dx = player.x - item.x;
    const dy = player.y - item.y;
    const distance = Math.hypot(dx, dy);

    // 층 클리어 카운트다운 동안 바닥의 전리품을 플레이어에게 빠르게 끌어당김
    if (floorCountdownActive && distance > 0) {
      const pullSpeed = Math.min(distance, Math.max(8, distance * 0.22));
      item.x += (dx / distance) * pullSpeed;
      item.y += (dy / distance) * pullSpeed;
    }

    if (distance < 25 || (floorCountdownActive && distance <= 25 + 10)) {
      // 골드

      if (item.type === "gold") {
        gold += Math.max(1, Math.ceil(5 * player.goldBonusMultiplier));
        playSound("itemPickup");
      }

      // 회복
      else {
        playSound("itemPickup");
        player.hp = Math.min(
          player.maxHp,

          player.hp + Math.ceil(player.maxHp * 0.10)
        );
      }

      items.splice(i, 1);
    }
  }
}

// ========================================
// 다음 층
// ========================================

function nextFloor() {
  // 능력 선택 / 상점 중이면 중복 실행 방지

  if (abilitySelecting || shopSelecting || eventSelecting || routeSelecting) {
    return;
  }

  floor++;
  floorTransition = 40;
  try { localStorage.removeItem(runSaveKey(runOwnerId)); } catch(e) {}
  floorEventHandled = false;
  eventEncounterCompleted = false;
  enemyProjectiles = [];
  floorHazards = [];
  biomeHazardCooldown = getCurrentBiome().id === "crypt" ? 900 : 360;

  // 성장의 모래시계: 새 층에 진입할 때마다 성장
  if (ownedRelics.some((relic) => relic.id === "hourglass")) {
    const hourglass = relics.find((relic) => relic.id === "hourglass");
    hourglass.onFloor();
  }

  // 층 이동 시 체력은 회복하지 않음

  // 플레이어 위치 초기화
  // 보스 층에서는 아래쪽 중앙, 일반 층에서는 기존 중앙 위치
  dashTrail.length = 0;
  player.x = 400;

  player.y = floor % 5 === 0 ? 400 : 250;

  // 공격 상태 초기화

  player.attacking = false;

  player.attackTimer = 0;

  player.hitEnemies = [];

  // 새로운 층의 적과 아이템 생성

  createEnemies();
  nextRoomModifier = "normal";

  createItems();
  saveActiveRun();
}

// ========================================
// 경험치 및 레벨업
// ========================================

function gainExperience(amount) {
  experience += Math.max(1, Math.round(amount * (player.xpMultiplier || 1)));

  // 경험치가 충분하면 연속으로 레벨업 가능
  while (experience >= experienceToNextLevel) {
    experience -= experienceToNextLevel;
    level++;
    playSound("levelUp");

    // 기존 레벨업 방식: 최대 체력과 공격력이 자동으로 증가합니다.
    player.maxHp += 10;
    player.hp = Math.min(player.maxHp, player.hp + 10);
    player.damage += 5;
    experienceToNextLevel = 30 + level * 20;
  }
  pendingLevelUps = 0;
}

// ========================================
// 게임 업데이트
// ========================================

function update() {
  if (!gameRunning) {
    return;
  }

  updatePlayer();

  if (!abilitySelecting && !shopSelecting && !eventSelecting && !floorCountdownActive) updatePlayerStatuses();

  updateEnemies();

  updateBiomeHazards();

  updateHitEffects();

  updateItems();

  updateFloorCountdown();

  // 층을 클리어했을 때 해당 층의 이벤트를 한 번만 실행
  if (!floorEventHandled && !abilitySelecting && !shopSelecting &&
      !eventSelecting && !routeSelecting && !floorCountdownActive && enemies.length === 0) {
    floorEventHandled = true;

    // 층 구성: 3·8·13층은 상점, 4·9·14층은 단일 이벤트, 5·10·15층은 보스
    if (floor % 5 === 3) {
      startFloorCountdown(true);
    } else if (floor % 5 === 0) {
      startFloorCountdown(false);
    } else if (eventEncounterCompleted) {
      eventEncounterCompleted = false;
      startFloorCountdown(false);
    } else if (isScheduledEventFloor(floor)) {
      startFloorCountdown(false, true);
    } else {
      startFloorCountdown(false);
    }
  }

  // 플레이어 사망

  if (player.hp <= 0) {
    gameOver();
  }

  updateUI();
}

// ========================================
// 지역 환경 위험 요소
// ========================================

function updateBiomeHazards() {
  if (abilitySelecting || shopSelecting || eventSelecting || floorCountdownActive) return;
  const biome = getCurrentBiome();
  if (biome.id === "crypt") return;

  if (biomeHazardCooldown > 0) biomeHazardCooldown--;
  if (biomeHazardCooldown <= 0) {
    const hazardType = biome.id === "ember" ? "fire" : biome.id === "frost" ? "frost" : "poison";
    floorHazards.push({
      type: hazardType,
      x: random(90, canvas.width - 90),
      y: random(90, canvas.height - 90),
      radius: 58,
      warning: 90,
      active: 210,
      tick: 0
    });
    biomeHazardCooldown = 660;
  }

  floorHazards.forEach((hazard) => {
    if (hazard.warning > 0) {
      hazard.warning--;
      return;
    }
    if (hazard.active > 0) hazard.active--;
    if (hazard.active <= 0) return;

    const distance = Math.hypot(player.x - hazard.x, player.y - hazard.y);
    if (distance <= hazard.radius + player.size / 2) {
      if (hazard.type === "frost") {
        player.slowTimer = Math.max(player.slowTimer, 3);
      } else if (hazard.tick <= 0) {
        damagePlayer(hazard.damage ?? (hazard.type === "fire" ? 5 : 3), null, hazard.type);
        hazard.tick = 55;
      }
    }
    if (hazard.tick > 0) hazard.tick--;
  });
  floorHazards = floorHazards.filter((hazard) => hazard.warning > 0 || hazard.active > 0);
}

// ========================================
// 플레이어 상태 효과
// ========================================

function getCappedStatusTickDamage(rawDamage = 1) {
  const cap = Math.max(1, Math.ceil(player.maxHp * 0.10));
  return Math.min(Math.max(0, Number(rawDamage) || 0), cap);
}

function updatePlayerStatuses() {
  if (player.burnTimer > 0) {
    player.burnTimer--;
    if (player.burnTimer % 45 === 0) {
      if (!(typeof debugState !== "undefined" && debugState.enabled && debugState.godMode)) player.hp -= getCappedStatusTickDamage(1);
      if (player.hp <= 0 && player.reviveAvailable) {
        player.reviveAvailable = false;
        player.hp = Math.max(1, Math.ceil(player.maxHp * 0.35));
        player.invincible = 120;
        document.getElementById("message").textContent = "불사조의 깃털이 발동했습니다!";
      }
    }
  }
  if (player.poisonTimer > 0) {
    player.poisonTimer--;
    if (player.poisonTimer % 45 === 0) {
      if (!(typeof debugState !== "undefined" && debugState.enabled && debugState.godMode)) player.hp -= getCappedStatusTickDamage(1);
      if (player.hp <= 0 && player.reviveAvailable) {
        player.reviveAvailable = false;
        player.hp = Math.max(1, Math.ceil(player.maxHp * 0.35));
        player.invincible = 120;
        document.getElementById("message").textContent = "불사조의 깃털이 발동했습니다!";
      }
    }
  }
  if (player.slowTimer > 0) player.slowTimer--;
}

// ========================================
// 유물 시너지
// ========================================

function getRelicSynergyProgress(synergy) {
  const [tagA, tagB] = synergy.tags;
  const hasA = ownedRelics.some(relic => (relic.tags || []).includes(tagA));
  const hasB = ownedRelics.some(relic => (relic.tags || []).includes(tagB));
  const paired = ownedRelics.some((first, index) => ownedRelics.slice(index + 1).some(second =>
    ((first.tags || []).includes(tagA) && (second.tags || []).includes(tagB)) ||
    ((first.tags || []).includes(tagB) && (second.tags || []).includes(tagA))
  ));
  return paired ? 2 : (hasA || hasB ? 1 : 0);
}

function activateRelicSynergies() {
  RELIC_SYNERGIES.forEach((synergy) => {
    if (activatedSynergies.has(synergy.id)) return;
    const firstTag = synergy.tags[0];
    const secondTag = synergy.tags[1];
    const hasSeparatePair = ownedRelics.some((first, index) =>
      ownedRelics.slice(index + 1).some((second) =>
        (first.tags || []).includes(firstTag) && (second.tags || []).includes(secondTag) ||
        (first.tags || []).includes(secondTag) && (second.tags || []).includes(firstTag)
      )
    );
    if (hasSeparatePair) {
      synergy.apply();
      activatedSynergies.add(synergy.id);
      activeSynergies.push(synergy);
      if (typeof renderActiveSynergies === "function") renderActiveSynergies();
      markSynergyDiscovered();
      showGameMessage(`✦ 유물 시너지 발동: ${synergy.name} — ${synergy.description}`);
    }
  });
}

function grantRandomRelic() {
  const unowned = relics.filter((relic) => relic.rarity !== "전설" && !ownedRelics.some((owned) => owned.id === relic.id));
  if (unowned.length === 0) {
    player.damage += 8;
    player.maxHp += 10;
    player.hp = Math.min(player.maxHp, player.hp + 10);
    return "중복 유물 대신 공격력 +8, 최대 체력 +10";
  }
  const relic = unowned[Math.floor(Math.random() * unowned.length)];
  relic.apply();
  ownedRelics.push(relic);
  markRelicDiscovered(relic.id);
  activateRelicSynergies();
  updateRelicInventory();
  return `${relic.name} 획득`;
}

// ========================================
// 이벤트 방
// ========================================

function isScheduledEventFloor(targetFloor) {
  return targetFloor >= 4 && targetFloor % 5 === 4;
}

function weightedEventChoices(count = 1) {
  const pool = [...DUNGEON_EVENTS];
  const selected = [];
  while (pool.length && selected.length < count) {
    const totalWeight = pool.reduce((sum, event) => sum + event.weight, 0);
    let roll = Math.random() * totalWeight;
    let chosenIndex = 0;
    for (let i = 0; i < pool.length; i++) {
      roll -= pool[i].weight;
      if (roll <= 0) { chosenIndex = i; break; }
    }
    selected.push(pool.splice(chosenIndex, 1)[0]);
  }
  return selected;
}

function showEventRoom() {
  eventSelecting = true;
  gameRunning = true;
  eventOverlay.style.display = "flex";
  eventChoices.innerHTML = "";
  const event = weightedEventChoices(1)[0];
  activeDungeonEvent = event;
  eventOverlay.querySelector("h2").textContent = `${event.icon} ${event.name}`;
  eventOverlay.querySelector("p").textContent = `${event.description}  ${event.detail}`;

  const accept = document.createElement("button");
  accept.type = "button";
  accept.className = "event-card event-action-card event-action-primary";
  accept.innerHTML = `<strong>${getEventActionLabel(event.id)}</strong><span>${getEventActionDescription(event.id)}</span>`;
  accept.addEventListener("click", () => resolveDungeonEvent(event.id, "accept"));
  eventChoices.appendChild(accept);

  // 모든 이벤트는 보상을 받지 않고 지나갈 수 있습니다.
  const skip = document.createElement("button");
  skip.type = "button";
  skip.className = "event-card event-action-card event-action-secondary";
  skip.innerHTML = `<strong>지나가기</strong><span>이번 이벤트를 이용하지 않고 다음 층으로 이동합니다.</span>`;
  skip.addEventListener("click", () => resolveDungeonEvent(event.id, "skip"));
  eventChoices.appendChild(skip);
}

function getEventActionLabel(eventId) {
  const labels = {
    rest: "안식하기", treasure: "상자 열기", trial: "도전 수락", shrine: "제단에 헌신하기",
    merchant: "상인의 제안 수락", fountain: "샘물 마시기", cursed: "관의 봉인 풀기", gamble: "운명의 제비 뽑기"
  };
  return labels[eventId] || "이벤트 진행";
}

function getEventActionDescription(eventId) {
  const descriptions = {
    rest: "잃은 체력 일부를 회복합니다.", treasure: "무작위 보물 하나를 획득합니다. 저주가 있을 수도 있습니다.",
    trial: "정예 수문장과 싸웁니다. 승리하면 큰 보상을 얻습니다.", shrine: "체력을 대가로 공격 능력을 강화합니다.",
    merchant: "골드를 지불하고 무작위 특수 능력을 구매합니다.", fountain: "체력을 회복하고 무작위 축복을 얻습니다.",
    cursed: "저주받은 관을 열어 높은 보상을 노립니다.", gamble: "골드 50을 걸고 더 큰 보상에 도전합니다."
  };
  return descriptions[eventId] || "이벤트의 보상을 획득합니다.";
}

function resolveDungeonEvent(eventId, action = "accept") {
  const event = DUNGEON_EVENTS.find((item) => item.id === eventId);
  if (!event || !eventSelecting) return;
  markEventDiscovered(eventId);
  eventSelecting = false;
  activeDungeonEvent = null;
  if (action === "skip") {
    eventOverlay.style.display = "none";
    showGameMessage(`${event.name}을(를) 지나쳤습니다.`);
    floorEventHandled = true;
    startFloorCountdown(false);
    return;
  }
  eventOverlay.style.display = "none";
  const message = document.getElementById("message");
  let result = "";

  switch (eventId) {
    case "rest": {
      const heal = Math.min(player.maxHp - player.hp, Math.max(0, Math.ceil((player.maxHp - player.hp) * 0.45)));
      player.hp = Math.min(player.maxHp, player.hp + heal);
      result = heal > 0 ? `안식의 성소에서 체력 ${heal} 회복` : "안식의 성소에서 충분한 휴식을 취했습니다. 체력이 가득 차 있습니다.";
      playSound("heal");
      break;
    }
    case "treasure": {
      const roll = Math.random();
      if (roll < 0.58) {
        const reward = Math.round((28 + Math.random() * 37) * player.eventGoldMultiplier * player.goldBonusMultiplier);
        gold += reward;
        result = `보물상자에서 ${reward} Gold 획득`;
        playSound("gold");
      } else if (roll < 0.84) {
        player.maxHp += 12;
        player.hp = Math.min(player.maxHp, player.hp + 20);
        player.damage += 4;
        result = "숨겨진 영약과 무기를 발견했습니다. 최대 체력 +12, 공격력 +4";
        playSound("heal");
      } else {
        player.maxHp = Math.max(1, player.maxHp - 8);
        player.hp = Math.min(player.hp, player.maxHp);
        player.damage += 13;
        result = "저주받은 보물입니다. 최대 체력 -8, 공격력 +13";
      }
      break;
    }
    case "trial": {
      pendingTrialReward = true;
      floorEventHandled = true;
      enemies = [createEventElite()];
      enemyProjectiles = [];
      result = "정예 수문장이 나타났습니다. 처치하면 특별 보상을 획득합니다!";
      break;
    }
    case "shrine": {
      const cost = Math.ceil(player.maxHp * 0.12);
      if (player.hp > cost + 1) {
        if (!(typeof debugState !== "undefined" && debugState.enabled && debugState.godMode)) player.hp -= cost;
        player.damage += 10;
        player.finalDamageMultiplier *= 1.05;
        result = `제단에 생명력 ${cost}을 바쳤습니다. 공격력 +10, 최종 대미지 +5%`;
      } else {
        player.damage += 4;
        result = "제단이 부족한 생명력을 감안해 작은 축복을 내렸습니다. 공격력 +4";
      }
      break;
    }
    case "merchant": {
      const fee = Math.round((45 + floor * 3) / 5) * 5;
      if (gold >= fee) {
        gold -= fee;
        const offers = [
          () => { player.burnChance += 0.16; result = `떠돌이 상인에게서 화염 기름을 구매했습니다. 화상 확률 +16% (골드 ${fee})`; },
          () => { player.critChance = Math.min(0.75, player.critChance + 0.08); result = `떠돌이 상인에게서 날카로운 부적을 구매했습니다. 치명타 확률 +8% (골드 ${fee})`; },
          () => { player.doubleStrikeChance += 0.10; result = `떠돌이 상인에게서 메아리 문장을 구매했습니다. 추가 타격 확률 +10% (골드 ${fee})`; }
        ];
        offers[Math.floor(Math.random() * offers.length)]();
      } else {
        player.hp = Math.min(player.maxHp, player.hp + 10);
        result = "골드가 부족해 상인이 작은 응급 붕대를 건넸습니다. 체력 +10";
      }
      break;
    }
    case "fountain": {
      const heal = Math.ceil(player.maxHp * 0.22);
      player.hp = Math.min(player.maxHp, player.hp + heal);
      if (Math.random() < 0.5) { player.defense += 1; result = `고대의 샘에서 체력 ${heal} 회복, 방어력 +1`; }
      else { player.speed += 0.08; result = `고대의 샘에서 체력 ${heal} 회복, 이동 속도 +0.08`; }
      playSound("heal");
      break;
    }
    case "cursed": {
      if (Math.random() < 0.55) {
        result = `저주받은 관의 보상: ${grantRandomRelic()}`;
      } else {
        player.hp = Math.max(1, player.hp - Math.ceil(player.maxHp * 0.18));
        player.damage += 12;
        result = "관의 저주를 받았습니다. 체력을 잃었지만 공격력 +12를 얻었습니다.";
      }
      break;
    }
    case "gamble": {
      if (gold < 50) {
        result = "골드가 50 이상 필요합니다. 빈손으로 돌아왔습니다.";
      } else {
        gold -= 50;
        if (Math.random() < 0.5) {
          const reward = Math.round(105 * player.eventGoldMultiplier * player.goldBonusMultiplier);
          gold += reward;
          result = `운명의 제비가 승리를 가져왔습니다. ${reward} Gold 획득`;
          playSound("gold");
        } else {
          const lost = Math.ceil(player.maxHp * 0.12);
          player.hp = Math.max(1, player.hp - lost);
          result = `운명의 제비가 빗나갔습니다. 체력 ${lost} 손실`;
        }
      }
      break;
    }
  }

  showGameMessage(result);
  updateRelicInventory();
  updateUI();

  if (eventId === "trial") return;
  floorEventHandled = true;
  // 이벤트 결과 팝업 없이 보상 메시지만 표시하고 다음 층으로 진행합니다.
  startFloorCountdown(false);
}

function registerEnemyDefeat(enemy) {
  playSound("enemyDeath");
  createDeathEffect(enemy);
  const baseGold = enemy.isBoss ? 28 : enemy.isEventElite ? 18 : enemy.isElite ? 9 : 4;
  const earnedGold = Math.max(1, Math.round(baseGold * player.goldBonusMultiplier + player.flatGoldBonus));
  gold += earnedGold;
  kills++;
  if (enemy.isBoss) bossKillsThisRun++;
  gainExperience(enemy.isBoss ? 50 : enemy.isEventElite ? 28 : 10);

  if (Math.random() < (enemy.isBoss ? 0.85 : enemy.isElite ? 0.42 : 0.28)) {
    items.push({ x: enemy.x, y: enemy.y, type: Math.random() < 0.95 ? "gold" : "heal" });
  }
  onEnemyKilled(enemy);
}

function onEnemyKilled(enemy) {
  if (player.healOnKill > 0) {
    player.hp = Math.min(player.maxHp, player.hp + player.healOnKill);
  }
  if (enemy.isEventElite && pendingTrialReward) {
    pendingTrialReward = false;
    const reward = Math.round(70 * player.goldBonusMultiplier);
    gold += reward;
    const heal = Math.ceil(player.maxHp * 0.20);
    player.hp = Math.min(player.maxHp, player.hp + heal);
    eventEncounterCompleted = true;
    floorEventHandled = false;
    showGameMessage(`도전 성공! ${reward} Gold와 체력 ${heal} 회복을 획득했습니다.`);
  }
}

// ========================================
// UI 업데이트
// ========================================

let lastShownGold = null;
let lastShownLevel = null;
let lastShownFloor = null;

// 클래스 뺐다 다시 넣어서 CSS 애니메이션 재생
function replayAnimation(el, className) {
  if (!el) return;
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
}

function updateUI() {
  const currentHp = Math.max(0, Math.ceil(player.hp));
  const hpBarFill = document.getElementById("hpBarFill");
  const hpBarChip = document.getElementById("hpBarChip");
  const hpBarText = document.getElementById("hpBarText");
  const hpPercent = `${Math.max(0, Math.min(100, (player.hp / player.maxHp) * 100))}%`;
  if (hpBarFill) hpBarFill.style.width = hpPercent;
  if (hpBarChip) hpBarChip.style.width = hpPercent;
  if (hpBarText) hpBarText.textContent = `${currentHp} / ${player.maxHp}`;

  const statValues = {
    statDamage: Math.round(player.damage),
    statAttackSpeed: `${Math.round(player.attackSpeedMultiplier * 100)}%`,
    statSpeed: player.speed.toFixed(2),
    statRange: Math.round(player.attackRange),
    statDefense: player.defense,
    statCritChance: `${Math.round(player.critChance * 100)}%`,
    statFinalDamage: `${Math.round(player.finalDamageMultiplier * 100)}%`
  };
  Object.entries(statValues).forEach(([id, value]) => {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  });

  document.getElementById("floor").textContent = `지하 ${floor}층`;
  const mapFloor = document.getElementById("mapFloor");
  if (mapFloor) mapFloor.textContent = `${String(floor).padStart(2, "0")}F`;
  // 층 내려가면 층 표시 팝
  if (lastShownFloor !== null && floor > lastShownFloor) {
    replayAnimation(document.getElementById("floor"), "hud-pop");
    replayAnimation(mapFloor, "hud-pop");
  }
  lastShownFloor = floor;
  const portrait = document.getElementById("heroPortrait");
  if (portrait) portrait.src = `images/characters/${player.characterId || "knight"}.png`;
  const heroName = document.getElementById("heroName");
  if (heroName && typeof CHARACTERS !== "undefined") {
    const selected = CHARACTERS.find((character) => character.id === player.characterId);
    if (selected) heroName.textContent = selected.name;
  }
  const relicCount = document.getElementById("relicCount");
  if (relicCount) relicCount.textContent = `${ownedRelics.length} / ${relics.length}`;
  const biomeElement = document.getElementById("biomeName");
  if (biomeElement) biomeElement.textContent = getCurrentBiome().name;

  const goldElement = document.getElementById("gold");
  if (goldElement) {
    goldElement.textContent = `🪙 ${gold}`;
    if (lastShownGold !== null && gold > lastShownGold) {
      replayAnimation(goldElement, "gold-pulse");
    }
  }
  lastShownGold = gold;

  document.getElementById("kills").textContent = `☠ ${kills}`;
  const levelElement = document.getElementById("level");
  if (levelElement) {
    levelElement.textContent = `Lv. ${level}`;
  }
  // 레벨업: Lv 팝 + XP바 번쩍
  if (lastShownLevel !== null && level > lastShownLevel) {
    replayAnimation(levelElement, "hud-pop");
    replayAnimation(document.getElementById("xpBarWrap"), "xp-flash");
  }
  lastShownLevel = level;

  // 경험치 바: 현재 레벨에서 다음 레벨까지의 경험치 비율 표시
  const xpBarFill = document.getElementById("xpBarFill");
  const xpBarText = document.getElementById("xpBarText");
  const xpRatio = Math.max(0, Math.min(100, (experience / experienceToNextLevel) * 100));
  if (xpBarFill) xpBarFill.style.width = `${xpRatio}%`;
  if (xpBarText) xpBarText.textContent = `${experience} / ${experienceToNextLevel} XP`;

  // 상점 UI

  if (shopGold) {
    shopGold.textContent = `💰 Gold: ${gold}`;
  }

}

// ========================================
// 게임 오버
// ========================================

function finishRunProgress() {
  DDRecords.save({ floor_reached: floor, kills, level, gold }, runOwnerId);
  lastRunShardReward = recordRunProgress({ floor, kills, bossKills: bossKillsThisRun });
}

function gameOver() {
  if (runRecorded) return;
  runRecorded = true;
  gameRunning = false;
  try { localStorage.removeItem(runSaveKey(runOwnerId)); } catch(e) {}
  updateResumeButton();

  abilitySelecting = false;

  shopSelecting = false;
  eventSelecting = false;

  abilityOverlay.style.display = "none";

  shopOverlay.style.display = "none";
  eventOverlay.style.display = "none";

  finishRunProgress();

  document.getElementById(
    "result"
  ).textContent = `Floor ${floor} · ${kills}명 처치 · 보스 ${bossKillsThisRun}마리 · ${gold} Gold · 영혼 파편 +${lastRunShardReward}`;

  document.getElementById("gameOver").style.display = "flex";
  updateGameBGM();
  playSound("gameOver");
}

// ========================================
// 재시작
// ========================================

function restartGame() {
  runOwnerId = DDAccount.user?.id ?? null;
  floor = 1;
  clearVisualEffects();

  gold = 0;

  kills = 0;

  level = 1;
  pendingLevelUps = 0;
  experience = 0;
  experienceToNextLevel = 30;
  floorEventHandled = false;
  eventSelecting = false;
  countdownToEvent = false;
  eventEncounterCompleted = false;
  pendingTrialReward = false;
  bossKillsThisRun = 0;
  runRecorded = false;
  routeSelecting = false; nextRoomModifier = "normal";
  routeOverlay.style.display = "none";
  player.dashCooldown = 0; player.dashTimer = 0; player.dashX = 0; player.dashY = 0; player.dashCooldownMax = 105;
  activeSynergies = [];
  activatedSynergies = new Set();
  if (typeof renderActiveSynergies === "function") renderActiveSynergies();
  enemyProjectiles = [];
  floorHazards = [];
  biomeHazardCooldown = 540;

  // ====================================
  // 선택 캐릭터 및 영구 강화 반영
  // ====================================

  const chosenCharacter = CHARACTERS.find((character) => character.id === selectedCharacterId) || CHARACTERS[0];
  selectedCharacterId = chosenCharacter.id;
  const metaBonus = getMetaStartingBonuses();
  player.dashCooldownMax = metaBonus.dashCooldown;
  player.characterId = chosenCharacter.id;
  player.hp = Math.round((chosenCharacter.stats.hp + metaBonus.hp) * metaBonus.hpMultiplier);
  player.maxHp = Math.round((chosenCharacter.stats.hp + metaBonus.hp) * metaBonus.hpMultiplier);
  player.damage = Math.round((chosenCharacter.stats.damage + metaBonus.damage) * metaBonus.damageMultiplier);
  player.speed = chosenCharacter.stats.speed;
  player.defense = Math.max(0, (chosenCharacter.stats.defense + metaBonus.defense + 1) * metaBonus.defenseMultiplier - 1);

  player.attackRange = 90;
  player.attackSpeedMultiplier = chosenCharacter.stats.attackSpeed;
  player.finalDamageMultiplier = chosenCharacter.stats.finalDamage;
  player.thirdHitBonus = 0;
  player.attackCount = 0;
  player.critChance = chosenCharacter.stats.critChance || 0;
  player.lifeSteal = 0;
  player.burnChance = 0;
  player.goldBonusMultiplier = 1;
  player.flatGoldBonus = 0;
  player.eventGoldMultiplier = 1;
  player.xpMultiplier = 1;
  player.executeBonus = 0;
  player.doubleStrikeChance = 0;
  player.lowHpDamageBonus = 0;
  player.bossDamageMultiplier = 1;
  player.damageReduction = 0;
  player.healOnKill = 0;
  player.thornDamage = 0;
  player.reviveAvailable = false;
  player.burnTimer = 0;
  player.poisonTimer = 0;
  player.slowTimer = 0;
  player.hourglass = false;
  gold = metaBonus.gold;
  ownedRelics = [];
  updateRelicInventory();

  // 위치

  player.x = 400;

  player.y = 250;

  // 공격

  player.direction = "down";

  player.attacking = false;

  player.attackTimer = 0;

  player.attackCooldown = 0;

  player.hitEnemies = [];
  player.attackTimerMax = 12;
  player.attackSwingCount = 1;
  player.attackSwingDuration = 12;
  player.attackSwingIndex = -1;
  player.moving = false;
  player.facing = "down";

  // 무적

  player.invincible = 0;

  // 능력 선택 상태

  abilitySelecting = false;

  abilityOverlay.style.display = "none";
  eventOverlay.style.display = "none";

  // 상점 상태

  shopSelecting = false;

  // 카운트다운 초기화
  floorCountdownActive = false;
  countdownToShop = false;
  floorCountdownTime = FLOOR_COUNTDOWN_DURATION;

  floorCountdown.style.display = "none";

  shopRerollCount = 0;

  shopOverlay.style.display = "none";
  eventOverlay.style.display = "none";

  // 상점 메시지

  if (shopMessage) {
    shopMessage.textContent = "최대 3개까지 구매할 수 있습니다.";
  }

  // 게임 상태

  gamePaused = false;
  gameRunning = true;
  pauseOverlay.style.display = "none";
  mainMenuOverlay.style.display = "none";

  // 게임 오버 화면 제거

  document.getElementById("gameOver").style.display = "none";

  // 적 / 아이템 생성

  createEnemies();

  createItems();

  updateUI();
  saveActiveRun();
}

// ========================================
// 랜덤 선택 카드 생성
// ========================================

function shuffleList(list) {
  const shuffled = [...list];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function showAbilitySelection() {
  abilitySelecting = true;
  abilityOverlay.style.display = "flex";
  abilityChoices.innerHTML = "";

  // 유물을 모두 모으기 전에는 미보유 유물 중 3개 선택
  const allUnowned = relics.filter((relic) => !ownedRelics.some((owned) => owned.id === relic.id));
  const bossReward = floor % 5 === 0;
  const unowned = bossReward
    ? allUnowned.filter((relic) => ["희귀", "전설"].includes(relic.rarity))
    : allUnowned.filter((relic) => relic.rarity === "일반");
  const choosingRelics = unowned.length > 0;
  const choices = shuffleList(choosingRelics ? unowned : abilities).slice(0, 3);

  const title = abilityOverlay.querySelector("h2");
  const subtitle = abilityOverlay.querySelector("p");
  title.textContent = choosingRelics ? "✨ 유물을 선택하세요" : "⬆ 스탯을 선택하세요";
  subtitle.textContent = choosingRelics
    ? (bossReward ? "보스 처치 보상: 희귀 또는 전설 유물 중 하나를 선택하세요." : "일반 유물 중 하나를 선택하세요.")
    : (bossReward ? "획득 가능한 희귀·전설 유물이 없습니다. 스탯을 강화하세요." : "획득 가능한 일반 유물이 없습니다. 스탯을 강화하세요.");

  choices.forEach((choice) => {
    const card = document.createElement("div");
    card.className = "ability-card";

    const imageMarkup = choice.image
      ? `<img class="relic-card-image" src="${choice.image}" alt="${choice.name}">`
      : `<div class="ability-icon">${choice.icon}</div>`;

    card.innerHTML = `${imageMarkup}
      <div class="relic-rarity rarity-${(choice.rarity || "일반").toLowerCase()}">${choice.rarity || "일반"}</div>
      <div class="ability-name">${choice.name}</div>
      <div class="ability-description">${choice.description}</div>`;

    card.addEventListener("click", function () {
      choice.apply();

      if (choosingRelics) {
        ownedRelics.push(choice);
        markRelicDiscovered(choice.id);
        activateRelicSynergies();
        updateRelicInventory();
      }

      abilityOverlay.style.display = "none";
      abilitySelecting = false;
      nextFloor();
    });

    abilityChoices.appendChild(card);
  });
}

// ========================================
// 유물 인벤토리 표시
// ========================================

function updateRelicInventory() {
  const inventory = document.getElementById("relicInventory");
  if (!inventory) return;

  inventory.innerHTML = "";
  if (ownedRelics.length === 0) {
    inventory.innerHTML = '<div class="relic-empty">보유한 유물이 없습니다.</div>';
    return;
  }

  // 플레이 화면의 보유 유물 영역은 유물 이미지로만 표시합니다.
  ownedRelics.forEach((relic) => {
    const item = document.createElement("div");
    item.className = "relic-inventory-item relic-achievement-card relic-image-only";
    item.dataset.rarity = relic.rarity || "일반";
    item.setAttribute("aria-label", relic.name || "보유 유물");
    const relicSynergies = RELIC_SYNERGIES.filter(synergy => (relic.tags || []).some(tag => synergy.tags.includes(tag)));
    item.title = relicSynergies.map(synergy => `${synergy.name} (${ownedRelics.filter(owned => owned.id !== relic.id && (owned.tags || []).some(tag => synergy.tags.includes(tag) && !(relic.tags || []).some(ownTag => ownTag === tag))).length ? "1" : "0"}/2)`).join(" · ");

    if (relic.image) {
      const img = document.createElement("img");
      img.src = relic.image;
      img.alt = relic.name || "유물";
      item.appendChild(img);
    } else {
      const icon = document.createElement("span");
      icon.className = "relic-inventory-icon";
      icon.textContent = relic.icon || "◇";
      item.appendChild(icon);
    }
    inventory.appendChild(item);
  });
}

// ========================================
// 다음 층 카운트다운 시작
// ========================================

function startFloorCountdown(toShop = false, toEvent = false) {
  floorCountdownActive = true;
  countdownToShop = toShop;
  countdownToEvent = toEvent;
  floorCountdownTime = FLOOR_COUNTDOWN_DURATION;

  floorCountdown.style.display = "block";

  countdownText.textContent = toEvent ? "2초 뒤 특별 이벤트 방이 열립니다" : toShop ? "2초 뒤 상점이 열립니다" : "2초 뒤 다음 층으로 넘어갑니다";
  countdownNumber.textContent = "2";
  countdownProgress.style.width = "100%";
}

// ========================================
// 다음 층 카운트다운 업데이트
// ========================================

function updateFloorCountdown() {
  if (!floorCountdownActive) {
    return;
  }

  floorCountdownTime -= 1000 / 60;

  // 남은 시간을 초 단위로 표시
  const secondsLeft = Math.max(0, Math.ceil(floorCountdownTime / 1000));

  countdownNumber.textContent = secondsLeft;

  // 남은 시간에 맞춰 막대바 줄이기
  const progress = Math.max(0, floorCountdownTime / FLOOR_COUNTDOWN_DURATION);

  countdownProgress.style.width = `${progress * 100}%`;

  // 카운트다운 종료: 보스 층이면 보상 선택, 일반 층이면 다음 층
  if (floorCountdownTime <= 0) {
    floorCountdownActive = false;
    floorCountdown.style.display = "none";

    if (countdownToEvent) {
      countdownToEvent = false;
      showEventRoom();
    } else if (countdownToShop) {
      countdownToShop = false;
      showShop();
    } else if (floor % 5 === 0) {
      showAbilitySelection();
    } else if (floor % 3 === 0) {
      showRouteSelection();
    } else {
      nextFloor();
    }
  }
}

// ========================================
// 방 선택 / 진행 저장
// ========================================
function showRouteSelection() {
  routeSelecting = true;
  routeOverlay.style.display = "flex";
  routeChoices.innerHTML = "";
  const options = [
    { id:"battle", icon:"⚔️", name:"전투 방", desc:"기본적인 다음 층입니다. 위험과 보상이 균형 잡혀 있습니다.", reward:"표준 전투" },
    { id:"treasure", icon:"💎", name:"보물 방", desc:"다음 층 시작 전에 골드와 보급품을 획득합니다.", reward:"골드 +35~55 · 회복 구슬" },
    { id:"rest", icon:"🕯️", name:"휴식 방", desc:"안전한 제단에서 체력을 회복하고 다음 층으로 이동합니다.", reward:"최대 체력의 30% 회복" },
    { id:"elite", icon:"☠️", name:"정예 방", desc:"강화된 적이 등장하지만 처치하면 추가 골드를 얻습니다.", reward:"정예 전투 · 추가 보상" }
  ];
  options.forEach(option => {
    const button = document.createElement("button");
    button.className = "route-card";
    button.innerHTML = `<strong>${option.icon} ${option.name}</strong><span>${option.desc}</span><em>${option.reward}</em>`;
    button.addEventListener("click", () => chooseRoute(option.id));
    routeChoices.appendChild(button);
  });
}
function chooseRoute(id) {
  if (!routeSelecting) return;
  routeSelecting = false;
  routeOverlay.style.display = "none";
  nextRoomModifier = id;
  if (id === "treasure") {
    const reward = Math.floor(35 + Math.random() * 21);
    gold += reward;
    player.hp = Math.min(player.maxHp, player.hp + Math.ceil(player.maxHp * 0.08));
    const msg = document.getElementById("message"); if (msg) msg.textContent = `보물 방 보상: 골드 ${reward} 및 소량 회복`;
  } else if (id === "rest") {
    const healed = Math.ceil(player.maxHp * 0.30);
    player.hp = Math.min(player.maxHp, player.hp + healed);
    const msg = document.getElementById("message"); if (msg) msg.textContent = `휴식 제단에서 체력 ${healed} 회복`;
  } else if (id === "elite") {
    const msg = document.getElementById("message"); if (msg) msg.textContent = "정예 방을 선택했습니다. 강력한 적이 기다립니다.";
  }
  nextFloor();
}
function saveActiveRun() {
  if ((!gameRunning && !gamePaused) || runRecorded) return false;
  const save = {
    version:3, floor, pendingFloorAdvance: !!floorCountdownActive, gold, kills, level, experience, experienceToNextLevel,
    bossKillsThisRun, characterId:player.characterId,
    player:Object.fromEntries(Object.entries(player).filter(([k,v]) => typeof v === "number" || typeof v === "string" || typeof v === "boolean")),
    // 현재 층의 적과 바닥 아이템도 함께 저장해 이어하기 때 재생성 보상을 막습니다.
    enemies: floorCountdownActive ? [] : enemies,
    items: floorCountdownActive ? [] : items,
    relicIds:ownedRelics.map(r => r.id), savedAt:Date.now()
  };
  try {
    localStorage.setItem(runSaveKey(runOwnerId), JSON.stringify(save));
    updateResumeButton();
    return true;
  } catch (error) {
    console.warn("진행 저장 실패", error);
    return false;
  }
}
function updateResumeButton() {
  const button = document.getElementById("resumeRunButton");
  if (!button) return;
  try { button.style.display = localStorage.getItem(runSaveKey()) ? "block" : "none"; } catch(e) { button.style.display = "none"; }
}
function resumeSavedRun() {
  let save;
  try { save = JSON.parse(localStorage.getItem(runSaveKey()) || "null"); } catch(e) { save = null; }
  if (!save || ![1,2,3].includes(save.version)) { updateResumeButton(); return; }
  closeMetaMenu(); closeCodexMenu();
  mainMenuOverlay.style.display = "none"; document.getElementById("gameOver").style.display = "none";
  runOwnerId = DDAccount.user?.id ?? null;
  const advanceSavedFloor = !!save.pendingFloorAdvance;
  floor = Math.max(1, (save.floor|0) + (advanceSavedFloor ? 1 : 0)); gold = save.gold|0; kills = save.kills|0;
  level = Math.max(1, save.level|0); pendingLevelUps = 0; experience = save.experience|0; experienceToNextLevel = save.experienceToNextLevel || 50;
  bossKillsThisRun = save.bossKillsThisRun|0; selectedCharacterId = ["knight", "mage"].includes(save.characterId) ? save.characterId : "knight";
  Object.assign(player, save.player || {});
  clearVisualEffects();
  if (!["knight", "mage"].includes(player.characterId)) player.characterId = selectedCharacterId;
  ownedRelics = (save.relicIds || []).map(id => relics.find(r => r.id === id)).filter(Boolean);
  runRecorded = false; routeSelecting = false; abilitySelecting = false; shopSelecting = false; eventSelecting = false;
  floorEventHandled = false; eventEncounterCompleted = false; floorCountdownActive = false;
  routeOverlay.style.display = "none"; abilityOverlay.style.display = "none"; shopOverlay.style.display = "none"; eventOverlay.style.display = "none"; floorCountdown.style.display = "none";
  // 저장된 플레이어 좌표를 유지하고 일시적인 공격 상태만 초기화합니다.
  if (!Number.isFinite(player.x)) player.x = 400;
  if (!Number.isFinite(player.y)) player.y = 250;
  player.attacking = false; player.attackTimer = 0; player.attackCooldown = 0; player.hitEnemies = [];
  gamePaused = false; gameRunning = true;
  if (!advanceSavedFloor && save.version >= 3 && Array.isArray(save.enemies) && Array.isArray(save.items)) {
    // 저장 당시의 층 상태를 그대로 복원합니다. 처치한 적이나 획득한 아이템이 되살아나지 않습니다.
    enemies = save.enemies;
    items = save.items;
  } else {
    // 이전 저장 형식 또는 층 클리어 대기 저장은 새 층을 생성합니다.
    createEnemies();
    createItems();
  }
  updateGameBGM();
  updateRelicInventory(); updateUI();
  const idle = document.getElementById("pauseIdle"); if (idle) idle.style.display = "block";
  saveActiveRun();
}

// ========================================
// 상점 표시
// ========================================

function getAvailableShopRelics() {
  return shuffleList(relics.filter((relic) => ["일반", "희귀"].includes(relic.rarity) && !ownedRelics.some((owned) => owned.id === relic.id)));
}

function showShop() {
  shopSelecting = true;
  shopRerollCount = 0;
  shopOverlay.style.display = "flex";
  playSound("shop");
  shopMessage.textContent = "골드로 새로운 유물을 구매하세요.";
  currentShopProducts = getAvailableShopRelics().slice(0, 4);
  createShopItems();
  updateShopUI();
  if (!currentShopProducts.length) shopMessage.textContent = "새 유물은 모두 수집했습니다. 남은 골드로 능력치를 강화하세요.";
  renderShopUpgrades();
}

function createShopItems() {
  shopItems.innerHTML = "";
  if (!currentShopProducts.length) shopItems.innerHTML = '<div class="shop-empty">구매할 유물이 없습니다. 아래 강화 항목을 이용하세요.</div>';
  currentShopProducts.forEach((relic, index) => {
    const card = document.createElement("div");
    card.className = "shop-item";
    const image = relic.image ? `<img src="${relic.image}" alt="${relic.name}" class="shop-relic-image">` : `<div class="shop-item-icon">${relic.icon || "✨"}</div>`;
    card.innerHTML = `${image}<div class="shop-item-name">${relic.name}</div><div class="shop-item-description"><span class="relic-rarity">${relic.rarity || "일반"}</span><br>${relic.description}</div><div class="shop-item-price">💰 ${getShopPrice(relic)} Gold</div>`;
    card.addEventListener("click", () => buyShopItem(index, card));
    shopItems.appendChild(card);
  });
}

function buyShopItem(index, card) {
  const relic = currentShopProducts[index];
  if (!relic) return;
  if (ownedRelics.some((owned) => owned.id === relic.id)) {
    shopMessage.textContent = "이미 보유한 유물입니다.";
    return;
  }
  const price = getShopPrice(relic);
  if (gold < price) {
    shopMessage.textContent = "Gold가 부족합니다.";
    return;
  }
  gold -= price;
  relic.apply();
  ownedRelics.push(relic);
  markRelicDiscovered(relic.id);
  activateRelicSynergies();
  updateRelicInventory();
  playSound("purchase");
  shopMessage.textContent = `${relic.name} 획득!`;
  // 구매한 유물만 현재 재고에서 제거합니다. 새 상품은 재고 새로고침 시에만 입고됩니다.
  currentShopProducts.splice(index, 1);
  createShopItems();
  updateUI();
  updateShopUI();
  renderShopUpgrades();
}

// ========================================
// 상점 UI 업데이트
// ========================================

function updateShopUI() {
  shopGold.textContent = `💰 Gold: ${gold}`;
  const rerollCost = 45 + floor * 5 + shopRerollCount * 35;
  if (shopRerollButton) {
    const stockAvailable = getAvailableShopRelics().length > 0;
    shopRerollButton.style.display = stockAvailable ? "" : "none";
    shopRerollButton.textContent = `재고 새로고침 · ${rerollCost}G`;
    shopRerollButton.disabled = gold < rerollCost;
  }


  const cards = shopItems.querySelectorAll(".shop-item");

  cards.forEach((card, index) => {
    const product = currentShopProducts[index];

    const alreadyOwned = ownedRelics.some((owned) => owned.id === product.id);
    if (alreadyOwned || gold < getShopPrice(product)) card.classList.add("disabled");
    else card.classList.remove("disabled");
    const countLabel = card.querySelector(".shop-item-count");
    if (countLabel) countLabel.remove();
  });
}

// 상점 서비스: 골드가 쌓이기만 하지 않도록 재고와 유물에 소비처를 추가합니다.
function rerollShopStock() {
  if (!getAvailableShopRelics().length) { shopMessage.textContent = "새로 입고할 유물이 없습니다. 능력치 강화를 이용하세요."; return; }
  const cost = 45 + floor * 5 + shopRerollCount * 35;
  if (gold < cost) { shopMessage.textContent = `새로고침에는 골드 ${cost}이 필요합니다.`; return; }
  gold -= cost;
  shopRerollCount++;
  currentShopProducts = getAvailableShopRelics().slice(0, 4);
  createShopItems();
  shopMessage.textContent = `유물 재고를 새로고침했습니다. 골드 ${cost} 사용`;
  updateShopUI();
  renderShopUpgrades();
}

function renderShopUpgrades() {
  const services = document.querySelector(".shop-services");
  if (!services) return;
  let upgrades = document.getElementById("shopUpgrades");
  if (!upgrades) { upgrades = document.createElement("div"); upgrades.id = "shopUpgrades"; upgrades.className = "shop-upgrades"; services.insertAdjacentElement("afterend", upgrades); }
  const options = [
    { label: "공격력 +3", cost: 85 + floor * 5, apply: () => { player.damage += 3; } },
    { label: "최대 체력 +12", cost: 95 + floor * 5, apply: () => { player.maxHp += 12; player.hp = Math.min(player.maxHp, player.hp + 12); } },
    { label: "방어력 +1", cost: 110 + floor * 5, apply: () => { player.defense += 1; } },
    { label: "체력 30% 회복", cost: 65 + floor * 4, apply: () => { player.hp = Math.min(player.maxHp, player.hp + Math.ceil(player.maxHp * .3)); } }
  ];
  upgrades.innerHTML = "";
  options.forEach(option => {
    const button = document.createElement("button");
    button.type = "button"; button.textContent = `${option.label} · ${option.cost}G`;
    button.disabled = gold < option.cost;
    button.addEventListener("click", () => {
      if (gold < option.cost) return;
      gold -= option.cost; option.apply(); updateUI(); updateShopUI(); renderShopUpgrades();
      shopMessage.textContent = `${option.label} 강화 완료`;
    });
    upgrades.appendChild(button);
  });
}

if (shopRerollButton) shopRerollButton.addEventListener("click", rerollShopStock);
if (shopRelicButton) shopRelicButton.style.display = "none";

// ========================================
// 상점 → 다음 층
// ========================================

nextFloorButton.addEventListener("click", function () {
  // 상점 닫기

  shopOverlay.style.display = "none";

  shopOverlay.classList.remove("shop-complete");

  shopSelecting = false;

  // 다음 층 시작

  nextFloor();
});

// ========================================
// 게임 루프
// ========================================

function gameLoop() {
  if (resumeAt) updateResumeCountdown();
  updateGameBGM();
  // 타격 멈춤 + 새 층 페이드가 진할 때는 시뮬레이션 정지 (선택 화면에선 멈춤만 소진)
  const selecting = abilitySelecting || shopSelecting || eventSelecting || routeSelecting;
  const frozen = !gamePaused && !selecting && (hitStop > 0 || floorTransition > 15);
  if (hitStop > 0 && !gamePaused) hitStop--;
  if (!frozen) {
    update();
    if (gameRunning && !gamePaused && !runRecorded && ++autosaveFrameCounter >= 600) { autosaveFrameCounter = 0; saveActiveRun(); }
  }

  draw();

  requestAnimationFrame(gameLoop);
}

// ========================================
// 게임 시작
// ========================================

createEnemies();

createItems();

updateRelicInventory();
updateUI();

gameLoop();
