// 로그인·회원가입 화면 제어
(() => {
  const ERROR_MESSAGES = {
    INVALID_CREDENTIALS: "아이디 또는 비밀번호가 틀렸습니다.",
    USERNAME_TAKEN: "이미 사용 중인 아이디입니다.",
    INVALID_INPUT: "아이디와 비밀번호 형식을 확인해 주세요.",
    RATE_LIMITED: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.",
    NETWORK_ERROR: "서버에 연결할 수 없습니다. 네트워크를 확인해 주세요.",
    SERVICE_UNAVAILABLE: "지금은 계정 서버를 이용할 수 없습니다.",
    LOGIN_IN_PROGRESS: "이미 로그인을 진행 중입니다.",
    ALREADY_LOGGED_IN: "이미 로그인되어 있습니다.",
    UNSAVED: "저장되지 않은 기록이 있어 로그아웃을 취소했습니다.",
    LOGOUT_FAILED: "서버 로그아웃에 실패했습니다. 게스트 상태로 전환합니다.",
    DEBUG_MODE: "디버그 모드나 로컬 파일에서는 계정을 사용할 수 없습니다."
  };
  const DEFAULT_ERROR = "요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.";

  const button = document.getElementById("accountButton");
  const overlay = document.getElementById("accountOverlay");
  const guestView = document.getElementById("accountGuestView");
  const userView = document.getElementById("accountUserView");
  const form = document.getElementById("accountForm");
  const usernameInput = document.getElementById("accountUsername");
  const passwordInput = document.getElementById("accountPassword");
  const statusText = document.getElementById("accountStatus");
  const messageText = document.getElementById("accountMessage");
  const loginButton = document.getElementById("accountLoginButton");
  const registerButton = document.getElementById("accountRegisterButton");
  const logoutButton = document.getElementById("accountLogoutButton");
  const closeButtons = overlay ? [...overlay.querySelectorAll(".account-close")] : [];
  const actionButtons = [loginButton, registerButton, logoutButton, ...closeButtons].filter(Boolean);

  const enabled = typeof DDAccount !== "undefined" && DDAccount.enabled;
  let busy = false;

  function errorMessage(code) {
    return Object.prototype.hasOwnProperty.call(ERROR_MESSAGES, code)
      ? ERROR_MESSAGES[code]
      : DEFAULT_ERROR;
  }

  function showMessage(text) {
    if (messageText) messageText.textContent = text;
  }

  function setBusy(flag) {
    busy = flag;
    actionButtons.forEach((el) => { el.disabled = flag; });
  }

  function syncView() {
    if (!button || !guestView || !userView || !statusText) return;
    const loggedIn = DDAccount.state === "account" && Boolean(DDAccount.user);
    const username = loggedIn ? String(DDAccount.user.username || "") : "";
    button.textContent = loggedIn ? `계정: ${username}` : "로그인";
    guestView.hidden = loggedIn;
    userView.hidden = !loggedIn;
    statusText.textContent = loggedIn ? `${username} 계정으로 로그인됨` : "";
  }

  function openAccountMenu() {
    if (!enabled || !overlay) return;
    syncView();
    showMessage("");
    if (passwordInput) passwordInput.value = "";
    overlay.style.display = "flex";
    if (DDAccount.state !== "account" && usernameInput) usernameInput.focus();
  }

  function closeAccountMenu() {
    if (busy || !overlay) return;
    overlay.style.display = "none";
    if (passwordInput) passwordInput.value = "";
    showMessage("");
  }

  window.openAccountMenu = openAccountMenu;
  window.closeAccountMenu = closeAccountMenu;

  if (!enabled) {
    // 디버그 모드나 file://에서는 계정 동기화를 쓰지 않으므로 UI를 숨긴다.
    if (button) button.style.display = "none";
    if (overlay) overlay.style.display = "none";
    return;
  }

  if (!overlay || !form || !usernameInput || !passwordInput) return;

  function readCredentials(mode) {
    const username = usernameInput.value.trim();
    const password = passwordInput.value;
    if (!/^[a-z0-9_]{3,20}$/.test(username)) {
      showMessage("아이디는 3~20자의 영문 소문자, 숫자, _만 쓸 수 있습니다.");
      return null;
    }
    if (!password) {
      showMessage("비밀번호를 입력해 주세요.");
      return null;
    }
    // 추후 비밀번호 규칙이 바뀌어도 기존 계정이 잠기지 않도록 로그인에서는 빈 값만 확인한다.
    if (mode === "register") {
      if (password.length < 8) {
        showMessage("비밀번호는 8자 이상이어야 합니다.");
        return null;
      }
      if (new TextEncoder().encode(password).length > 72) {
        showMessage("비밀번호가 너무 깁니다. (최대 72바이트)");
        return null;
      }
    }
    return { username, password };
  }

  async function submitAuth(mode) {
    if (busy) return;
    const creds = readCredentials(mode);
    if (!creds) {
      passwordInput.value = "";
      return;
    }
    let succeeded = false;
    setBusy(true);
    showMessage("");
    try {
      if (mode === "register") {
        // 회원가입 API는 자동 로그인하지 않으므로 성공 후 같은 입력으로 로그인한다.
        const reg = await DDAccount.register(creds.username, creds.password);
        if (reg.error) {
          showMessage(errorMessage(reg.error));
          return;
        }
      }
      const res = await DDAccount.login(creds.username, creds.password);
      if (res.error) {
        showMessage(errorMessage(res.error));
        return;
      }
      succeeded = true;
    } catch (_) {
      showMessage(DEFAULT_ERROR);
    } finally {
      passwordInput.value = "";
      setBusy(false);
    }
    if (succeeded) closeAccountMenu();
  }

  async function handleLogout() {
    if (busy) return;
    let succeeded = false;
    setBusy(true);
    showMessage("");
    try {
      const res = await DDAccount.logout();
      if (res.error) {
        showMessage(errorMessage(res.error));
        return;
      }
      succeeded = true;
    } catch (_) {
      showMessage(DEFAULT_ERROR);
    } finally {
      setBusy(false);
    }
    if (succeeded) closeAccountMenu();
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    submitAuth("login");
  });

  if (registerButton) {
    registerButton.addEventListener("click", () => {
      submitAuth("register");
    });
  }

  if (logoutButton) {
    logoutButton.addEventListener("click", () => {
      handleLogout();
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && overlay.style.display !== "none" && !busy) {
      closeAccountMenu();
    }
  });

  window.addEventListener("ddaccountchange", () => {
    syncView();
    showMessage("");
  });

  syncView();
})();
