# Dungeon Descent — BUILD 0.10.17

## UI / UX refinement
- Removed the redundant heart row; HP is represented by the numeric vitality label and HP bar only.
- Removed the decorative, non-interactive exploration supplies panel.
- Event outcomes are communicated through transient center messages; regular events proceed directly to the floor countdown.
- Reworked the codex/achievement window with a themed scroll area and a close button fixed in the header, so users can close it without scrolling to the bottom.
- Preserved the existing game systems, progression, assets, and approved relic images.

## Run
Open `index.html` in a modern desktop browser.

Controls: WASD move · Left mouse click (attack toward pointer) or arrow keys attack · Space or Shift dash · ESC pause.

## BUILD 0.10.6 updates
- Pause menu is now a centered modal overlay.
- Critical-hit damage numbers are red; the separate critical-hit banner was removed.
- No-cost beneficial events (Rest Shrine and Ancient Fountain) no longer offer a skip option.
- Route selection is shown every third floor instead of every floor; other floors advance automatically after the countdown.
- Playable character selection is limited to 아렌 and 엘리안, with character names simplified. Legacy saves referencing removed characters fall back to 아렌.
- Left mouse click attacks toward the clicked cardinal direction; keyboard direction attacks remain supported.


## BUILD 0.10.6 updates
- Floor-clear countdown reduced from 5 seconds to 2 seconds.
- During the floor-clear countdown, dropped gold and healing orbs are rapidly pulled toward the player and collected on contact.


BUILD 0.10.6: 엘리안 마력탄의 360도 시각 방향 수정, 레벨업 자동 성장 방식 복구, 상점의 개별 유물 판매 방식 적용.


## BUILD 0.10.7 updates
- Bosses summon a wave of 3 subordinate monsters every 20 seconds.
- Bosses recover up to 5% of maximum HP every 15 seconds, with a visible healing effect.
- Boss ranged projectiles (shadow orb and frost fan) move 5% faster and deal 6 times their previous damage (a 500% increase).


## BUILD 0.10.8 updates
- Replaced the left-side relic inventory's icon-only tiles with achievement-style cards showing each relic's icon, name, and effect summary.
- Reworked the pause-menu relic inventory to use the same achievement-style card layout while preserving its hover/focus detail panel.
- Removed the relic lists' fixed-height inner scrolling so the cards expand naturally with the collection.


## BUILD 0.10.9 updates
- 일시 정지 화면에서 보유 유물이 없을 때 안내 문구가 한 줄로 표시되도록 수정.
- 플레이 화면 왼쪽 아래 보유 유물 목록을 이름/설명 없이 유물 이미지 중심으로 표시하도록 변경.


## BUILD 0.10.11
- 중앙 알림을 한 번 표시한 뒤 2초 동안 페이드아웃하도록 변경
- 하단의 회피 안내와 탐험 진행 중 표시 제거
- 전투 능력치 패널에서 최대 체력 항목 제거 (HP 바 표시는 유지)


## BUILD 0.10.13 updates
- 상점에서 유물을 구매하면 해당 상품만 현재 재고에서 제거되며, 빈자리는 자동으로 채워지지 않습니다.
- 새로운 유물 재고는 재고 새로고침을 실행했을 때만 입고됩니다.
- 상점 방문당 유물 구매 제한을 제거했습니다.


## BUILD 0.10.13 updates
- 안식의 성소 이벤트 결과 팝업을 생략하고 회복 메시지 후 바로 다음 진행 단계로 이동합니다.
- 중앙 메시지는 1초간 유지된 뒤 2초 동안 페이드아웃됩니다.
- 오른쪽 HUD에 활성화된 유물 시너지 이름을 표시하고, 마우스오버 시 커서 위치를 따라 효과 설명을 표시합니다.


## BUILD 0.10.14 — Resume Save Integrity
- Run saves now include the current floor's remaining enemies and uncollected items.
- Resume restores the saved floor state instead of respawning enemies and gold drops, preventing repeated XP/gold farming by returning to the main menu and resuming.
- Player position is restored from the save instead of being reset to the room center.
- Floor-clear countdown saves still advance to the next floor exactly once.


## BUILD 0.10.15 — Event & Message Layout
- Removed the event-result confirmation overlay; event outcomes are communicated through the transient center message and the floor countdown begins immediately (trial events retain their combat flow).
- Lowered the next-floor countdown panel slightly.
- Repositioned the transient center message directly below the countdown with a small gap.


## BUILD 0.10.16 — Asset & Package Optimization
- Re-encoded PNG assets with lossless optimization; verified pixel data is unchanged.
- Removed the unused `13_player_hit.wav` asset; the active player-hit sound remains `13_player_hurt.wav`.
- Confirmed all JavaScript files are loaded by the game entry page and all remaining image assets are referenced by the game.


## BUILD 0.10.17 업데이트
- 중앙 알림 메시지의 페이드아웃 시간을 2초에서 1초로 단축했습니다. 표시 1초 + 페이드아웃 1초로 총 2초 동안 표시됩니다.
- 전사 검 공격에 짧고 강렬한 바람을 가르는 전용 효과음을 적용했습니다.
- 마법사 공격 적중 시 전용 마법 타격음을 재생합니다.
- 네 보스의 속성(암흑·화염·빙결·독)에 맞춘 고유 공격음을 추가하고, 근접/원거리 공격음을 구분했습니다.
- 기존 공용 보스 타격음은 더 이상 사용하지 않아 제거했습니다.
