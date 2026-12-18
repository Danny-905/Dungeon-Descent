// ========================================
// 랜덤
// ========================================

function random(min, max) {
  return Math.random() * (max - min) + min;
}

// ========================================
// 일반 적 공격 판정 범위
// ========================================

// 고칠 거면 여기서만 ㄱㄱ (render.js 예고 표시도 이 값 씀)
// 한쪽만 바꾸면 "빨간 원 밖인데 맞음" 다시 생김 ;>
const ENEMY_HITBOX = {
  bruteSlamRadius: 92,
  ghoulSwingRadius: 70,
  ghoulSwingOffset: 15,
  ghoulSwingHalfAngle: 0.55,
  ghoulSwingArc: Math.PI * 0.9,
  ghoulSwingDuration: 12,
  runnerLungeDistance: 86,
  runnerLungeHalfWidth: 15
};

// 망령 검 각도. 아렌 getSwordAngle 그대로 베낌 ㅇㅇ (약 162도 휘두름)
function getGhoulSwingAngle(enemy) {
  const duration = ENEMY_HITBOX.ghoulSwingDuration;
  const progress = Math.max(0, Math.min(1, (duration - enemy.swingTimer) / (duration - 1)));
  return enemy.specialAngle + (progress - 0.5) * ENEMY_HITBOX.ghoulSwingArc;
}

function chooseEnemyArchetype() {
  const biome = getCurrentBiome();
  const options = Object.values(ENEMY_ARCHETYPES).map((enemy) => {
    let weight = enemy.weight;
    if (biome.id === "ember" && ["runner", "cultist"].includes(enemy.id)) weight *= 1.35;
    if (biome.id === "frost" && ["brute", "shaman"].includes(enemy.id)) weight *= 1.3;
    if (biome.id === "plague" && ["shaman", "cultist"].includes(enemy.id)) weight *= 1.4;
    return { enemy, weight };
  });
  const totalWeight = options.reduce((sum, item) => sum + item.weight, 0);
  let roll = Math.random() * totalWeight;
  for (const item of options) {
    roll -= item.weight;
    if (roll <= 0) return item.enemy;
  }
  return options[0].enemy;
}

// ========================================
// 적 생성
// ========================================

function createEnemies() {
  enemies = [];
  enemyProjectiles = [];
  const isBossFloor = floor % 5 === 0;
  const enemyCount = isBossFloor ? 1 : Math.min(12, 3 + floor);
  const safeDistance = 150;
  const biome = getCurrentBiome();

  for (let i = 0; i < enemyCount; i++) {
    let enemyX = 400;
    let enemyY = 100;
    if (!isBossFloor) {
      let attempts = 0;
      do {
        enemyX = random(60, 740);
        enemyY = random(60, 440);
        attempts++;
      } while (Math.hypot(player.x - enemyX, player.y - enemyY) < safeDistance && attempts < 40);
    }

    if (isBossFloor) {
      const bossConfig = BOSS_ARCHETYPES[biome.id] || BOSS_ARCHETYPES.crypt;
      if (gameRunning) markBossDiscovered(bossConfig.id);
      const baseHp = (460 + floor * 12) * bossConfig.hp * 2;
      enemies.push({
        x: enemyX, y: enemyY, size: 62, speed: 0.48 + Math.min(0.18, floor * 0.003),
        // 보스 너무 아팠음;; (피해 절반, 3 -> 1.5)
        hp: baseHp, maxHp: baseHp, damage: (12 + Math.floor(floor * 0.5)) * bossConfig.damage * 1.5,
        attackCooldown: 0, isBoss: true, isElite: false, bossName: bossConfig.name,
        bossIcon: bossConfig.icon, bossColor: bossConfig.color, bossElement: bossConfig.element,
        bossPhase: 1, phaseTwo: false,
        bossAttackCooldown: 105, bossAttackTimer: 0, bossAttackX: 0, bossAttackY: 0,
        bossAttackRadius: bossConfig.element === "fire" ? 92 : 78,
        bossMeleeRadius: 95, bossMeleeAngle: 0, bossMeleeLength: 155, bossMeleeWidth: 92,
        bossAttackType: "ranged", bossNextAttack: "melee", bossAttackEffectTimer: 0,
        bossSummonTimer: 1200, bossHealTimer: 900, bossHealFlash: 0,
        displayHp: baseHp
      });
      continue;
    }

    const archetype = chooseEnemyArchetype();
    if (gameRunning) markEnemyDiscovered(archetype.id);
    const routeElite = typeof nextRoomModifier !== "undefined" && nextRoomModifier === "elite";
    const isElite = routeElite || (floor >= 4 && Math.random() < Math.min(0.16, 0.035 + floor * 0.0025));
    const hp = (35 + floor * 8) * archetype.hp * (isElite ? (routeElite ? 2.45 : 2.15) : 1);
    enemies.push({
      x: enemyX, y: enemyY,
      size: archetype.size * (isElite ? 1.22 : 1),
      speed: archetype.speed * (1 + Math.min(0.25, floor * 0.004)),
      hp, maxHp: hp,
      damage: (4 + Math.floor(floor * 0.75)) * archetype.damage * (isElite ? (routeElite ? 1.6 : 1.45) : 1) * 3,
      attackCooldown: random(15, 50),
      isBoss: false,
      isElite,
      eliteName: isElite ? `정예 ${archetype.name}` : "",
      archetypeId: archetype.id,
      archetypeName: archetype.name,
      archetypeIcon: archetype.icon,
      color: isElite ? "#fbbf24" : archetype.color,
      rangedCooldown: random(45, 100), rangedWindup: 0, rangedAngle: 0,
      healCooldown: random(90, 150),
      specialCooldown: random(110, 175), specialWindup: 0, specialAngle: 0,
      specialTargetX: 0, specialTargetY: 0, lungeTimer: 0, lungeStartX: 0, lungeStartY: 0, lungeTargetX: 0, lungeTargetY: 0,
      burnTimer: 0,
      burnDamage: 0,
      displayHp: hp
    });
  }
}

function createEventElite() {
  const hp = 190 + floor * 28;
  return {
    x: 400, y: 100, size: 46, speed: 0.92, hp, maxHp: hp,
    damage: (11 + Math.floor(floor * 0.8)) * 3, attackCooldown: 30,
    isBoss: false, isElite: true, isEventElite: true,
    eliteName: "피의 투기장 수문장", archetypeId: "brute",
    archetypeName: "투기장 수문장", archetypeIcon: "♜", color: "#fbbf24",
    rangedCooldown: 100, rangedWindup: 0, rangedAngle: 0, healCooldown: 160, specialCooldown: 120, specialWindup: 0,
    specialAngle: 0, specialTargetX: 0, specialTargetY: 0, lungeTimer: 0, lungeStartX: 0, lungeStartY: 0, lungeTargetX: 0, lungeTargetY: 0, burnTimer: 0, burnDamage: 0, displayHp: hp
  };
}

// 보스전 하위 몹 웨이브 소환: 보스 주변에 일반 몬스터 3마리를 배치합니다.
function summonBossMinionWave(boss) {
  const waveSize = 3;
  for (let i = 0; i < waveSize; i++) {
    const archetype = chooseEnemyArchetype();
    if (gameRunning) markEnemyDiscovered(archetype.id);
    const angle = (Math.PI * 2 * i / waveSize) + random(-0.28, 0.28);
    const radius = random(105, 145);
    const size = archetype.size * 0.9;
    const x = Math.max(size, Math.min(canvas.width - size, boss.x + Math.cos(angle) * radius));
    const y = Math.max(size, Math.min(canvas.height - size, boss.y + Math.sin(angle) * radius));
    const hp = (35 + floor * 8) * archetype.hp * 0.72;
    enemies.push({
      x, y, size, speed: archetype.speed * (1 + Math.min(0.25, floor * 0.004)),
      hp, maxHp: hp,
      damage: (4 + Math.floor(floor * 0.75)) * archetype.damage * 0.75 * 3,
      attackCooldown: random(15, 40), isBoss: false, isElite: false, isBossMinion: true,
      archetypeId: archetype.id, archetypeName: archetype.name,
      archetypeIcon: archetype.icon, color: archetype.color,
      rangedCooldown: random(45, 85), rangedWindup: 0, rangedAngle: 0, healCooldown: random(90, 150),
      specialCooldown: random(130, 190), specialWindup: 0, specialAngle: 0,
      specialTargetX: 0, specialTargetY: 0, lungeTimer: 0, lungeStartX: 0, lungeStartY: 0, lungeTargetX: 0, lungeTargetY: 0,
      burnTimer: 0, burnDamage: 0, displayHp: hp
    });
  }
  showGameMessage(`${boss.bossName}가 하수인 웨이브를 소환했습니다!`);
}

// ========================================
// 플레이어 피해 처리
// ========================================

const ENEMY_ATTACK_SCALE = 0.75;

function damagePlayer(amount, sourceEnemy = null, elemental = null) {
  if (player.invincible > 0 || (typeof debugState !== "undefined" && debugState.enabled && debugState.godMode)) return false;
  if (sourceEnemy) amount *= ENEMY_ATTACK_SCALE;
  const reduced = Math.max(1, Math.ceil((amount - player.defense) * (1 - (player.damageReduction || 0))));
  player.hp -= reduced;
  player.invincible = 50;
  hitStop = Math.max(hitStop, 6);
  screenShake = Math.max(screenShake, 8);
  player.hurtFlash = 14;
  hitEffects.push({ x: player.x, y: player.y - player.size, damage: reduced, playerHit: true, life: 40, maxLife: 40 });
  playSound("playerHurt");

  if (elemental === "fire") {
    player.burnTimer = Math.max(player.burnTimer, 120);
  } else if (elemental === "poison") {
    player.poisonTimer = Math.max(player.poisonTimer || 0, 180);
  } else if (elemental === "frost") {
    player.slowTimer = Math.max(player.slowTimer, 180);
  }

  if (sourceEnemy && player.thornDamage > 0) {
    sourceEnemy.hp = Math.max(0, sourceEnemy.hp - player.thornDamage);
    createHitEffect(sourceEnemy, player.thornDamage);
  }

  if (player.hp <= 0 && player.reviveAvailable) {
    player.reviveAvailable = false;
    player.hp = Math.max(1, Math.ceil(player.maxHp * 0.35));
    player.invincible = 120;
    showGameMessage("불사조의 깃털이 발동했습니다!");
  }
  return true;
}

// ========================================
// 투사체 업데이트
// ========================================

function updateEnemyProjectiles() {
  for (let i = enemyProjectiles.length - 1; i >= 0; i--) {
    const projectile = enemyProjectiles[i];
    projectile.x += projectile.vx;
    projectile.y += projectile.vy;
    projectile.life--;

    if (projectile.life <= 0 || projectile.x < -20 || projectile.x > canvas.width + 20 || projectile.y < -20 || projectile.y > canvas.height + 20) {
      enemyProjectiles.splice(i, 1);
      continue;
    }

    const distance = Math.hypot(player.x - projectile.x, player.y - projectile.y);
    if (distance <= player.size / 2 + projectile.size) {
      damagePlayer(projectile.damage, projectile.source, projectile.element);
      enemyProjectiles.splice(i, 1);
    }
  }
}

// ========================================
// 적 업데이트
// ========================================

function updateEnemies() {
  if (abilitySelecting || shopSelecting || eventSelecting) return;

  const defeatedByStatus = [];

  enemies.forEach((enemy) => {
    if (enemy.hp <= 0) {
      defeatedByStatus.push(enemy);
      return;
    }

    // 화상 피해
    if (enemy.burnTimer > 0) {
      enemy.burnTimer--;
      if (enemy.burnTimer % 40 === 0 && enemy.burnDamage > 0) {
        enemy.hp = Math.max(0, enemy.hp - enemy.burnDamage);
        createHitEffect(enemy, enemy.burnDamage);
        if (enemy.hp <= 0) {
          defeatedByStatus.push(enemy);
          return;
        }
      }
    }

    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const distance = Math.max(0.001, Math.hypot(dx, dy));

    // ====================================
    // 보스별 고유 공격 패턴
    // ====================================
    if (enemy.isBoss) {
      if (enemy.bossAttackEffectTimer > 0) enemy.bossAttackEffectTimer--;
      if (enemy.bossHealFlash > 0) enemy.bossHealFlash--;

      // 20초마다 하수인 3마리를 한 웨이브로 소환합니다.
      enemy.bossSummonTimer--;
      if (enemy.bossSummonTimer <= 0) {
        summonBossMinionWave(enemy);
        enemy.bossSummonTimer = 1200;
      }

      // 15초마다 최대 체력의 5%를 회복합니다.
      enemy.bossHealTimer--;
      if (enemy.bossHealTimer <= 0) {
        const healAmount = Math.ceil(enemy.maxHp * 0.05);
        const actualHeal = Math.min(healAmount, enemy.maxHp - enemy.hp);
        enemy.hp = Math.min(enemy.maxHp, enemy.hp + healAmount);
        enemy.bossHealFlash = 45;
        if (actualHeal > 0) {
          showGameMessage(`${enemy.bossName}가 체력 ${actualHeal}을 회복했습니다!`);
        }
        enemy.bossHealTimer = 900;
      }

      if (!enemy.phaseTwo && enemy.hp <= enemy.maxHp * 0.5) {
        enemy.phaseTwo = true;
        enemy.bossPhase = 2;
        enemy.bossAttackCooldown = Math.min(enemy.bossAttackCooldown, 28);
        showGameMessage(`${enemy.bossName}의 힘이 폭주합니다!`);
      }

      if (enemy.bossAttackTimer > 0) {
        enemy.bossAttackTimer--;
        if (enemy.bossAttackTimer === 0) {
          enemy.bossAttackEffectTimer = 24;
          // 보스 속성과 공격 방식에 따라 서로 다른 전용 타격음을 재생합니다.
          const bossAttackSoundType = enemy.bossAttackType === "melee" ? "melee" : "ranged";
          playSound(`boss_${enemy.bossElement}_${bossAttackSoundType}`);
          const attackPower = (enemy.bossPhase === 2 ? 1.18 : 1) * 2;

          if (enemy.bossAttackType === "melee") {
            const px = player.x - enemy.x;
            const py = player.y - enemy.y;
            const forward = px * Math.cos(enemy.bossMeleeAngle) + py * Math.sin(enemy.bossMeleeAngle);
            const side = Math.abs(-px * Math.sin(enemy.bossMeleeAngle) + py * Math.cos(enemy.bossMeleeAngle));
            if (forward >= 0 && forward <= enemy.bossMeleeLength && side <= enemy.bossMeleeWidth / 2 + player.size / 2) {
              damagePlayer(Math.round((enemy.damage + 15) * attackPower), enemy, enemy.bossElement);
            }
          } else if (enemy.bossAttackType === "shadowOrb") {
            const aim = Math.atan2(enemy.bossAttackY - enemy.y, enemy.bossAttackX - enemy.x);
            enemyProjectiles.push({
              x: enemy.x, y: enemy.y, vx: Math.cos(aim) * 3.36, vy: Math.sin(aim) * 3.36,
              size: 10, damage: Math.round((enemy.bossElement === "shadow" ? enemy.damage / 3 : enemy.damage) * 6 * (enemy.bossElement === "shadow" ? (enemy.bossPhase === 2 ? 1.18 : 1) : attackPower)), life: 150,
              color: "#b78cff", element: "shadow", source: enemy
            });
          } else if (enemy.bossAttackType === "flameLine") {
            const px = player.x - enemy.x;
            const py = player.y - enemy.y;
            const forward = px * Math.cos(enemy.bossMeleeAngle) + py * Math.sin(enemy.bossMeleeAngle);
            const side = Math.abs(-px * Math.sin(enemy.bossMeleeAngle) + py * Math.cos(enemy.bossMeleeAngle));
            if (forward >= 0 && forward <= 230 && side <= 43 + player.size / 2) {
              damagePlayer(Math.round(enemy.damage * 1.35 * attackPower), enemy, "fire");
            }
            floorHazards.push({ type: "fire", x: enemy.x + Math.cos(enemy.bossMeleeAngle) * 125, y: enemy.y + Math.sin(enemy.bossMeleeAngle) * 125, radius: 48, warning: 0, active: 120, tick: 0, damage: 15 * ENEMY_ATTACK_SCALE });
          } else if (enemy.bossAttackType === "iceFan") {
            const aim = Math.atan2(enemy.bossAttackY - enemy.y, enemy.bossAttackX - enemy.x);
            const spread = enemy.bossPhase === 2 ? 0.72 : 0.58;
            for (let shot = -2; shot <= 2; shot++) {
              const angle = aim + (shot / 2) * spread;
              enemyProjectiles.push({
                x: enemy.x, y: enemy.y, vx: Math.cos(angle) * 3.15, vy: Math.sin(angle) * 3.15,
                size: shot === 0 ? 8 : 6, damage: Math.round(enemy.damage * 0.72 * 6 * attackPower), life: 175,
                color: "#8bd5f5", element: "frost", source: enemy
              });
            }
          } else if (enemy.bossAttackType === "poisonPool") {
            floorHazards.push({
              type: "poison", x: enemy.bossAttackX, y: enemy.bossAttackY,
              radius: enemy.bossAttackRadius || 76, warning: 0, active: enemy.bossPhase === 2 ? 300 : 220, tick: 0, damage: 9 * ENEMY_ATTACK_SCALE
            });
            const nearPool = Math.hypot(player.x - enemy.bossAttackX, player.y - enemy.bossAttackY);
            if (nearPool <= (enemy.bossAttackRadius || 76)) damagePlayer(Math.round(enemy.damage * 0.65 * attackPower), enemy, "poison");
          }

          enemy.bossAttackCooldown = enemy.bossPhase === 2 ? 78 : 112;
        }
      } else {
        if (enemy.bossAttackCooldown > 0) enemy.bossAttackCooldown--;

        if (enemy.bossAttackCooldown <= 0) {
          enemy.bossAttackX = player.x;
          enemy.bossAttackY = player.y;
          enemy.bossMeleeAngle = Math.atan2(dy, dx);

          // 지역 보스마다 공격 형태를 고정해 전투 경험을 구분합니다.
          if (enemy.bossElement === "shadow") {
            enemy.bossAttackType = distance <= enemy.bossMeleeLength ? "melee" : "shadowOrb";
          } else if (enemy.bossElement === "fire") {
            enemy.bossAttackType = "flameLine";
          } else if (enemy.bossElement === "frost") {
            enemy.bossAttackType = "iceFan";
          } else {
            enemy.bossAttackType = "poisonPool";
            enemy.bossAttackRadius = enemy.bossPhase === 2 ? 92 : 76;
          }

          const chargeTimes = { melee: 32, shadowOrb: 46, flameLine: 48, iceFan: 54, poisonPool: 62 };
          enemy.bossAttackTimer = enemy.bossPhase === 2 ? Math.max(18, chargeTimes[enemy.bossAttackType] - 10) : chargeTimes[enemy.bossAttackType];
          playSound("bossWarning");
        }

        // 보스별 이동 성향
        if (enemy.bossElement === "frost" && distance < 185) {
          enemy.x -= (dx / distance) * enemy.speed * 0.45;
          enemy.y -= (dy / distance) * enemy.speed * 0.45;
        } else if (enemy.bossElement === "poison" && distance < 145) {
          enemy.x -= (dx / distance) * enemy.speed * 0.3;
          enemy.y -= (dy / distance) * enemy.speed * 0.3;
        } else if (distance > 34) {
          const chaseFactor = enemy.bossElement === "fire" ? 0.72 : 1;
          enemy.x += (dx / distance) * enemy.speed * chaseFactor;
          enemy.y += (dy / distance) * enemy.speed * chaseFactor;
        }
      }
      return;
    }

    // ====================================
    // 일반 적 특성별 행동
    // ====================================
    const archetype = ENEMY_ARCHETYPES[enemy.archetypeId] || ENEMY_ARCHETYPES.ghoul;

    // 근접 적은 실제 공격 사거리 안에 들어왔을 때만 공격 준비를 시작합니다.
    // 주술사는 투사체를 사용하는 원거리 계열로 취급합니다(치유 능력은 그대로 유지).
    const isRangedEnemy = !!archetype.ranged || !!archetype.healer;
    const meleeAttackRange = enemy.archetypeId === "brute" ? 92 : enemy.archetypeId === "runner" ? 105 : 70;

    // 핏빛 추적자는 예고 후 실제 이동하는 돌진 동작을 수행합니다.
    if (enemy.lungeTimer > 0) {
      const progress = 1 - (enemy.lungeTimer - 1) / 12;
      enemy.x = enemy.lungeStartX + (enemy.lungeTargetX - enemy.lungeStartX) * progress;
      enemy.y = enemy.lungeStartY + (enemy.lungeTargetY - enemy.lungeStartY) * progress;
      // 돌진 길 한복판에 서 있어도 안 맞았음;; (마지막 프레임만 판정했음)
      // -> 매 프레임 검사, 한 번 맞으면 끝
      if (!enemy.lungeHit && Math.hypot(player.x - enemy.x, player.y - enemy.y) <= ENEMY_HITBOX.runnerLungeHalfWidth + player.size / 2) {
        enemy.lungeHit = damagePlayer(Math.round(enemy.damage * 1.35), enemy) !== false;
      }
      enemy.lungeTimer--;
      enemy.specialCooldown = Math.max(enemy.specialCooldown || 0, 1);
    }

    // 망령도 이제 아렌처럼 휘두름 (반월 검기 12프레임 동안 돌면서 판정, 한 번만 맞음)
    if (enemy.swingTimer > 0) {
      enemy.swingTimer--;
      if (enemy.swingTimer > 0) {
        const swingAngle = getGhoulSwingAngle(enemy);
        const centerX = enemy.x + Math.cos(swingAngle) * ENEMY_HITBOX.ghoulSwingOffset;
        const centerY = enemy.y + Math.sin(swingAngle) * ENEMY_HITBOX.ghoulSwingOffset;
        const toPlayerX = player.x - centerX;
        const toPlayerY = player.y - centerY;
        const angleToPlayer = Math.atan2(toPlayerY, toPlayerX);
        const swingDifference = Math.atan2(Math.sin(angleToPlayer - swingAngle), Math.cos(angleToPlayer - swingAngle));
        const inReach = Math.hypot(toPlayerX, toPlayerY) <= ENEMY_HITBOX.ghoulSwingRadius + player.size / 2;
        if (!enemy.swingHit && inReach && Math.abs(swingDifference) <= ENEMY_HITBOX.ghoulSwingHalfAngle) {
          enemy.swingHit = damagePlayer(Math.round(enemy.damage * 1.35), enemy) !== false;
        }
      }
    }

    // 일반 적도 고유 특수 공격을 사용합니다. 준비 동작 중에는 이동하지 않으며,
    // 준비 시작 시 저장한 방향/위치로 공격을 실행합니다.
    if (enemy.specialWindup > 0) {
      enemy.specialWindup--;
      if (enemy.specialWindup === 0) {
        const type = enemy.archetypeId || "ghoul";
        const attackAngle = Number.isFinite(enemy.specialAngle) ? enemy.specialAngle : Math.atan2(dy, dx);
        const attackDx = player.x - enemy.x;
        const attackDy = player.y - enemy.y;
        const attackDistance = Math.hypot(attackDx, attackDy);
        if (type === "brute") {
          enemy.specialEffectTimer = 16;
          enemy.slamX = enemy.x; enemy.slamY = enemy.y;
          // 묘지 파수꾼은 도약 후 착지 충격파를 일으킵니다.
          // 이전엔 판정이 원보다 컸음..? 원 밖인데 맞던 이유 (이제 둘 다 92)
          if (attackDistance <= ENEMY_HITBOX.bruteSlamRadius + player.size / 2) damagePlayer(Math.round(enemy.damage * 1.55), enemy);
          screenShake = Math.max(screenShake, 6);
        } else if (type === "ghoul") {
          // 여기선 휘두르기 시작만 함 (실제 판정은 위 swingTimer 블록)
          enemy.specialAngle = attackAngle;
          enemy.swingTimer = ENEMY_HITBOX.ghoulSwingDuration + 1;
          enemy.swingHit = false;
        } else if (type === "runner") {
          // 순간이동 대신 예고한 방향으로 12프레임 동안 돌진합니다.
          enemy.lungeStartX = enemy.x; enemy.lungeStartY = enemy.y;
          // 패치 전 세이브엔 lungeEnd가 없음 -> 없으면 지금 위치 (안 그럼 NaN 돼서 적이 증발함)
          enemy.lungeTargetX = Number.isFinite(enemy.lungeEndX) ? enemy.lungeEndX : enemy.x;
          enemy.lungeTargetY = Number.isFinite(enemy.lungeEndY) ? enemy.lungeEndY : enemy.y;
          enemy.lungeTimer = 12;
          enemy.lungeHit = false;
        } else if (type === "cultist") {
          const aim = Math.atan2(enemy.specialTargetY - enemy.y, enemy.specialTargetX - enemy.x);
          for (let shot = -1; shot <= 1; shot++) {
            const angle = aim + shot * 0.18;
            enemyProjectiles.push({ x: enemy.x, y: enemy.y, vx: Math.cos(angle) * 3.0, vy: Math.sin(angle) * 3.0, damage: enemy.damage * 0.58, size: 6, life: 135, color: enemy.color || "#a78bfa", source: enemy });
          }
        } else if (type === "shaman") {
          const aim = Math.atan2(enemy.specialTargetY - enemy.y, enemy.specialTargetX - enemy.x);
          enemyProjectiles.push({ x: enemy.x, y: enemy.y, vx: Math.cos(aim) * 2.45, vy: Math.sin(aim) * 2.45, damage: enemy.damage * 0.9, size: 9, life: 155, color: "#86b96c", element: "poison", source: enemy });
        }
        enemy.specialCooldown = type === "runner" ? 165 : type === "brute" ? 205 : 185;
      }
    } else {
      if (enemy.specialCooldown > 0) enemy.specialCooldown--;
      const canStartSpecial = isRangedEnemy || distance <= meleeAttackRange;
      if (enemy.specialCooldown <= 0 && canStartSpecial && enemy.lungeTimer <= 0) {
        enemy.specialAngle = Math.atan2(dy, dx);
        if (enemy.archetypeId === "runner") {
          const lungeDistance = ENEMY_HITBOX.runnerLungeDistance;
          enemy.lungeEndX = Math.max(enemy.size / 2, Math.min(canvas.width - enemy.size / 2, enemy.x + Math.cos(enemy.specialAngle) * lungeDistance));
          enemy.lungeEndY = Math.max(enemy.size / 2, Math.min(canvas.height - enemy.size / 2, enemy.y + Math.sin(enemy.specialAngle) * lungeDistance));
        }
        enemy.specialTargetX = player.x;
        enemy.specialTargetY = player.y;
        enemy.specialWindup = enemy.archetypeId === "cultist" ? 38 : enemy.archetypeId === "shaman" ? 42 : 30;
        enemy.specialWindupMax = enemy.specialWindup;
        playSound("enemyWarning");
      }
    }

    if (enemy.lungeTimer > 0) { /* 돌진 애니메이션 중에는 일반 추적 이동을 중단합니다. */ }
    else if (enemy.specialWindup <= 0 && isRangedEnemy) {
      // 원거리 적은 너무 가까워지면 후퇴하고, 사거리 안에서 투사체를 발사합니다.
      if (distance < 105) {
        enemy.x -= (dx / distance) * enemy.speed * 0.85;
        enemy.y -= (dy / distance) * enemy.speed * 0.85;
      } else if (distance > 235) {
        enemy.x += (dx / distance) * enemy.speed;
        enemy.y += (dy / distance) * enemy.speed;
      }
      if (enemy.rangedCooldown > 0) enemy.rangedCooldown--;
      // 기본 원거리 탄환도 발사 전 24프레임 동안 조준선을 표시합니다.
      if (enemy.rangedCooldown <= 0 && enemy.rangedWindup <= 0 && distance < 360) {
        enemy.rangedAngle = Math.atan2(dy, dx);
        enemy.rangedWindup = 24;
      }
      if (enemy.rangedWindup > 0) {
        enemy.rangedWindup--;
        if (enemy.rangedWindup === 0) {
          const projectileSpeed = 2.8 + Math.min(1.2, floor * 0.02);
          enemyProjectiles.push({
            x: enemy.x, y: enemy.y,
            vx: Math.cos(enemy.rangedAngle) * projectileSpeed,
            vy: Math.sin(enemy.rangedAngle) * projectileSpeed,
            damage: enemy.damage * 0.82,
            size: 6, life: 150, color: enemy.color || "#a78bfa",
            element: getCurrentBiome().id === "ember" ? "fire" : getCurrentBiome().id === "frost" ? "frost" : null,
            source: enemy
          });
          enemy.rangedCooldown = enemy.isElite ? 78 : 105;
        }
      }
    } else if (enemy.specialWindup <= 0 && !(enemy.swingTimer > 0)) {
      // 휘두르면서 쫓아오면 검기가 따라와서 못 피함 ㅠ (swing 중엔 멈춤)
      if (distance > 30) {
        enemy.x += (dx / distance) * enemy.speed;
        enemy.y += (dy / distance) * enemy.speed;
      }
    }

    // 주술사는 주변 아군 중 체력이 가장 낮은 대상을 회복합니다.
    if (archetype.healer) {
      if (enemy.healCooldown > 0) enemy.healCooldown--;
      if (enemy.healCooldown <= 0) {
        const ally = enemies
          .filter((other) => other !== enemy && !other.isBoss && other.hp > 0 && Math.hypot(other.x - enemy.x, other.y - enemy.y) < 145)
          .sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0];
        if (ally && ally.hp < ally.maxHp) {
          const heal = Math.ceil(ally.maxHp * 0.12);
          ally.hp = Math.min(ally.maxHp, ally.hp + heal);
          enemy.healFlash = 18;
        }
        enemy.healCooldown = 175;
      }
    }

    // 근접 접촉 피해
    if (!isRangedEnemy && distance < Math.max(22, (enemy.size + player.size) / 2 + 12)) {
      if (enemy.attackCooldown <= 0) {
        damagePlayer(enemy.damage, enemy, null);
        enemy.attackCooldown = enemy.isElite ? 48 : 60;
      }
    }

    if (enemy.attackCooldown > 0) enemy.attackCooldown--;
    if (enemy.healFlash > 0) enemy.healFlash--;
    if (enemy.specialEffectTimer > 0) enemy.specialEffectTimer--;

    // 원거리 적의 후퇴 동작 등으로 화면 밖으로 이탈하지 않도록 제한
    const margin = enemy.size / 2;
    enemy.x = Math.max(margin, Math.min(canvas.width - margin, enemy.x));
    enemy.y = Math.max(margin, Math.min(canvas.height - margin, enemy.y));
  });

  // 상태 효과 / 가시 반격으로 처치된 적 정리
  if (defeatedByStatus.length > 0) {
    const defeatedSet = new Set(defeatedByStatus);
    enemies = enemies.filter((enemy) => !defeatedSet.has(enemy));
    defeatedByStatus.forEach((enemy) => registerEnemyDefeat(enemy));
  }

  updateEnemyProjectiles();
}
