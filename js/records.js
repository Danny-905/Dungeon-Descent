const DDRecords = (() => {
  const guestKey = debugState.enabled ? "ddDebugRuns" : "ddGuestRuns";
  const dialog = document.getElementById("recordsDialog");
  const title = document.getElementById("recordsTitle");
  const notice = document.getElementById("recordNotice");
  const header = dialog.querySelector("thead");
  const body = dialog.querySelector("tbody");
  const status = dialog.querySelector("[role=status]");
  const more = document.getElementById("recordsMore");
  let pending = Promise.resolve();
  let view = 0;

  function guestRuns() {
    const rows = JSON.parse(localStorage.getItem(guestKey) || "[]");
    return Array.isArray(rows) ? rows : [];
  }

  function save(record, owner) {
    notice.hidden = true;
    if (owner !== (DDAccount.user?.id ?? null)) {
      notice.textContent = "계정이 변경되어 이번 탐험 기록을 등록하지 않았습니다.";
      notice.hidden = false;
      return;
    }
    const run = { ...record, character_id: player.characterId };
    if (!owner) {
      try {
        localStorage.setItem(guestKey, JSON.stringify([run, ...guestRuns()]));
      } catch {
        notice.textContent = "이 브라우저에 플레이 기록을 저장하지 못했습니다.";
        notice.hidden = false;
      }
      return;
    }

    const request = DDAccount.submitRun({
      ...run, boss_kills: bossKillsThisRun
    }).then(({ status }) => status === 201).catch(() => false);
    pending = Promise.all([pending, request]).then(([, saved]) => {
      if (!saved && owner === DDAccount.user?.id) {
        notice.textContent = "플레이 기록 등록을 확인하지 못했습니다. 플레이 조회에서 확인해 주세요.";
        notice.hidden = false;
      }
    });
  }

  function addRow(section, values) {
    const row = section.insertRow();
    for (const value of values) {
      const cell = document.createElement(section === header ? "th" : "td");
      cell.textContent = value ?? "—";
      row.append(cell);
    }
    return row;
  }

  async function page(ranking, cursor, current) {
    more.hidden = true;
    status.textContent = "기록을 불러오는 중…";
    try {
      let rows, next;
      if (!ranking && !DDAccount.user) {
        const all = guestRuns();
        rows = all.slice(cursor, cursor + 50);
        next = all.length > cursor + 50 ? cursor + 50 : null;
      } else {
        await pending;
        if (current !== view || !dialog.open) return;
        const response = await (ranking ? DDAccount.ranking(cursor) : DDAccount.history(cursor));
        if (current !== view || !dialog.open) return;
        if (response.status !== 200) throw new Error();
        rows = ranking ? response.data.ranking : response.data.runs;
        next = response.data.next;
      }
      for (const run of rows) {
        const character = CHARACTERS.find(item => item.id === run.character_id);
        if (ranking) {
          const row = addRow(body, [body.rows.length + 1, run.floor_reached, run.username, character?.name]);
          if (run.username === DDAccount.user?.username) row.classList.add("my-rank");
        } else {
          const row = addRow(body, [run.floor_reached, run.kills, run.level, run.gold, character?.name]);
          if (character) {
            const portrait = new Image(32, 32);
            portrait.alt = "";
            portrait.onerror = () => portrait.remove();
            portrait.src = `images/characters/${character.id}.png`;
            const cell = row.lastElementChild;
            cell.className = "run-character";
            cell.prepend(portrait);
          }
        }
      }
      status.textContent = body.rows.length ? "" : "아직 완료한 탐험이 없습니다.";
      if (next != null) {
        more.hidden = false;
        more.onclick = () => page(ranking, next, current);
      }
    } catch {
      if (current === view) status.textContent = "기록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.";
    }
  }

  function open(ranking) {
    title.textContent = ranking ? "랭킹보드" : "플레이 조회";
    header.replaceChildren();
    body.replaceChildren();
    addRow(header, ranking ? ["순위", "최고층", "계정 이름", "캐릭터"] : ["최고층", "킬 수", "레벨", "골드", "캐릭터"]);
    dialog.showModal();
    dialog.querySelector(".records-list").scrollTop = 0;
    page(ranking, 0, ++view);
  }

  window.addEventListener("ddaccountchange", () => {
    notice.hidden = true;
    if (dialog.open) dialog.close();
    view++;
  });
  return { open, save };
})();
