// 계정 저장 동기화
// 로그인 상태면 영구 성장 기록을 서버와 맞추고, 아니면 게스트 저장을 그대로 쓴다.
const DDAccount = (() => {
  const IMPORT_MSG = "이 계정에는 저장된 기록이 없습니다.\n지금 브라우저의 게스트 기록을 계정으로 가져올까요?\n\n확인: 게스트 기록 가져오기 / 취소: 처음부터 시작";
  const CONFLICT_MSG = "다른 곳에서 저장된 더 최신 기록이 있어 서버의 기록을 불러왔습니다.";
  const LOGGED_OUT_MSG = "계정 연결이 끊겨 로그아웃되었습니다. 게스트 기록으로 돌아갑니다.";
  const UNSAVED_LOGOUT_MSG = "서버에 아직 저장하지 못한 기록이 있습니다. 그래도 로그아웃할까요?";
  const LOGOUT_FAILED_MSG = "서버 로그아웃을 완료하지 못했습니다. 브라우저를 닫으면 로그인이 끝납니다.";
  // debug 패널은 파편과 층을 조작할 수 있어 계정 동기화를 끄고, file://에는 API가 없다.
  const enabled = !debugState.enabled && location.protocol !== "file:";
  let state = "guest";
  let user = null;
  let revision = 0;
  // 로그인·로그아웃마다 바뀌며, 예전 세대의 응답을 버려 다른 계정 상태에 쓰이지 않게 한다.
  let generation = 0;
  let dirty = false;
  let timer;
  let inFlight = null;
  let pendingFn = null;
  let pollId;
  let loggingIn = false;

  // captive portal이나 SPA fallback은 200으로 HTML을 돌려줄 수 있다.
  const isProgressBody = (d) => Number.isInteger(d?.user?.id) && Number.isInteger(d.revision) && (d.progress === null || (typeof d.progress === "object" && !Array.isArray(d.progress)));

  async function api(method, path, body, timeout = 10000) {
    // 디버그 모드에서는 랭킹 조회까지 포함해 서버에 요청하지 않는다.
    if (!enabled) throw new Error("DEBUG_MODE");
    // 게임이 하위 경로에서 제공되므로 API 경로를 상대 경로로 둔다.
    const headers = { "Content-Type": "application/json" };
    if (user) headers["X-DD-User"] = String(user.id);
    const res = await fetch(path, {
      method,
      credentials: "same-origin",
      headers,
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(timeout)
    });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  }

  function pickProgress(m) {
    return {
      soulShards: m.soulShards,
      totalKills: m.totalKills,
      totalBosses: m.totalBosses,
      runs: m.runs,
      highestFloor: m.highestFloor,
      rebirths: m.rebirths,
      totalSynergies: m.totalSynergies,
      upgrades: {
        vitality: m.upgrades.vitality,
        might: m.upgrades.might,
        fortune: m.upgrades.fortune,
        ward: m.upgrades.ward
      },
      unlockedCharacters: [...m.unlockedCharacters],
      discoveredRelics: [...m.discoveredRelics],
      discoveredEnemies: [...m.discoveredEnemies],
      discoveredBosses: [...m.discoveredBosses],
      discoveredEvents: [...m.discoveredEvents],
      unlockedAchievements: [...m.unlockedAchievements]
    };
  }

  function atRest() {
    // 게임 오버는 메뉴가 숨겨져도 안전하고, 일시정지는 gamePaused로 진행 중임을 구분한다.
    return !gameRunning && !gamePaused;
  }

  function runPendingIfSafe() {
    if (!pendingFn || !atRest()) return;
    clearInterval(pollId);
    pollId = null;
    const fn = pendingFn;
    pendingFn = null;
    fn();
  }

  function whenAtRest(fn) {
    if (atRest()) {
      fn();
      return;
    }
    pendingFn = fn;
    if (pollId) return;
    pollId = setInterval(runPendingIfSafe, 1000);
  }

  function install(newUser, progress, rev) {
    // refreshCharacterUnlocks가 저장을 부를 수 있어 먼저 계정 상태로 바꾼다.
    state = "account";
    user = newUser;
    revision = rev;
    dirty = false;
    metaProgress = normalizeMetaProgress(progress);
    selectedCharacterId = "knight";
    refreshCharacterUnlocks();
    renderCharacterSelection();
    renderMetaMenu();
    // 로그인 화면이 이 이벤트를 듣는다.
    window.dispatchEvent(new Event("ddaccountchange"));
  }

  function loadAccount(data, gen) {
    if (gen !== generation) return;
    if (data.progress === null) {
      whenAtRest(() => {
        if (gen !== generation) return;
        const ok = window.confirm(IMPORT_MSG);
        const snap = ok ? pickProgress(metaProgress) : structuredClone(DEFAULT_META_PROGRESS);
        install(data.user, snap, 0);
        dirty = true;
        flush();
      });
      return;
    }
    whenAtRest(() => {
      if (gen === generation) install(data.user, data.progress, data.revision);
    });
  }

  function save() {
    if (state !== "account") return;
    dirty = true;
    clearTimeout(timer);
    // 발견·업적 처리 중 saveMetaProgress가 여러 번 불리므로 한 번에 보낸다.
    timer = setTimeout(flush, 750);
  }

  function flush() {
    runPendingIfSafe();
    clearTimeout(timer);
    if (inFlight) return inFlight;
    // 서버 저장본 적용을 기다리는 중 올리면 다시 충돌하므로 보류한다.
    if (state !== "account" || !dirty || pendingFn) return Promise.resolve();
    const p = put().then((sent) => {
      if (inFlight !== p) return;
      inFlight = null;
      if (sent && dirty) flush();
    });
    inFlight = p;
    return p;
  }

  async function put() {
    const gen = generation;
    dirty = false;
    let result;
    try {
      result = await api("PUT", "api/progress", { revision, progress: pickProgress(metaProgress) });
    } catch (error) {
      if (gen !== generation) return false;
      dirty = true;
      return false;
    }
    if (gen !== generation) return false;
    const { status, data } = result;
    if (status === 200) {
      if (!Number.isInteger(data?.revision)) {
        dirty = true;
        return false;
      }
      revision = data.revision;
      return true;
    }
    if (status === 409 && data.error === "REVISION_CONFLICT") {
      await loadServerCopy(gen);
      return false;
    }
    if (status === 401 || (status === 409 && data.error === "ACCOUNT_CHANGED")) {
      toGuest();
      window.alert(LOGGED_OUT_MSG);
      return false;
    }
    if (status === 400) {
      console.warn("계정 기록을 저장하지 못했습니다.", data.error);
      return false;
    }
    dirty = true;
    return false;
  }

  async function loadServerCopy(gen) {
    let result;
    try {
      result = await api("GET", "api/progress");
    } catch (error) {
      if (gen === generation) dirty = true;
      return;
    }
    if (gen !== generation) return;
    const { status, data } = result;
    if (status === 401) {
      toGuest();
      window.alert(LOGGED_OUT_MSG);
      return;
    }
    if (status !== 200 || !isProgressBody(data)) {
      dirty = true;
      return;
    }
    if (data.user.id !== user.id) {
      toGuest();
      window.alert(LOGGED_OUT_MSG);
      return;
    }
    if (data.progress === null) {
      revision = 0;
      dirty = true;
      return;
    }
    whenAtRest(() => {
      if (gen !== generation) return;
      // 서버 최신본을 적용하며 로컬의 미전송 변경은 버린다.
      install(user, data.progress, data.revision);
      window.alert(CONFLICT_MSG);
    });
  }

  function toGuest() {
    generation++;
    state = "guest";
    user = null;
    revision = 0;
    dirty = false;
    clearTimeout(timer);
    inFlight = null;
    pendingFn = null;
    clearInterval(pollId);
    pollId = null;
    // 계정 기록이 남으면 다음 저장이 게스트 키에 쓰이므로 판 중에도 바로 되돌린다.
    metaProgress = loadMetaProgress();
    selectedCharacterId = "knight";
    refreshCharacterUnlocks();
    renderCharacterSelection();
    renderMetaMenu();
    window.dispatchEvent(new Event("ddaccountchange"));
  }

  async function start() {
    const gen = generation;
    try {
      // 로그인·저장은 bcrypt와 DB 지연을 기다릴 수 있지만 시작할 때는 게스트 진행을 막지 않는다.
      const { status, data } = await api("GET", "api/progress", undefined, 3000);
      if (gen !== generation) return;
      if (status === 200 && isProgressBody(data)) loadAccount(data, gen);
    } catch (error) {
      // 서버를 사용할 수 없는 환경에서는 게스트 저장을 그대로 쓴다.
    }
  }

  async function login(username, password) {
    if (!enabled) return { error: "DEBUG_MODE" };
    if (state === "account") return { error: "ALREADY_LOGGED_IN" };
    if (loggingIn) return { error: "LOGIN_IN_PROGRESS" };
    loggingIn = true;
    try {
      let loginResult;
      try {
        loginResult = await api("POST", "api/login", { username, password });
      } catch (error) {
        return { error: "NETWORK_ERROR" };
      }
      if (loginResult.status !== 200) return { error: loginResult.data?.error || "SERVICE_UNAVAILABLE" };
      const gen = ++generation;
      const dropSession = () => api("POST", "api/logout", {}).catch(() => {});
      let progressResult;
      try {
        progressResult = await api("GET", "api/progress");
      } catch (error) {
        await dropSession();
        return { error: "NETWORK_ERROR" };
      }
      if (gen !== generation) return { error: "SERVICE_UNAVAILABLE" };
      const data = progressResult.data;
      if (progressResult.status !== 200 || !isProgressBody(data) || data.user.id !== loginResult.data?.user?.id) {
        await dropSession();
        return { error: data?.error || "SERVICE_UNAVAILABLE" };
      }
      loadAccount(progressResult.data, gen);
      return { user: data.user };
    } finally {
      loggingIn = false;
    }
  }

  async function register(username, password) {
    if (!enabled) return { error: "DEBUG_MODE" };
    try {
      const { status, data } = await api("POST", "api/register", { username, password });
      return status === 201 ? { user: data.user } : { error: data.error || "SERVICE_UNAVAILABLE" };
    } catch (error) {
      return { error: "NETWORK_ERROR" };
    }
  }

  async function logout() {
    if (state !== "account") return {};
    const gen = generation;
    await flush();
    while (inFlight) await inFlight;
    if (gen !== generation || state !== "account") return {};
    if (dirty && !window.confirm(UNSAVED_LOGOUT_MSG)) return { error: "UNSAVED" };
    let result;
    try {
      result = await api("POST", "api/logout", {});
    } catch (error) {
      result = null;
    }
    if (gen !== generation) return {};
    toGuest();
    if (!result || result.status !== 204) {
      window.alert(LOGOUT_FAILED_MSG);
      return { error: "LOGOUT_FAILED" };
    }
    return {};
  }

  window.addEventListener("beforeunload", (e) => {
    if (state === "account" && (dirty || inFlight)) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  if (enabled) document.addEventListener("DOMContentLoaded", start);

  return {
    submitRun: run => api("POST", "api/runs", run),
    history: before => api("GET", "api/runs" + (before ? "?before=" + before : "")),
    ranking: offset => api("GET", "api/ranking?offset=" + offset),
    get enabled() { return enabled; },
    get state() { return state; },
    get user() { return user ? { ...user } : null; },
    save,
    flush,
    login,
    register,
    logout
  };
})();
