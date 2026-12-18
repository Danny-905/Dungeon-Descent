// 화면 테마용 UI 보조 기능. 기존 전투/진행 로직을 대체하지 않습니다.
function openPauseMenu() {
  if (!gameRunning || abilitySelecting || shopSelecting || eventSelecting) return;
  gamePaused = true;
  gameRunning = false;
  pauseOverlay.style.display = "flex";
  renderPauseRelics();
  const idle = document.getElementById("pauseIdle");
  if (idle) idle.style.display = "none";
}

function toggleSoundSettings() { openSettingsPanel(); }

function openSettingsPanel() {
  const panel = document.getElementById("settingsPanel");
  const overlay = document.getElementById("settingsOverlay");
  if (!panel || !overlay) return;
  panel.hidden = false;
  overlay.style.display = "flex";
  renderKeyBindings();
  renderCategoryVolumes();
  selectSettingsTab("controls");
  document.querySelectorAll("[data-settings-tab]").forEach(button => { button.onclick = () => selectSettingsTab(button.dataset.settingsTab); });
  document.querySelectorAll("[data-bind]").forEach(button => { button.onclick = () => beginKeyBinding(button); });
}
function closeSettingsPanel() {
  const panel = document.getElementById("settingsPanel");
  const overlay = document.getElementById("settingsOverlay");
  if (panel) panel.hidden = true;
  if (overlay) overlay.style.display = "none";
  document.querySelectorAll("[data-bind]").forEach(button => button.classList.remove("waiting"));
  pendingKeyBind = null;
}
function selectSettingsTab(tab) {
  document.querySelectorAll("[data-settings-tab]").forEach(button => button.classList.toggle("active", button.dataset.settingsTab === tab));
  const controls = document.getElementById("settingsControls"), audio = document.getElementById("settingsAudio");
  if (controls) controls.hidden = tab !== "controls";
  if (audio) audio.hidden = tab !== "audio";
}
function renderKeyBindings() {
  document.querySelectorAll("[data-bind]").forEach(button => {
    const key = keyBinds[button.dataset.bind] || "?";
    const arrowLabels = { arrowup: "↑", arrowdown: "↓", arrowleft: "←", arrowright: "→" };
    button.textContent = arrowLabels[key] || (key.length === 1 ? key.toUpperCase() : key);
  });
}
let pendingKeyBind = null;
function beginKeyBinding(button) {
  document.querySelectorAll("[data-bind]").forEach(item => item.classList.remove("waiting"));
  pendingKeyBind = button.dataset.bind;
  button.classList.add("waiting"); button.textContent = "키 입력…";
}
document.addEventListener("keydown", event => {
  if (!pendingKeyBind) return;
  event.preventDefault(); event.stopImmediatePropagation();
  if (["Escape", "Tab"].includes(event.key)) { pendingKeyBind = null; renderKeyBindings(); return; }
  const value = event.key.toLowerCase();
  const duplicate = Object.entries(keyBinds).find(([name, key]) => name !== pendingKeyBind && key === value);
  if (duplicate || event.code === "Space" || event.key === "Shift") { const button = document.querySelector(`[data-bind="${pendingKeyBind}"]`); if (button) button.textContent = "이미 사용 중"; pendingKeyBind = null; setTimeout(renderKeyBindings, 700); return; }
  keyBinds[pendingKeyBind] = value;
  try { localStorage.setItem("descentKeyBinds", JSON.stringify(keyBinds)); } catch (_) {}
  Object.keys(keys).forEach(key => keys[key] = false);
  pendingKeyBind = null; renderKeyBindings();
}, true);

function renderCategoryVolumes() {
  const host = document.getElementById("categoryVolumeControls"); if (!host) return;
  const categories = [{id:"master",label:"전체 효과음"},{id:"player",label:"플레이어 공격"},{id:"boss",label:"보스 공격"},{id:"enemy",label:"적 공격"},{id:"pickup",label:"아이템 획득"},{id:"ui",label:"UI / 상점"},{id:"other",label:"기타 효과음"}];
  host.innerHTML = "";

  // BGM은 효과음과 독립적으로 조절합니다.
  const bgmRow = document.createElement("label"); bgmRow.className = "volume-row";
  const bgmName = document.createElement("span"); bgmName.textContent = "배경 음악 (BGM)";
  const bgmSlider = document.createElement("input"); bgmSlider.type = "range"; bgmSlider.min = "0"; bgmSlider.max = "100"; bgmSlider.value = Math.round(bgmVolume * 100);
  const bgmValue = document.createElement("span"); bgmValue.id = "bgmVolumeValue"; bgmValue.textContent = bgmSlider.value + "%";
  bgmSlider.addEventListener("input", () => { setBgmVolume(bgmSlider.value); bgmValue.textContent = bgmSlider.value + "%"; });
  bgmRow.append(bgmName, bgmSlider, bgmValue); host.appendChild(bgmRow);

  categories.forEach(category => {
    const row = document.createElement("label"); row.className = "volume-row";
    const name = document.createElement("span"); name.textContent = category.label;
    const slider = document.createElement("input"); slider.type = "range"; slider.min = "0"; slider.max = "100"; slider.value = category.id === "master" ? Math.round(soundVolume * 100) : Math.round(getSoundCategoryVolume(category.id) * 100);
    const value = document.createElement("span"); value.textContent = slider.value + "%";
    slider.addEventListener("input", () => { if (category.id === "master") setSoundVolume(slider.value); else setSoundCategoryVolume(category.id, Number(slider.value)); value.textContent = slider.value + "%"; });
    row.append(name, slider, value); host.appendChild(row);
  });
}

(function bindPausePanel() {
  const overlay = document.getElementById("pauseOverlay");
  if (!overlay) return;
  const observer = new MutationObserver(() => {
    const idle = document.getElementById("pauseIdle");
    if (!idle) return;
    idle.style.display = overlay.style.display === "none" ? "block" : "none";
  });
  observer.observe(overlay, { attributes: true, attributeFilter: ["style"] });
})();

function renderPauseRelics(){
  const host=document.getElementById("pauseRelicInventory"); if(!host) return; host.innerHTML="";
  const detail=document.getElementById("pauseRelicDetail");
  const hideDetail=()=>{
    if(!detail) return;
    detail.classList.remove("is-visible");
    detail.innerHTML='<span class="pause-relic-detail-hint">유물에 마우스를 올리면 능력치가 표시됩니다.</span>';
  };
  const placeDetail=(x,y)=>{
    if(!detail) return;
    const gap=16, margin=12;
    const rect=detail.getBoundingClientRect();
    let left=x+gap, top=y+gap;
    if(left+rect.width>window.innerWidth-margin) left=x-rect.width-gap;
    if(top+rect.height>window.innerHeight-margin) top=y-rect.height-gap;
    detail.style.left=`${Math.max(margin,Math.min(left,window.innerWidth-rect.width-margin))}px`;
    detail.style.top=`${Math.max(margin,Math.min(top,window.innerHeight-rect.height-margin))}px`;
  };
  const showDetail=(relic,x,y)=>{
    if(!detail) return;
    const matching = (RELIC_SYNERGIES || []).filter(synergy => (relic.tags || []).some(tag => synergy.tags.includes(tag)));
    const synergyLines = matching.map(synergy => {
      const count = getRelicSynergyProgress(synergy);
      return `<p class="relic-synergy-progress">시너지: ${synergy.name} (${count}/2) · ${synergy.description}</p>`;
    }).join("");
    detail.innerHTML=`<strong class="pause-relic-detail-name">${relic.name}</strong><p>${relic.description||"효과 정보 없음"}</p>${synergyLines}`;
    detail.classList.add("is-visible");
    if(Number.isFinite(x) && Number.isFinite(y)) placeDetail(x,y);
  };
  if(!ownedRelics || !ownedRelics.length){
    host.innerHTML='<p class="pause-relic-empty">아직 획득한 유물이 없습니다.</p>';
    hideDetail();
    return;
  }
  hideDetail();
  ownedRelics.forEach(relic=>{
    const item=document.createElement("div");
    item.className="pause-relic-item relic-achievement-card"; item.dataset.rarity=relic.rarity||"일반"; item.tabIndex=0;
    const crest=document.createElement("span"); crest.className="relic-card-crest";
    if(relic.image){const img=document.createElement("img");img.src=relic.image;img.alt="";crest.appendChild(img);}
    else crest.textContent=relic.icon||"◇";
    const copy=document.createElement("div");copy.className="relic-card-copy";
    const name=document.createElement("strong");name.textContent=relic.name;
    const rarity=document.createElement("small");rarity.textContent=relic.rarity||"보유 유물";
    copy.append(name,rarity);
    item.append(crest,copy);
    item.addEventListener("mouseenter",e=>showDetail(relic,e.clientX,e.clientY));
    item.addEventListener("mousemove",e=>{if(detail && detail.classList.contains("is-visible")) placeDetail(e.clientX,e.clientY);});
    // 유물 설명은 마우스를 올렸을 때만 표시하며 클릭/키보드 포커스로 열지 않습니다.
    item.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();});
    item.addEventListener("mouseleave",hideDetail);
    host.appendChild(item);
  });
}


// 활성화된 유물 시너지 목록과 마우스 추적형 설명 UI
function renderActiveSynergies(){
  const host=document.getElementById("activeSynergyList");
  const tooltip=document.getElementById("synergyTooltip");
  if(!host) return;
  host.innerHTML="";
  if(!Array.isArray(activeSynergies) || activeSynergies.length===0){
    host.innerHTML='<span class="synergy-empty">활성화된 시너지가 없습니다.</span>';
    if(tooltip){tooltip.classList.remove("is-visible");tooltip.innerHTML="";}
    return;
  }
  const place=(x,y)=>{
    if(!tooltip) return;
    const gap=16, margin=12, r=tooltip.getBoundingClientRect();
    let left=x+gap, top=y+gap;
    if(left+r.width>window.innerWidth-margin) left=x-r.width-gap;
    if(top+r.height>window.innerHeight-margin) top=y-r.height-gap;
    tooltip.style.left=`${Math.max(margin,Math.min(left,window.innerWidth-r.width-margin))}px`;
    tooltip.style.top=`${Math.max(margin,Math.min(top,window.innerHeight-r.height-margin))}px`;
  };
  activeSynergies.forEach(synergy=>{
    const item=document.createElement("div");
    item.className="active-synergy-item"; item.tabIndex=0; item.textContent=synergy.name;
    const show=(x,y)=>{
      if(!tooltip) return;
      tooltip.innerHTML=`<strong>${synergy.name}</strong><p>${synergy.description||"효과 정보 없음"}</p>`;
      tooltip.classList.add("is-visible");
      if(Number.isFinite(x)&&Number.isFinite(y)) place(x,y);
    };
    item.addEventListener("mouseenter",e=>show(e.clientX,e.clientY));
    item.addEventListener("mousemove",e=>{if(tooltip&&tooltip.classList.contains("is-visible")) place(e.clientX,e.clientY);});
    item.addEventListener("mouseleave",()=>{if(document.activeElement!==item&&tooltip) tooltip.classList.remove("is-visible");});
    item.addEventListener("focus",()=>{const r=item.getBoundingClientRect();show(r.right,r.top+r.height/2);});
    item.addEventListener("blur",()=>{if(!item.matches(":hover")&&tooltip) tooltip.classList.remove("is-visible");});
    host.appendChild(item);
  });
}
