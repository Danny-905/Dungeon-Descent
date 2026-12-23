// ========================================
// 효과음 재생 및 볼륨 설정
// ========================================
const gameSounds = {
  click: new Audio("sounds/01_ui_click.wav"),
  attack: new Audio("sounds/02_player_attack.wav"),
  swordSwing: new Audio("sounds/custom_sword_swing.mp3"),
  mageHit: new Audio("sounds/15_mage_hit.wav"),
  mageCast: new Audio("sounds/custom_mage_cast.wav"),
  hit: new Audio("sounds/custom_enemy_hit.wav"),
  enemyDeath: new Audio("sounds/04_enemy_death.wav"),
  gold: new Audio("sounds/05_gold_pickup.wav"),
  itemPickup: new Audio("sounds/custom_item_pickup.mp3"),
  heal: new Audio("sounds/06_heal.wav"),
  levelUp: new Audio("sounds/07_level_up.wav"),
  bossWarning: new Audio("sounds/08_boss_warning.wav"),
  enemyWarning: new Audio("sounds/08_boss_warning.wav"),
  boss_shadow_melee: new Audio("sounds/boss_shadow_melee.wav"),
  boss_shadow_ranged: new Audio("sounds/boss_shadow_ranged.wav"),
  boss_fire_melee: new Audio("sounds/boss_fire_melee.wav"),
  boss_fire_ranged: new Audio("sounds/boss_fire_ranged.wav"),
  boss_frost_melee: new Audio("sounds/boss_frost_melee.wav"),
  boss_frost_ranged: new Audio("sounds/boss_frost_ranged.wav"),
  boss_poison_melee: new Audio("sounds/boss_poison_melee.wav"),
  boss_poison_ranged: new Audio("sounds/boss_poison_ranged.wav"),
  shop: new Audio("sounds/10_shop_open.wav"),
  purchase: new Audio("sounds/11_purchase.wav"),
  gameOver: new Audio("sounds/12_game_over.wav"),
  playerHurt: new Audio("sounds/13_player_hurt.wav")
};

// 배경 음악(BGM): 효과음과 별도의 음량을 사용합니다.
const explorationBGM = new Audio("sounds/Dungeon_Exploration_BGM.wav");
const bossBGM = new Audio("sounds/Boss_Battle_BGM.wav");
[explorationBGM, bossBGM].forEach(function (track) {
  track.loop = true;
  track.preload = "auto";
});
const savedBgmVolume = localStorage.getItem("descentBgmVolume");
let bgmVolume = savedBgmVolume === null ? 0.35 : Number(savedBgmVolume);
if (!Number.isFinite(bgmVolume)) bgmVolume = 0.35;
bgmVolume = Math.max(0, Math.min(1, bgmVolume));
explorationBGM.volume = bgmVolume;
bossBGM.volume = bgmVolume;
let activeBGM = null;
let bgmBlocked = false;

function startGameBGM() {
  updateGameBGM();
}

function updateGameBGM() {
  const gameOverScreen = typeof document !== "undefined" &&
    document.getElementById("gameOver");
  const bossAlive = typeof enemies !== "undefined" &&
    enemies.some(function (enemy) { return enemy.isBoss === true && enemy.hp > 0; });
  const wantedTrack = bgmBlocked || bgmVolume <= 0 ||
    (typeof gamePaused !== "undefined" && gamePaused) ||
    (gameOverScreen && gameOverScreen.style.display === "flex")
    ? null
    : typeof gameRunning !== "undefined" && gameRunning && bossAlive
      ? bossBGM
      : explorationBGM;

  [explorationBGM, bossBGM].forEach(function (track) {
    if (track !== wantedTrack) track.pause();
    track.volume = bgmVolume;
  });

  if (!wantedTrack || !wantedTrack.paused) return;
  if (wantedTrack === bossBGM && activeBGM !== bossBGM) wantedTrack.currentTime = 0;
  activeBGM = wantedTrack;
  wantedTrack.play().catch(error => {
    if (error.name === "NotAllowedError") bgmBlocked = true;
  });
}

function setBgmVolume(value) {
  bgmVolume = Math.max(0, Math.min(1, Number(value) / 100));
  try { localStorage.setItem("descentBgmVolume", String(bgmVolume)); } catch (_) {}
  explorationBGM.volume = bgmVolume;
  bossBGM.volume = bgmVolume;
  const valueLabel = document.getElementById("bgmVolumeValue");
  if (valueLabel) valueLabel.textContent = Math.round(bgmVolume * 100) + "%";
  if (bgmVolume > 0) updateGameBGM();
  if (bgmVolume === 0) {
    explorationBGM.pause();
    bossBGM.pause();
  }
}

// 저장된 볼륨이 없으면 기본 50%로 시작 (Number(null)은 0이므로 별도 확인)
const savedSoundVolume = localStorage.getItem("descentSoundVolume");
let soundVolume = savedSoundVolume === null ? 0.5 : Number(savedSoundVolume);
if (!Number.isFinite(soundVolume)) soundVolume = 0.5;

// 브라우저의 사용자 조작 전 오디오 차단을 해제하기 위한 준비
let soundUnlocked = false;
const SOUND_CATEGORY_DEFAULTS = { player: 1, boss: 1, enemy: 1, pickup: 1, ui: 1, other: 1 };
let soundCategoryVolumes = (() => { try { return { ...SOUND_CATEGORY_DEFAULTS, ...JSON.parse(localStorage.getItem("descentSoundCategories") || "{}") }; } catch (_) { return { ...SOUND_CATEGORY_DEFAULTS }; } })();
function getSoundCategory(name) {
  if (["attack", "swordSwing", "mageHit", "mageCast"].includes(name)) return "player";
  if (name.startsWith("boss_") || name === "bossWarning") return "boss";
  if (["hit", "enemyDeath", "playerHurt", "enemyWarning"].includes(name)) return "enemy";
  if (["gold", "itemPickup", "heal", "levelUp"].includes(name)) return "pickup";
  if (["click", "shop", "purchase", "gameOver"].includes(name)) return "ui";
  return "other";
}
function getSoundCategoryVolume(category) { return Number.isFinite(soundCategoryVolumes[category]) ? soundCategoryVolumes[category] : 1; }
function setSoundCategoryVolume(category, value) {
  soundCategoryVolumes[category] = Math.max(0, Math.min(1, Number(value) / 100));
  try { localStorage.setItem("descentSoundCategories", JSON.stringify(soundCategoryVolumes)); } catch (_) {}
}
function unlockGameAudio() {
  bgmBlocked = false;
  if (soundUnlocked) {
    updateGameBGM();
    return;
  }
  soundUnlocked = true;
  Object.values(gameSounds).forEach(function (sound) {
    sound.volume = 0;
    const attempt = sound.play();
    if (attempt && typeof attempt.then === "function") {
      attempt.then(function () {
        sound.pause();
        sound.currentTime = 0;
      }).catch(function () {});
    } else {
      sound.pause();
      sound.currentTime = 0;
    }
  });
  // 브라우저가 허용하는 첫 사용자 조작 안에서 BGM도 시작해 자동 재생 차단을 우회합니다.
  updateGameBGM();
}

document.addEventListener("pointerdown", unlockGameAudio, { once: true });
document.addEventListener("keydown", unlockGameAudio, { once: true });

// 효과음을 처음부터 재생하고 현재 설정 볼륨 적용
function playSound(name) {
  const sound = gameSounds[name];
  const categoryVolume = getSoundCategoryVolume(getSoundCategory(name));
  if (!sound || soundVolume <= 0 || categoryVolume <= 0) return;
  const copy = sound.cloneNode();
  copy.volume = Math.max(0, Math.min(1, soundVolume * categoryVolume));
  copy.currentTime = 0;
  copy.play().catch(function () {});
}

// 볼륨 슬라이더 변경
function setSoundVolume(value) {
  soundVolume = Number(value) / 100;
  localStorage.setItem("descentSoundVolume", soundVolume);
  const valueLabel = document.getElementById("soundVolumeValue");
  if (valueLabel) valueLabel.textContent = value + "%";
}

// 버튼 클릭 효과음 (슬라이더 자체는 제외)
document.addEventListener("click", function (event) {
  if (event.target.closest("button") && !event.target.closest("#soundControl")) {
    playSound("click");
  }
});
