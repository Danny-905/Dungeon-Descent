function getRayLengthToCanvasEdge(x, y, angle, padding = 8) {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const candidates = [];
  if (dx > 0) candidates.push((canvas.width - padding - x) / dx);
  if (dx < 0) candidates.push((padding - x) / dx);
  if (dy > 0) candidates.push((canvas.height - padding - y) / dy);
  if (dy < 0) candidates.push((padding - y) / dy);
  return Math.max(0, Math.min(...candidates.filter(value => value >= 0)));
}

// ========================================
// 도트 스프라이트 로더 / 프레임 렌더러
// ========================================
const pixelSpriteSheets = {};
const pixelSpriteNames = [
  "player_knight", "player_mage",
  "enemy_ghoul", "enemy_brute", "enemy_runner", "enemy_cultist", "enemy_shaman",
  "boss_crypt", "boss_ember", "boss_frost", "boss_plague"
];

pixelSpriteNames.forEach((name) => {
  const image = new Image();
  image.src = `images/sprites/${name}.png`;
  pixelSpriteSheets[name] = image;
});

function drawPixelSprite(name, frame, x, y, width, height, flipX = false, row = 0) {
  const image = pixelSpriteSheets[name];
  if (!image || !image.complete || !image.naturalWidth) return false;
  const cellSize = (name === "player_knight" || name === "player_mage") ? Math.floor(image.naturalWidth / 4) : (name.startsWith("boss_") ? 48 : 32);
  const frameIndex = Math.max(0, Math.min(3, frame | 0));
  const rowIndex = Math.max(0, row | 0);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (flipX) {
    ctx.translate(x + width, y);
    ctx.scale(-1, 1);
    ctx.drawImage(image, frameIndex * cellSize, rowIndex * cellSize, cellSize, cellSize, 0, 0, width, height);
  } else {
    ctx.drawImage(image, frameIndex * cellSize, rowIndex * cellSize, cellSize, cellSize, x, y, width, height);
  }
  ctx.restore();
  return true;
}

// ========================================
// 게임 그리기
// ========================================

function drawMeleeTelegraph(path, fillPath, urgent, pulse, progress) {
  ctx.save();
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = "#eb2d41";
  ctx.fill(path);
  ctx.globalAlpha = 0.12 + progress * 0.16;
  ctx.fill(fillPath);
  ctx.globalAlpha = pulse;
  ctx.strokeStyle = urgent ? "rgba(255,145,145,1)" : "rgba(255,105,105,0.96)";
  ctx.lineWidth = urgent ? 4 : 2.5;
  ctx.stroke(path);
  ctx.restore();
}

function drawDebugHitboxes() {
  ctx.save();
  ctx.lineWidth = 1;

  ctx.strokeStyle = "cyan";
  ctx.beginPath();
  ctx.arc(player.x, player.y, player.size / 2, 0, Math.PI * 2);
  ctx.stroke();

  if (player.attacking) {
    const rangeScale = player.attackRange / 90;
    ctx.save();
    ctx.translate(player.x, player.y);
    if (player.attackStyle === "bolt") {
      const angle = Number.isFinite(player.attackAngle) ? player.attackAngle : getFacingAngle();
      const length = 168 * rangeScale;
      const halfWidth = 17 * rangeScale;
      ctx.rotate(angle);
      ctx.strokeRect(0, -halfWidth, length, halfWidth * 2);
    } else {
      const angle = getSwordAngle();
      const centerX = Math.cos(angle) * 15;
      const centerY = Math.sin(angle) * 15;
      const radius = 55 * rangeScale * (player.attackRangeMultiplier || 1);
      ctx.translate(centerX, centerY);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, -0.55, 0.55);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }

  enemies.forEach((enemy) => {
    ctx.strokeStyle = enemy.isBoss ? "magenta" : "yellow";
    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y, enemy.size / 2, 0, Math.PI * 2);
    ctx.stroke();

    const archetype = ENEMY_ARCHETYPES[enemy.archetypeId] || ENEMY_ARCHETYPES.ghoul;
    if (!enemy.isBoss && !archetype.ranged && !archetype.healer) {
      const contactRadius = Math.max(22, (enemy.size + player.size) / 2 + 12);
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, contactRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (!enemy.isBoss && enemy.archetypeId === "ghoul" && enemy.swingTimer > 0) {
      const angle = getGhoulSwingAngle(enemy);
      const centerX = enemy.x + Math.cos(angle) * ENEMY_HITBOX.ghoulSwingOffset;
      const centerY = enemy.y + Math.sin(angle) * ENEMY_HITBOX.ghoulSwingOffset;
      ctx.strokeStyle = "red";
      ctx.beginPath();
      ctx.moveTo(centerX, centerY);
      ctx.arc(centerX, centerY, ENEMY_HITBOX.ghoulSwingRadius, angle - ENEMY_HITBOX.ghoulSwingHalfAngle, angle + ENEMY_HITBOX.ghoulSwingHalfAngle);
      ctx.closePath();
      ctx.stroke();
    }

    if (!enemy.isBoss && enemy.archetypeId === "brute" && enemy.specialWindup > 0) {
      ctx.strokeStyle = "red";
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, ENEMY_HITBOX.bruteSlamRadius, 0, Math.PI * 2);
      ctx.stroke();
    }
  });

  ctx.strokeStyle = "orange";
  enemyProjectiles.forEach((projectile) => {
    ctx.beginPath();
    ctx.arc(projectile.x, projectile.y, projectile.size, 0, Math.PI * 2);
    ctx.stroke();
  });

  ctx.fillStyle = "cyan";
  ctx.font = "bold 12px Arial";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("DEBUG HITBOX", 20, 20);
  ctx.restore();
}

function drawDashPose(x, y, frame, lean) {
  const isKnight = player.characterId !== "mage";
  const flip = Math.abs(player.dashX) > 0.01 ? player.dashX < 0 : player.facing === "left";
  ctx.save();
  ctx.translate(x, y);
  ctx.transform(1, 0, -player.dashX * lean * 0.32, 1 - lean * 0.14, 0, lean * 2);
  const rendered = drawPixelSprite(isKnight ? "player_knight" : "player_mage",
    Math.floor(frame / 3) % 4, -32, -32, 64, 64, flip, isKnight ? 1 : 0);
  ctx.restore();
  return rendered;
}

function drawDashTrail() {
  if (!dashTrail.length) return;
  const start = dashTrail[0];
  const end = dashTrail[dashTrail.length - 1];
  const color = player.characterId === "mage" ? "#cf91ff" : "#58e5ff";
  const fade = 1 - end.age / 10;
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 5;
  for (const point of dashTrail) {
    if (point.frame % 3 || point.age < 1) continue;
    ctx.globalAlpha = (1 - point.age / 10) * 0.45;
    drawDashPose(point.x, point.y, point.frame, 1);
  }

  // 벽에 막히면 실제 이동한 거리만큼만 궤적을 그린다.
  const dx = end.endX - start.x;
  const dy = end.endY - start.y;
  const length = Math.hypot(dx, dy);
  ctx.translate(start.x, start.y);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.strokeStyle = color;
  if (start.frame === 0) {
    ctx.globalAlpha = 1 - start.age / 10;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 4 + start.age, 9 + start.age * 2, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (length > 6) {
    const glow = ctx.createLinearGradient(0, 0, length, 0);
    glow.addColorStop(0, "transparent");
    glow.addColorStop(0.7, color);
    glow.addColorStop(1, "#ffffff");
    ctx.fillStyle = glow;
    for (const offset of [-13, -5, 3, 11]) {
      const tip = length - Math.abs(offset) * 0.5;
      ctx.globalAlpha = fade * (Math.abs(offset) > 8 ? 0.85 : 0.55);
      ctx.beginPath();
      ctx.moveTo(0, offset * 1.4);
      ctx.lineTo(tip, offset - 1.5);
      ctx.lineTo(tip, offset + 1.5);
      ctx.fill();
    }
    ctx.fillStyle = color;
    for (const point of dashTrail) {
      const side = point.frame % 2 ? 1 : -1;
      const size = 3 - point.age * 0.2;
      ctx.globalAlpha = (1 - point.age / 10) * 0.9;
      ctx.fillRect(Math.hypot(point.x - start.x, point.y - start.y), side * (8 + point.age * 2), size, size);
    }
  }
  ctx.restore();
}

function drawDashGauge(hpY) {
  const cooldown = player.dashCooldown || 0;
  if (cooldown <= 0) return;
  const charge = Math.max(0, 1 - cooldown / (player.dashCooldownMax || 105));
  // 왼쪽 벽에서는 체력 바 위로, 위쪽 공간도 없으면 오른쪽으로 옮긴다.
  let x = player.x - 37;
  let y = Math.max(17, hpY + 3);
  if (x < 17) {
    if (hpY >= 34) {
      x = player.x - 6;
      y = hpY - 17;
    } else {
      x = player.x + 37;
    }
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.fillStyle = "#100f20";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#48455c";
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 13, -Math.PI / 2, -Math.PI / 2 + charge * Math.PI * 2);
  ctx.strokeStyle = "#65cce3";
  ctx.stroke();

  ctx.fillStyle = "#fff";
  ctx.font = "bold 11px Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText((Math.ceil(cooldown / 6) / 10).toFixed(1), 0, 1);
  ctx.restore();
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // 화면 흔들림
  ctx.save();

  // 일시정지/게임오버 화면 뒤에서 계속 흔들리지 않게
  if (screenShake > 0 && gameRunning) {
    const shakeX = (Math.random() - 0.5) * screenShake;
    const shakeY = (Math.random() - 0.5) * screenShake;

    ctx.translate(shakeX, shakeY);
  }

  // ====================================
  // 바닥 타일: 지역에 따라 색상과 장식 패턴이 달라집니다.
  // ====================================

  const biome = getCurrentBiome();
  canvas.style.background = biome.color;
  const TILE = 40;

  for (let x = 0; x < canvas.width; x += TILE) {
    for (let y = 0; y < canvas.height; y += TILE) {
      const tileShade = ((x / TILE + y / TILE) % 2 === 0) ? 0.045 : 0.0;
      ctx.fillStyle = biome.id === "crypt" ? `rgba(105,75,125,${tileShade})` : `rgba(255,255,255,${tileShade})`;
      ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = biome.grid;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x, y, TILE, TILE);
      const crackSeed = (x / TILE * 13 + y / TILE * 7 + floor * 3) % 19;
      if (crackSeed === 2 || crackSeed === 11) {
        ctx.strokeStyle = "rgba(5,3,11,0.38)"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x + 8, y + 8); ctx.lineTo(x + 14, y + 15); ctx.lineTo(x + 12, y + 22); ctx.stroke();
      }

      // 층 번호와 타일 좌표를 이용한 고정 장식 패턴
      const seed = (x / TILE * 17 + y / TILE * 31 + floor * 13) % 11;
      if (seed === 0 || seed === 6) {
        ctx.fillStyle = biome.accent;
        ctx.globalAlpha = 0.16;
        if (biome.id === "crypt") {
          ctx.fillRect(x + 10, y + 12, 3, 12);
          ctx.fillRect(x + 6, y + 19, 11, 3);
        } else if (biome.id === "ember") {
          ctx.fillRect(x + 8, y + 8, 3, 18);
          ctx.fillRect(x + 8, y + 22, 15, 3);
        } else if (biome.id === "frost") {
          ctx.fillRect(x + 18, y + 7, 3, 24);
          ctx.fillRect(x + 10, y + 17, 18, 3);
        } else {
          ctx.beginPath(); ctx.arc(x + 20, y + 20, 5, 0, Math.PI * 2); ctx.fill();
          ctx.fillRect(x + 18, y + 9, 3, 22);
        }
        ctx.globalAlpha = 1;
      }
    }
  }

  // ====================================
  // 던전 조명과 바닥 장식
  const ambient = ctx.createRadialGradient(canvas.width * 0.5, canvas.height * 0.48, 55, canvas.width * 0.5, canvas.height * 0.48, 440);
  ambient.addColorStop(0, "rgba(151,91,195,0.12)");
  ambient.addColorStop(0.68, "rgba(53,30,75,0.08)");
  ambient.addColorStop(1, "rgba(3,2,9,0.78)");
  ctx.fillStyle = ambient; ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save(); ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.globalAlpha = 0.13; ctx.strokeStyle = biome.id === "frost" ? "#8edaff" : biome.id === "ember" ? "#ff9b65" : "#c48be8"; ctx.lineWidth = 4;
  for (let r = 1; r <= 3; r++) { ctx.beginPath(); ctx.arc(0, 0, 42 * r, 0, Math.PI * 2); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(-142, 0); ctx.lineTo(142, 0); ctx.moveTo(0, -112); ctx.lineTo(0, 112); ctx.stroke();
  ctx.rotate(Math.PI / 4); ctx.strokeRect(-100, -100, 200, 200); ctx.restore();

  // 가장자리의 마법 화로와 보라색 조명
  [[34, 90], [canvas.width - 34, 90], [34, canvas.height - 82], [canvas.width - 34, canvas.height - 82]].forEach(([tx, ty], index) => {
    const glow = ctx.createRadialGradient(tx, ty, 2, tx, ty, 58);
    glow.addColorStop(0, "rgba(220,119,255,0.38)"); glow.addColorStop(1, "rgba(142,54,214,0)");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(tx, ty, 58, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#30203b"; ctx.fillRect(tx - 9, ty + 9, 18, 22);
    ctx.strokeStyle = "#8b6b9d"; ctx.lineWidth = 2; ctx.strokeRect(tx - 9, ty + 9, 18, 22);
    ctx.save(); ctx.shadowBlur = 18; ctx.shadowColor = "#c55cff"; ctx.fillStyle = index % 2 ? "#dc9cff" : "#bd65ff";
    ctx.beginPath(); ctx.moveTo(tx, ty - 17); ctx.quadraticCurveTo(tx + 15, ty - 2, tx, ty + 8); ctx.quadraticCurveTo(tx - 12, ty - 1, tx, ty - 17); ctx.fill(); ctx.restore();
  });

  ctx.fillStyle = "rgba(5,3,10,0.58)"; ctx.fillRect(0, 0, canvas.width, 16); ctx.fillRect(0, canvas.height - 16, canvas.width, 16); ctx.fillRect(0, 0, 16, canvas.height); ctx.fillRect(canvas.width - 16, 0, 16, canvas.height);
  ctx.strokeStyle = "rgba(145,112,162,0.48)"; ctx.lineWidth = 3; ctx.strokeRect(7, 7, canvas.width - 14, canvas.height - 14);

  // 플레이어 주변 횃불 조명 (적보다 먼저 그려서 바닥만 어두워짐)
  const playerLight = ctx.createRadialGradient(player.x, player.y, 60, player.x, player.y, 300);
  playerLight.addColorStop(0, "rgba(255,214,150,0.07)");
  playerLight.addColorStop(0.55, "rgba(0,0,0,0)");
  playerLight.addColorStop(1, "rgba(3,2,9,0.38)");
  ctx.fillStyle = playerLight; ctx.fillRect(0, 0, canvas.width, canvas.height);

  // ====================================
  // 보스별 공격 경고 영역
  // ====================================
  enemies.forEach((enemy) => {
    if (!enemy.isBoss || enemy.bossAttackTimer <= 0) return;
    const total = enemy.bossAttackType === "melee" ? 32 : enemy.bossAttackType === "shadowOrb" ? 46 : enemy.bossAttackType === "flameLine" ? 48 : enemy.bossAttackType === "iceFan" ? 54 : 62;
    const progress = Math.max(0, Math.min(1, 1 - enemy.bossAttackTimer / Math.max(1, total - (enemy.bossPhase === 2 ? 10 : 0))));
    const pulse = 0.72 + Math.sin(progress * Math.PI * 8) * 0.16;
    const urgent = progress >= 0.75;
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = enemy.bossColor || "#ff4646";
    ctx.fillStyle = enemy.bossColor || "#ff4646";
    ctx.lineWidth = 3;
    if (urgent) { ctx.globalAlpha = 1; ctx.shadowBlur = 10; ctx.shadowColor = enemy.bossColor || "#ff4646"; }

    if (enemy.bossAttackType === "melee" || enemy.bossAttackType === "flameLine") {
      ctx.translate(enemy.x, enemy.y);
      ctx.rotate(enemy.bossMeleeAngle);
      const length = enemy.bossAttackType === "flameLine" ? 230 : enemy.bossMeleeLength;
      const width = enemy.bossAttackType === "flameLine" ? 86 : enemy.bossMeleeWidth;
      ctx.globalAlpha = pulse * progress * 0.25;
      ctx.fillRect(0, -width * progress / 2, length * progress, width * progress);
      ctx.globalAlpha = urgent ? 1 : pulse;
      ctx.strokeRect(0, -width / 2, length, width);
      if (enemy.bossAttackType === "flameLine") {
        for (let x = 20; x < length; x += 38) {
          ctx.beginPath(); ctx.moveTo(x, -width / 2); ctx.lineTo(x + 12, 0); ctx.lineTo(x, width / 2); ctx.stroke();
        }
      }
    } else if (enemy.bossAttackType === "shadowOrb") {
      const shadowAim = Math.atan2(enemy.bossAttackY - enemy.y, enemy.bossAttackX - enemy.x);
       const shadowRange = getRayLengthToCanvasEdge(enemy.x, enemy.y, shadowAim);
       ctx.beginPath(); ctx.moveTo(enemy.x, enemy.y); ctx.lineTo(enemy.x + Math.cos(shadowAim) * shadowRange, enemy.y + Math.sin(shadowAim) * shadowRange); ctx.stroke();
      ctx.beginPath(); ctx.arc(enemy.bossAttackX, enemy.bossAttackY, 16 + progress * 10, 0, Math.PI * 2);
      ctx.globalAlpha = pulse * progress * 0.25; ctx.fill(); ctx.globalAlpha = urgent ? 1 : pulse; ctx.stroke();
    } else if (enemy.bossAttackType === "iceFan") {
      const aim = Math.atan2(enemy.bossAttackY - enemy.y, enemy.bossAttackX - enemy.x);
      for (let i = -2; i <= 2; i++) {
        const a = aim + (i / 2) * (enemy.bossPhase === 2 ? 0.72 : 0.58);
        const rayLength = getRayLengthToCanvasEdge(enemy.x, enemy.y, a);
         ctx.beginPath(); ctx.moveTo(enemy.x, enemy.y); ctx.lineTo(enemy.x + Math.cos(a) * rayLength, enemy.y + Math.sin(a) * rayLength); ctx.stroke();
      }
    } else if (enemy.bossAttackType === "poisonPool") {
      ctx.beginPath(); ctx.arc(enemy.bossAttackX, enemy.bossAttackY, enemy.bossAttackRadius || 76, 0, Math.PI * 2);
      ctx.globalAlpha = pulse * progress * 0.22; ctx.fill(); ctx.globalAlpha = urgent ? 1 : pulse; ctx.stroke();
      ctx.beginPath(); ctx.arc(enemy.bossAttackX, enemy.bossAttackY, (enemy.bossAttackRadius || 76) * 0.55, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  });

  // ====================================
  // 보스별 공격 발동 이펙트
  // ====================================
  enemies.forEach((enemy) => {
    if (!enemy.isBoss || enemy.bossAttackEffectTimer <= 0) return;
    const progress = enemy.bossAttackEffectTimer / 24;
    const alpha = Math.min(1, progress * 2.1);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    if (enemy.bossAttackType === "melee" || enemy.bossAttackType === "flameLine") {
      ctx.translate(enemy.x, enemy.y);
      ctx.rotate(enemy.bossMeleeAngle);
      const isFire = enemy.bossAttackType === "flameLine";
      const length = isFire ? 230 : enemy.bossMeleeLength;
      const width = isFire ? 86 : enemy.bossMeleeWidth;
      ctx.fillStyle = isFire ? `rgba(255,95,28,${alpha * 0.55})` : `rgba(255,35,75,${alpha * 0.6})`;
      ctx.fillRect(0, -width / 2, length, width);
      ctx.strokeStyle = isFire ? `rgba(255,220,125,${alpha})` : `rgba(255,235,190,${alpha})`;
      ctx.lineWidth = 5;
      ctx.strokeRect(0, -width / 2, length, width);
    } else if (enemy.bossAttackType === "shadowOrb") {
      const orbRadius = 12 + (1 - progress) * 14;
      ctx.beginPath(); ctx.arc(enemy.x, enemy.y, orbRadius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(178,115,255,${alpha * 0.75})`; ctx.fill();
      ctx.strokeStyle = `rgba(240,220,255,${alpha})`; ctx.lineWidth = 3; ctx.stroke();
    } else if (enemy.bossAttackType === "iceFan") {
      const aim = Math.atan2(enemy.bossAttackY - enemy.y, enemy.bossAttackX - enemy.x);
      for (let i = -2; i <= 2; i++) {
        const a = aim + (i / 2) * (enemy.bossPhase === 2 ? 0.72 : 0.58);
        const px = enemy.x + Math.cos(a) * 28;
        const py = enemy.y + Math.sin(a) * 28;
        ctx.beginPath(); ctx.arc(px, py, 5 + (1 - progress) * 4, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(150,225,255,${alpha})`; ctx.fill();
      }
    } else if (enemy.bossAttackType === "poisonPool") {
      const radius = enemy.bossAttackRadius || 76;
      ctx.beginPath(); ctx.arc(enemy.bossAttackX, enemy.bossAttackY, radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(130,220,75,${alpha * 0.38})`; ctx.fill();
      ctx.strokeStyle = `rgba(210,255,120,${alpha})`; ctx.lineWidth = 6; ctx.stroke();
    }
    ctx.restore();
  });

  // ====================================
  // 아이템
  // ====================================

  items.forEach((item) => {
    if (item.type === "gold") {
      ctx.fillStyle = "#ffd700";
    } else {
      ctx.fillStyle = "#4cff7a";
    }

    ctx.beginPath();

    ctx.arc(item.x, item.y, 8, 0, Math.PI * 2);

    ctx.fill();
  });

  // ====================================
  // 지역 환경 위험 영역
  // ====================================

  floorHazards.forEach((hazard) => {
    const isWarning = hazard.warning > 0;
    const color = hazard.type === "fire" ? "255,105,45" : hazard.type === "frost" ? "90,190,255" : "125,205,85";
    ctx.save();
    ctx.globalAlpha = isWarning ? 0.28 + Math.sin(hazard.warning * 0.18) * 0.12 : 0.34;
    ctx.fillStyle = `rgba(${color},${isWarning ? 0.42 : 0.65})`;
    ctx.beginPath(); ctx.arc(hazard.x, hazard.y, hazard.radius, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = isWarning ? 0.75 : 0.95;
    ctx.strokeStyle = `rgb(${color})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(hazard.x, hazard.y, hazard.radius, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  });

  // ====================================
  // 적 투사체
  // ====================================

  enemyProjectiles.forEach((projectile) => {
    ctx.save();
    ctx.shadowBlur = 12;
    ctx.shadowColor = projectile.color;
    ctx.fillStyle = projectile.color;
    ctx.beginPath();
    ctx.arc(projectile.x, projectile.y, projectile.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // ====================================
  // 적 그리기
  // ====================================

  enemies.forEach((enemy) => {
    // 피격 시 적이 살짝 흔들림
    let shakeX = 0;
    let shakeY = 0;

    if (enemy.hitShake > 0) {
      shakeX = (Math.random() - 0.5) * enemy.hitShake;
      shakeY = (Math.random() - 0.5) * enemy.hitShake;
    }

    const enemyX = enemy.x + shakeX;
    const windupProgress = enemy.specialWindup > 0
      ? 1 - enemy.specialWindup / Math.max(1, enemy.specialWindupMax || 30)
      : 0;
    const jumpOffset = !enemy.isBoss && enemy.archetypeId === "brute" && enemy.specialWindup > 0
      ? Math.sin(windupProgress * Math.PI) * 28
      : 0;
    const enemyY = enemy.y + shakeY - jumpOffset;

    // 일반 적 공격 예고: 공격 판정을 붉은 반투명 영역으로 채워 위험 범위를 명확히 표시합니다.
    if (!enemy.isBoss && enemy.specialWindup > 0) {
      const type = enemy.archetypeId || "ghoul";
      const angle = enemy.specialAngle || 0;
      const pulse = 0.7 + (Math.sin(Date.now() * 0.012) + 1) * 0.15;
      const urgent = windupProgress > 0.75;
      ctx.save();
      ctx.strokeStyle = "rgba(255,105,105,0.96)";
      ctx.fillStyle = "rgba(235,45,65,0.30)";
      ctx.lineWidth = 2.5;
      if (type === "brute") {
        const radius = ENEMY_HITBOX.bruteSlamRadius;
        const jump = Math.sin(windupProgress * Math.PI);
        // 예전엔 원이 같이 점프함;; (jumpOffset 들어간 enemyY 대신 바닥 기준 enemy.y 사용)
        ctx.fillStyle = "rgba(20,10,12,0.34)";
        ctx.beginPath(); ctx.ellipse(enemy.x, enemy.y, 34 * (1 - jump * 0.35), 10 * (1 - jump * 0.35), 0, 0, Math.PI * 2); ctx.fill();
        const path = new Path2D();
        path.arc(enemy.x, enemy.y, radius, 0, Math.PI * 2);
        const fillPath = new Path2D();
        fillPath.arc(enemy.x, enemy.y, radius * windupProgress, 0, Math.PI * 2);
        drawMeleeTelegraph(path, fillPath, urgent, pulse, windupProgress);
      } else if (type === "ghoul") {
        const radius = ENEMY_HITBOX.ghoulSwingOffset + ENEMY_HITBOX.ghoulSwingRadius;
        const spread = ENEMY_HITBOX.ghoulSwingArc / 2 + ENEMY_HITBOX.ghoulSwingHalfAngle;
        const path = new Path2D();
        path.moveTo(enemyX, enemyY);
        path.arc(enemyX, enemyY, radius, angle - spread, angle + spread);
        path.closePath();
        const fillPath = new Path2D();
        fillPath.moveTo(enemyX, enemyY);
        fillPath.arc(enemyX, enemyY, radius * windupProgress, angle - spread, angle + spread);
        fillPath.closePath();
        drawMeleeTelegraph(path, fillPath, urgent, pulse, windupProgress);
      } else if (type === "runner") {
        const radius = ENEMY_HITBOX.runnerLungeHalfWidth;
        const deltaX = enemy.lungeEndX - enemy.x;
        const deltaY = enemy.lungeEndY - enemy.y;
        const progressEndX = enemy.x + deltaX * windupProgress;
        const progressEndY = enemy.y + deltaY * windupProgress;
        const path = new Path2D();
        const fillPath = new Path2D();
        const addCapsule = (shape, startX, startY, endX, endY) => {
          const segmentX = endX - startX;
          const segmentY = endY - startY;
          const length = Math.hypot(segmentX, segmentY);
          if (length === 0) {
            shape.arc(startX, startY, radius, 0, Math.PI * 2);
            return;
          }
          const segmentAngle = Math.atan2(segmentY, segmentX);
          const normalX = -Math.sin(segmentAngle) * radius;
          const normalY = Math.cos(segmentAngle) * radius;
          shape.moveTo(startX + normalX, startY + normalY);
          shape.lineTo(endX + normalX, endY + normalY);
          shape.arc(endX, endY, radius, segmentAngle + Math.PI / 2, segmentAngle - Math.PI / 2, true);
          shape.lineTo(startX - normalX, startY - normalY);
          shape.arc(startX, startY, radius, segmentAngle - Math.PI / 2, segmentAngle + Math.PI / 2, true);
          shape.closePath();
        };
        addCapsule(path, enemy.x, enemy.y, enemy.lungeEndX, enemy.lungeEndY);
        addCapsule(fillPath, enemy.x, enemy.y, progressEndX, progressEndY);
        drawMeleeTelegraph(path, fillPath, urgent, pulse, windupProgress);
      } else if (type === "cultist" || type === "shaman") {
        const shotCount = type === "cultist" ? 3 : 1;
        const spread = type === "cultist" ? 0.18 : 0;
        const halfWidth = type === "cultist" ? 5 : 8;
        for (let shot = 0; shot < shotCount; shot++) {
          const offset = shot - (shotCount - 1) / 2;
          const a = angle + offset * spread;
          const range = getRayLengthToCanvasEdge(enemyX, enemyY, a);
          ctx.save(); ctx.translate(enemyX, enemyY); ctx.rotate(a);
          ctx.fillRect(0, -halfWidth, range, halfWidth * 2);
          ctx.strokeRect(0, -halfWidth, range, halfWidth * 2);
          ctx.restore();
        }
      }
      ctx.restore();
    }

    // 기본 원거리 탄환의 예고선도 실제 사거리 끝까지 표시합니다.
    if (!enemy.isBoss && enemy.rangedWindup > 0) {
      const angle = enemy.rangedAngle || 0;
      const range = getRayLengthToCanvasEdge(enemyX, enemyY, angle);
      ctx.save();
      ctx.translate(enemyX, enemyY); ctx.rotate(angle);
      const alpha = 0.55 + Math.sin((24 - enemy.rangedWindup) * 0.55) * 0.18;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(235,55,75,0.22)";
      ctx.strokeStyle = "rgba(255,115,125,0.96)";
      ctx.lineWidth = 2;
      ctx.fillRect(0, -8, range, 16);
      ctx.strokeRect(0, -8, range, 16);
      ctx.restore();
    }

    // 망령 검기 + 잔상 2개 (판정이랑 같은 각도라 보이는 대로 맞음)
    if (!enemy.isBoss && enemy.swingTimer > 0 && enemy.swingTimer <= ENEMY_HITBOX.ghoulSwingDuration) {
      const swingAngle = getGhoulSwingAngle(enemy);
      const radius = ENEMY_HITBOX.ghoulSwingRadius;
      const offset = ENEMY_HITBOX.ghoulSwingOffset;
      const halfAngle = ENEMY_HITBOX.ghoulSwingHalfAngle;
      const step = ENEMY_HITBOX.ghoulSwingArc / (ENEMY_HITBOX.ghoulSwingDuration - 1);
      ctx.save();
      // 피격 흔들림 빼고 그림 (판정 위치랑 어긋나면 안 됨)
      ctx.translate(enemy.x, enemy.y);
      ctx.globalCompositeOperation = "lighter";
      for (let ghost = 2; ghost >= 1; ghost--) {
        const ghostAngle = swingAngle - ghost * step;
        if (ghostAngle < enemy.specialAngle - ENEMY_HITBOX.ghoulSwingArc / 2) continue;
        ctx.save();
        ctx.rotate(ghostAngle);
        ctx.globalAlpha = ghost === 1 ? 0.35 : 0.15;
        ctx.fillStyle = "rgba(255,70,85,0.85)";
        ctx.beginPath(); ctx.arc(offset, 0, radius, -halfAngle, halfAngle); ctx.lineTo(offset, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.rotate(swingAngle);
      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(255,70,85,0.85)";
      ctx.beginPath(); ctx.arc(offset, 0, radius, -halfAngle, halfAngle); ctx.lineTo(offset, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,170,160,0.55)";
      ctx.beginPath(); ctx.arc(offset, 0, Math.max(1, radius - 8), -0.42, 0.42); ctx.lineTo(offset, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(255,230,220,1)";
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(offset, 0, radius, -halfAngle, halfAngle); ctx.stroke();
      ctx.restore();
    }

    // 공격 발동 순간에도 같은 범위를 더 진한 붉은색으로 짧게 강조합니다.
    if (!enemy.isBoss && enemy.specialEffectTimer > 0 && enemy.archetypeId === "brute") {
      ctx.save();
      const progress = 1 - enemy.specialEffectTimer / 16;
      const radius = ENEMY_HITBOX.bruteSlamRadius * Math.max(0.08, progress);
      const groundX = enemy.slamX;
      const groundY = enemy.slamY;
      // 착지 충격파가 바깥쪽으로 퍼지는 링으로 표현됩니다.
      ctx.globalAlpha = enemy.specialEffectTimer / 16;
      ctx.strokeStyle = "#ff6b6b"; ctx.fillStyle = "rgba(255,35,55,0.18)";
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(groundX, groundY, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(groundX, groundY, radius * 0.68, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 2;
      for (let crack = 0; crack < 7; crack++) {
        const angle = crack * Math.PI * 2 / 7;
        const innerRadius = radius * 0.78;
        ctx.beginPath();
        ctx.moveTo(groundX + Math.cos(angle) * innerRadius, groundY + Math.sin(angle) * innerRadius);
        ctx.lineTo(groundX + Math.cos(angle) * (innerRadius + 8), groundY + Math.sin(angle) * (innerRadius + 8));
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4프레임 도트 스프라이트: 이동 중 프레임을 교체해 걷는 동작을 표현합니다.
    const animationClock = gamePaused ? 0 : Date.now();
    const spriteFrame = Math.floor(animationClock / (enemy.isBoss ? 210 : 145)) % 4;
    if (enemy.isBoss) {
      const powered = enemy.phaseTwo || enemy.bossPhase === 2;
      const pulse = 0.62 + Math.sin(Date.now() * (powered ? 0.009 : 0.005)) * (powered ? 0.2 : 0.12);
      const radius = enemy.size * (powered ? 1.05 : 0.9);
      ctx.save();
      ctx.globalAlpha = pulse;
      const aura = ctx.createRadialGradient(enemyX, enemyY + enemy.size * 0.38, 1, enemyX, enemyY + enemy.size * 0.38, radius);
      aura.addColorStop(0, enemy.bossColor || "#ff4646");
      aura.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = aura;
      ctx.beginPath(); ctx.ellipse(enemyX, enemyY + enemy.size * 0.42, radius, enemy.size * 0.28, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    if (!enemy.isBoss) {
      if (enemy.archetypeId === "runner" && enemy.lungeTimer > 0) {
        for (let trail = 1; trail <= 3; trail++) {
          const back = trail / 4;
          ctx.save();
          ctx.globalAlpha = trail === 1 ? 0.35 : trail === 2 ? 0.22 : 0.1;
          ctx.fillStyle = enemy.color || "#e84a5f";
          ctx.beginPath();
          ctx.arc(enemy.x + (enemy.lungeStartX - enemy.x) * back, enemy.y + (enemy.lungeStartY - enemy.y) * back, enemy.size * 0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      if ((enemy.archetypeId === "cultist" || enemy.archetypeId === "shaman") && (enemy.specialWindup > 0 || enemy.rangedWindup > 0)) {
        const progress = Math.max(
          enemy.specialWindup > 0 ? windupProgress : 0,
          enemy.rangedWindup > 0 ? 1 - enemy.rangedWindup / 24 : 0
        );
        ctx.save();
        ctx.fillStyle = "#ffb45c";
        ctx.shadowColor = "#ff7043";
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(enemyX, enemyY, 3 + progress * 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (!(enemy.archetypeId === "brute" && enemy.specialWindup > 0)) {
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.fillStyle = "#000";
        ctx.beginPath();
        ctx.ellipse(enemy.x, enemy.y + enemy.size * 0.38, enemy.size * 0.46, enemy.size * 0.16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    const spriteKey = enemy.isBoss ? `boss_${enemy.bossElement === "fire" ? "ember" : enemy.bossElement === "frost" ? "frost" : enemy.bossElement === "poison" ? "plague" : "crypt"}` : `enemy_${enemy.archetypeId || "ghoul"}`;
    const spriteSize = enemy.isBoss ? enemy.size * 1.8 : enemy.size * 1.9;
    const facingLeft = (enemy.x > player.x);
    const rendered = drawPixelSprite(spriteKey, spriteFrame, enemyX - spriteSize / 2, enemyY - spriteSize / 2, spriteSize, spriteSize, facingLeft);
    if (!rendered) {
      ctx.fillStyle = enemy.hitFlash > 0 ? "#fff" : (enemy.isBoss ? enemy.bossColor : enemy.color || "#e84a5f");
      ctx.fillRect(enemyX - enemy.size / 2, enemyY - enemy.size / 2, enemy.size, enemy.size);
    } else if (enemy.hitFlash > 0) {
      ctx.save(); ctx.globalAlpha = 0.55; ctx.fillStyle = "#fff"; ctx.fillRect(enemyX - spriteSize / 2, enemyY - spriteSize / 2, spriteSize, spriteSize); ctx.restore();
    }

    // 화상 및 회복 이펙트
    if (enemy.burnTimer > 0) {
      ctx.strokeStyle = "rgba(255,130,45,0.8)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(enemyX, enemyY, enemy.size / 2 + 4, 0, Math.PI * 2); ctx.stroke();
    }
    if (enemy.healFlash > 0) {
      ctx.fillStyle = "#86efac"; ctx.font = "bold 14px Arial"; ctx.textAlign = "center"; ctx.fillText("+", enemyX, enemyY - enemy.size / 2 - 7);
    }
    if (enemy.bossHealFlash > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.85, enemy.bossHealFlash / 30);
      ctx.strokeStyle = "#4ade80"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(enemyX, enemyY, enemy.size / 2 + 12 + (45 - enemy.bossHealFlash) * 0.45, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#86efac"; ctx.font = "bold 15px Arial"; ctx.textAlign = "center";
      ctx.fillText("+", enemyX, enemyY - enemy.size / 2 - 20);
      ctx.restore();
    }

    // 보스/정예 이름표
    if (enemy.isBoss || enemy.isElite) {
      ctx.fillStyle = enemy.isBoss ? "#f5d0fe" : "#fde68a";
      ctx.font = "bold 12px Arial"; ctx.textAlign = "center";
      ctx.fillText(enemy.bossName || enemy.eliteName || "정예", enemyX, enemyY - enemy.size / 2 - 13);
    } else {
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      ctx.font = "11px Arial"; ctx.textAlign = "center";
      ctx.fillText(enemy.archetypeIcon || "", enemyX, enemyY + 4);
    }

    // 적 크기에 비례하는 체력바
    const barWidth = enemy.isBoss ? 74 : enemy.isElite ? 48 : 36;
    const barY = enemyY - enemy.size / 2 - (enemy.isBoss || enemy.isElite ? 8 : 5);
    ctx.fillStyle = "#25202b";
    ctx.fillRect(enemyX - barWidth / 2, barY, barWidth, 5);
    ctx.fillStyle = "#ffb347";
    ctx.fillRect(enemyX - barWidth / 2, barY, barWidth * Math.max(0, enemy.displayHp / enemy.maxHp), 5);
    ctx.fillStyle = enemy.isBoss ? "#e879f9" : "#ff5555";
    ctx.fillRect(enemyX - barWidth / 2, barY, barWidth * Math.max(0, enemy.hp / enemy.maxHp), 5);
  });

  // ====================================
  // 플레이어
  // ====================================

  drawDashTrail();

  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.beginPath(); ctx.ellipse(player.x, player.y + player.size * 0.42, player.size * 0.48, player.size * 0.18, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  if ((player.hurtFlash || 0) > 0) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const hurtAlpha = player.hurtFlash / 14 * 0.35;
    const hurtFlash = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, Math.min(canvas.width, canvas.height) * 0.3, canvas.width / 2, canvas.height / 2, Math.max(canvas.width, canvas.height) * 0.72);
    hurtFlash.addColorStop(0, "rgba(255,40,40,0)");
    hurtFlash.addColorStop(1, `rgba(255,40,40,${hurtAlpha})`);
    ctx.fillStyle = hurtFlash;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  if (player.hp / player.maxHp < 0.3) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const pulse = 0.13 + (Math.sin(Date.now() / 420) + 1) * 0.035;
    const vignette = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, Math.min(canvas.width, canvas.height) * 0.3, canvas.width / 2, canvas.height / 2, Math.max(canvas.width, canvas.height) * 0.72);
    vignette.addColorStop(0, "rgba(180,0,0,0)");
    vignette.addColorStop(1, `rgba(220,0,0,${pulse})`);
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  const dash = dashTrail[dashTrail.length - 1];
  const leaning = dash && dash.age < 3 && !player.attacking &&
    drawDashPose(player.x, player.y, dash.frame, 1 - dash.age / 3);
  if (!leaning && player.invincible % 10 < 5) {
    const animationClock = gamePaused ? 0 : Date.now();
    const isKnight = (player.characterId || "knight") === "knight";
    let spriteFrame = 0;
    let spriteRow = 0;
    if (isKnight) {
      if (player.attacking) {
        const duration = Math.max(1, player.attackTimerMax || 12);
        const progress = 1 - Math.max(0, player.attackTimer || 0) / duration;
        spriteFrame = Math.min(3, Math.floor(progress * 4));
        spriteRow = 2;
      } else if (player.moving) {
        spriteFrame = Math.floor(animationClock / 115) % 4;
        spriteRow = 1;
      } else {
        spriteFrame = Math.floor(animationClock / 320) % 4;
        spriteRow = 0;
      }
    } else {
      spriteFrame = player.moving ? Math.floor(animationClock / 115) % 4 : (player.attacking ? 2 : 0);
    }
    const playerSpriteSize = 64;
    const spriteKey = `player_${player.characterId || "knight"}`;
    const rendered = drawPixelSprite(spriteKey, spriteFrame, player.x - playerSpriteSize / 2, player.y - playerSpriteSize / 2, playerSpriteSize, playerSpriteSize, player.facing === "left", spriteRow);
    if (!rendered) {
      ctx.fillStyle = "#9ca3af";
      ctx.fillRect(player.x - player.size / 2, player.y - player.size / 2, player.size, player.size);
    }
  }

  // 상태이상에 걸리면 캐릭터 외곽에 속성 색상 테두리를 표시합니다.
  const hasPoison = (player.poisonTimer || 0) > 0;
  const hasSlow = (player.slowTimer || 0) > 0;
  if (hasPoison || hasSlow) {
    const statusColor = hasPoison ? "#8ee36b" : "#72dfff";
    ctx.save();
    ctx.strokeStyle = statusColor; ctx.fillStyle = statusColor;
    ctx.shadowColor = statusColor; ctx.shadowBlur = 14;
    ctx.globalAlpha = 0.75 + Math.sin(Date.now() / 120) * 0.18;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(player.x, player.y, 25 + Math.sin(Date.now() / 160) * 2, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  // 화면 왼쪽 위에 상태이상 종류와 남은 시간을 표시합니다.
  const activeStatuses = [];
  if (player.burnTimer > 0) activeStatuses.push({ label: "화상", timer: player.burnTimer, color: "#ff925b" });
  if (hasPoison) activeStatuses.push({ label: "중독", timer: player.poisonTimer, color: "#8ee36b" });
  if (hasSlow) activeStatuses.push({ label: "둔화", timer: player.slowTimer, color: "#72dfff" });
  if (activeStatuses.length) {
    ctx.save();
    ctx.font = "bold 12px Arial"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    activeStatuses.forEach((status, index) => {
      const y = 26 + index * 25;
      ctx.fillStyle = "rgba(8,10,18,0.82)";
      ctx.fillRect(20, y - 10, 104, 20);
      ctx.strokeStyle = status.color; ctx.lineWidth = 1.5; ctx.strokeRect(20, y - 10, 104, 20);
      ctx.fillStyle = status.color;
      ctx.fillText(`${status.label}  ${(status.timer / 60).toFixed(1)}초`, 27, y);
    });
    ctx.restore();
  }

  // ====================================
  // 타격 숫자와 파티클 그리기
  // ====================================

  drawHitEffects();

  // ====================================
  // 검기
  // ====================================

  drawSword();

  // ====================================
  // 플레이어 HP
  // ====================================

  const hpY = Math.max(3, player.y - 32);
  ctx.fillStyle = "#333";
  ctx.fillRect(player.x - 20, hpY, 40, 6);
  ctx.fillStyle = "#4cff7a";
  ctx.fillRect(player.x - 20, hpY, 40 * (player.hp / player.maxHp), 6);
  drawDashGauge(hpY);

  if (typeof debugState !== "undefined" && debugState.enabled && debugState.hitboxes) drawDebugHitboxes();

  // 층 이동 페이드 + 층 이름
  if (floorTransition > 0) {
    const a = floorTransition / 40;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = `rgba(5,3,10,${a})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (a > 0.25) {
      ctx.globalAlpha = a;
      ctx.fillStyle = "#e9d8ff";
      ctx.font = "bold 34px Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`지하 ${floor}층`, canvas.width / 2, canvas.height / 2);
    }
    ctx.restore();
    if (!gamePaused) floorTransition -= 1;
  }

  ctx.restore();
}

// ========================================
// 검기 그리기
// ========================================

function drawSword() {
  if (!player.attacking) return;
  const rangeScale = (player.attackRange / 90) * (player.attackRangeMultiplier || 1);
  const radius = 55 * rangeScale;
  const swingState = getAttackSwingState();
  const progress = swingState.progress;
  const intensity = Math.sin(progress * Math.PI);
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.globalCompositeOperation = "lighter";

  if (player.attackStyle === "bolt") {
    // 엘리안: 마우스로 조준한 실제 공격 각도를 사용해 360도 전 방향으로 발사합니다.
    const angle = Number.isFinite(player.attackAngle) ? player.attackAngle : getFacingAngle(player.direction);
    const length = 168 * (player.attackRange / 90);
    const width = 10 + intensity * 8;
    ctx.rotate(angle);
    const gradient = ctx.createLinearGradient(8, 0, length, 0);
    gradient.addColorStop(0, "rgba(115,225,255,0.9)");
    gradient.addColorStop(0.65, "rgba(170,135,255,0.75)");
    gradient.addColorStop(1, "rgba(225,210,255,0.05)");
    ctx.fillStyle = gradient;
    ctx.fillRect(8, -width / 2, length, width);
    ctx.strokeStyle = "rgba(220,250,255,0.95)";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(length, 0); ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const x = 24 + i * 35 + progress * 28;
      ctx.fillStyle = "rgba(190,160,255,0.9)";
      ctx.fillRect(x, -3, 5, 6);
    }
    // 발사 방향이 한눈에 보이도록 마력탄 끝부분을 밝은 창끝 형태로 강조합니다.
    ctx.fillStyle = "rgba(235,250,255,0.98)";
    ctx.beginPath();
    ctx.moveTo(length + 10, 0);
    ctx.lineTo(length - 7, -width * 0.72);
    ctx.lineTo(length - 3, 0);
    ctx.lineTo(length - 7, width * 0.72);
    ctx.closePath();
    ctx.fill();
  } else {
    // 아렌의 원본 검기 모션: 휘두르는 각도에 맞춰 반월형 검기가 함께 회전합니다.
    ctx.rotate(getSwordAngle());
    const palettes = {
      knight: { outer: "rgba(255,255,255,0.90)", inner: "rgba(255,255,255,0.55)", edge: "rgba(255,255,255,1)" },
      rogue: { outer: "rgba(177,105,255,0.92)", inner: "rgba(225,190,255,0.64)", edge: "rgba(240,215,255,1)" },
      berserker: { outer: "rgba(235,48,62,0.94)", inner: "rgba(255,165,155,0.66)", edge: "rgba(255,220,210,1)" }
    };
    const palette = palettes[player.attackColor] || palettes.knight;

    // 원본과 같은 반월형 궤적과 중심 오프셋을 사용합니다.
    ctx.beginPath();
    ctx.arc(15, 0, radius, -0.55, 0.55);
    ctx.lineTo(15, 0);
    ctx.closePath();
    ctx.fillStyle = palette.outer;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(15, 0, Math.max(1, radius - 8), -0.42, 0.42);
    ctx.lineTo(15, 0);
    ctx.closePath();
    ctx.fillStyle = palette.inner;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(15, 0, radius, -0.55, 0.55);
    ctx.strokeStyle = palette.edge;
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.restore();
}
