(() => {
  const IS_STATIC = !!window.LOVE_MATCH_STATIC;

  const EMOJIS = [
    "😎", "🦊", "🦁", "🐼", "🐱", "🐶", "🦄", "🦋",
    "🌸", "🔥", "⚡", "🎸", "🎧", "🎬", "🚀", "🌍",
    "☕", "🍕", "🏆", "🎨", "📚", "🎮", "🧘", "🏂",
    "🌙", "⭐", "💎", "🍀", "🎭", "👑", "🐻", "🐬"
  ];

  const INTEREST_TAGS = [
    "Путешествия", "Кино", "Музыка", "Спорт", "Кулинария",
    "Кофе", "Настолки", "Книги", "Природа", "Животные",
    "Творчество", "IT", "Юмор", "Танцы", "Фотография", "Игры"
  ];

  const state = {
    players: [],
    history: [],
    currentYear: new Date().getFullYear(),
    selectedTags: new Set(),
    isSpinning: false,
    roundQueue: [],
    roundIndex: 0,
    roundShownPairs: [],
    roundUnmatched: [],
    roundCandidatesMale: [],
    roundCandidatesFemale: [],
    lanUrl: window.location.origin,
    isAdmin: false,
    myPlayerId: "",
    roundSource: null,
    editingProfile: false,
    initialTabDone: false,
  };

  // --- ПРАВА: владелец анкеты (токен в этом браузере) и админ (хост-машина) ---
  const OWNER_TOKEN_KEY = "love_match_owner_token";
  function getOwnerToken() {
    try {
      return localStorage.getItem(OWNER_TOKEN_KEY) || "";
    } catch {
      return "";
    }
  }
  document.getElementById("logout-btn").addEventListener("click", () => {
    if (!confirm("Выйти из профиля? Вернуться в эту анкету позже не получится: входа по паролю пока нет. Сама анкета останется в игре.")) return;
    try { localStorage.removeItem(OWNER_TOKEN_KEY); } catch { alert("Не удалось выйти из профиля."); return; }
    window.location.reload();
  });

  function setOwnerToken(tok) {
    if (!tok) return;
    try {
      localStorage.setItem(OWNER_TOKEN_KEY, tok);
    } catch {}
  }
  function ownerHeaders(extra) {
    const h = Object.assign({}, extra || {});
    const tok = getOwnerToken();
    if (tok) h["X-Owner-Token"] = tok;
    return h;
  }
  function canManagePlayer(p) {
    return state.isAdmin || !!(p && p.is_mine);
  }
  function updateRoleBadge() {
    const badge = document.getElementById("role-badge");
    if (!badge) return;
    if (state.isAdmin) {
      badge.textContent = "👑 Администратор (хост)";
      badge.classList.add("admin-on");
    } else {
      badge.textContent = "👤 Игрок";
      badge.classList.remove("admin-on");
    }
    const adminOnly = document.getElementById("admin-only-actions");
    if (adminOnly) adminOnly.classList.toggle("hidden", !state.isAdmin);
    applyRoleVisibility();
  }

  // --- AUDIO (Web Audio API, без внешних файлов) ---
  let audioCtx = null;
  function getAudioCtx() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) audioCtx = new AudioContextClass();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function soundEnabled() {
    const toggle = document.getElementById("sound-toggle");
    return toggle ? toggle.checked : true;
  }

  function playTick(pitch = 420) {
    if (!soundEnabled()) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(pitch, ctx.currentTime);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.055);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.06);
  }

  function playFanfare() {
    if (!soundEnabled()) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      const t = ctx.currentTime + idx * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  // --- CONFETTI ---
  const confettiCanvas = document.getElementById("confetti-canvas");
  const confettiCtx = confettiCanvas.getContext("2d");
  let confettiPieces = [];
  let confettiAnimId = null;

  function resizeCanvas() {
    confettiCanvas.width = window.innerWidth;
    confettiCanvas.height = window.innerHeight;
  }
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();

  function launchConfetti(count = 110) {
    const colors = ["#ff4d8d", "#8b5cf6", "#38bdf8", "#fbbf24", "#34d399", "#ffffff"];
    for (let i = 0; i < count; i++) {
      confettiPieces.push({
        x: window.innerWidth * (0.2 + Math.random() * 0.6),
        y: window.innerHeight * 0.35,
        vx: (Math.random() - 0.5) * 14,
        vy: -Math.random() * 13 - 4,
        size: 6 + Math.random() * 7,
        color: colors[Math.floor(Math.random() * colors.length)],
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.25,
        life: 110 + Math.random() * 50,
        isHeart: Math.random() < 0.22,
      });
    }
    if (!confettiAnimId) animateConfetti();
  }

  function animateConfetti() {
    confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    confettiPieces = confettiPieces.filter((p) => p.life > 0);
    for (const p of confettiPieces) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.32;
      p.vx *= 0.99;
      p.rot += p.vrot;
      p.life -= 1;

      confettiCtx.save();
      confettiCtx.translate(p.x, p.y);
      confettiCtx.rotate(p.rot);
      confettiCtx.globalAlpha = Math.min(1, p.life / 35);
      if (p.isHeart) {
        confettiCtx.font = `${Math.round(p.size * 2)}px serif`;
        confettiCtx.fillText("💖", -p.size, p.size / 2);
      } else {
        confettiCtx.fillStyle = p.color;
        confettiCtx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
      }
      confettiCtx.restore();
    }
    if (confettiPieces.length > 0) {
      confettiAnimId = requestAnimationFrame(animateConfetti);
    } else {
      confettiAnimId = null;
    }
  }

  // --- UTILS ---
  function showToast(msg) {
    const container = document.getElementById("toast-container");
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  // Приводит значение к массиву (страховка от особенностей сериализации PowerShell 5.1)
  function asArray(val) {
    if (Array.isArray(val)) return val;
    if (val === null || val === undefined) return [];
    return [val];
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatAge(birthYear) {
    const age = state.currentYear - Number(birthYear);
    if (!Number.isFinite(age) || age < 10) return `${birthYear} г.р.`;
    const mod10 = age % 10;
    const mod100 = age % 100;
    let word = "лет";
    if (mod10 === 1 && mod100 !== 11) word = "год";
    else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) word = "года";
    return `${birthYear} г.р. (${age} ${word})`;
  }

  // --- TABS ---
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.tab;
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(`panel-${target}`).classList.add("active");
    });
  });

  // --- INIT FORM PICKERS ---
  function initFormControls() {
    const emojiGrid = document.getElementById("emoji-grid");
    const emojiInput = document.getElementById("input-emoji");
    const emojiPreview = document.getElementById("emoji-preview");

    EMOJIS.forEach((em, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "emoji-btn" + (idx === 0 ? " selected" : "");
      btn.textContent = em;
      btn.addEventListener("click", () => {
        emojiGrid.querySelectorAll(".emoji-btn").forEach((b) => b.classList.remove("selected"));
        btn.classList.add("selected");
        emojiInput.value = em;
        emojiPreview.textContent = em;
      });
      emojiGrid.appendChild(btn);
    });

    const tagsGrid = document.getElementById("tags-grid");
    INTEREST_TAGS.forEach((tag) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "tag-chip";
      chip.textContent = tag;
      chip.addEventListener("click", () => {
        if (state.selectedTags.has(tag)) {
          state.selectedTags.delete(tag);
          chip.classList.remove("selected");
        } else {
          if (state.selectedTags.size >= 6) {
            showToast("Можно выбрать максимум 6 тегов");
            return;
          }
          state.selectedTags.add(tag);
          chip.classList.add("selected");
        }
      });
      tagsGrid.appendChild(chip);
    });

    const aboutInput = document.getElementById("input-about");
    const charCounter = document.getElementById("char-counter");
    aboutInput.addEventListener("input", () => {
      charCounter.textContent = `${aboutInput.value.length} / 350`;
    });
  }

  // --- API CALLS ---
  async function fetchState() {
    // Если файл index.html открыт напрямую с диска (file://), API недоступен — подскажем правильный адрес
    if (!IS_STATIC && window.location.protocol === "file:") {
      const lanEl = document.getElementById("lan-url");
      if (lanEl) lanEl.textContent = "Запустите start_windows.bat и откройте http://localhost:8080";
      return;
    }
    try {
      const res = await fetch("/api/state", { cache: "no-store", headers: ownerHeaders() });
      if (!res.ok) {
        let errInfo = {};
        try { errInfo = await res.json(); } catch {}
        showToast(`⚠️ ${errInfo.error || "Нет связи с хранилищем игры"}`, 4000);
        return;
      }
      const data = await res.json();
      state.players = asArray(data.players);
      state.history = asArray(data.history);

      if (data.server_info) {
        state.isAdmin = !!data.server_info.is_admin;
        updateRoleBadge();
        const verEl = document.getElementById("app-version");
        if (verEl && data.server_info.version) verEl.textContent = "v" + data.server_info.version;
        state.currentYear = data.server_info.current_year || state.currentYear;
        if (IS_STATIC) {
          state.lanUrl = window.LOVE_MATCH_SHARE_URL || window.location.href;
        } else {
          const ips = asArray(data.server_info.ips).map((x) => String(x));
          const port = data.server_info.port || window.location.port || 8080;
          const bestIp =
            ips.find((ip) => ip && !ip.startsWith("127.")) || ips[0] || window.location.hostname;
          state.lanUrl = `http://${bestIp}:${port}`;
        }
        const lanEl = document.getElementById("lan-url");
        if (lanEl) lanEl.textContent = state.lanUrl;
      }

      renderSourceSelect();
      applyRoleVisibility();
      if (!state.initialTabDone) {
        state.initialTabDone = true;
        // Первый экран: нет анкеты -> регистрация, есть -> сразу экран подбора (анкета больше не показывается)
        activateTab(state.myPlayerId ? "stage" : "form");
        if (state.myPlayerId) setProfileEditorMode(false);
      }
      renderStatsAndRoster(data.stats || {});
    } catch (err) {
      console.error("Не удалось обновить состояние игры:", err);
    }
  }

  // --- МОЙ ПРОФИЛЬ: иконка в шапке (только своя анкета, чужих списков нет) ---
  function renderSourceSelect() {
    const players = asArray(state.players);
    const mine = players.find((p) => p.is_mine) || null;
    state.myPlayerId = mine ? mine.id : "";

    const logout = document.getElementById("logout-btn");
    if (logout) logout.classList.toggle("hidden", !mine);
    const chip = document.getElementById("profile-chip");
    const chipEmoji = document.getElementById("profile-chip-emoji");
    const chipName = document.getElementById("profile-chip-name");
    if (chip) {
      if (mine && !state.editingProfile) {
        if (chipEmoji) chipEmoji.textContent = mine.emoji || "😎";
        if (chipName) chipName.textContent = mine.name || "Профиль";
        chip.classList.remove("hidden");
      } else if (!mine) {
        chip.classList.add("hidden");
      }
    }
  }

  // --- ПЕРЕКЛЮЧЕНИЕ ВКЛАДОК ---
  function activateTab(target) {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === target));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    const panel = document.getElementById(`panel-${target}`);
    if (panel) panel.classList.add("active");
  }

  function applyRoleVisibility() {
    // Никаких списков участников в интерфейсе: панель настроек доступна только администратору (хосту)
    const adminBtn = document.getElementById("btn-open-roster");
    if (adminBtn) adminBtn.classList.toggle("hidden", !state.isAdmin);
    const statsPills = document.querySelector(".stats-pills");
    if (statsPills) statsPills.classList.add("hidden");
  }

  function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  function renderStatsAndRoster(stats) {
    const males = asArray(state.players).filter((p) => p && p.gender === "male");
    const females = asArray(state.players).filter((p) => p && p.gender === "female");

    setText("stat-males", males.length);
    setText("stat-females", females.length);
    setText("count-males", males.length);
    setText("count-females", females.length);
    setText("players-badge", state.players.length);

    renderPlayerColumn("list-males", males, "Пока нет ни одного мужчины");
    renderPlayerColumn("list-females", females, "Пока нет ни одной женщины");
    renderHistory();
  }

  function renderPlayerColumn(containerId, list, emptyText) {
    const el = document.getElementById(containerId);
    if (!list.length) {
      el.innerHTML = `<div class="empty-state">${emptyText}</div>`;
      return;
    }
    el.innerHTML = list
      .map((p) => {
        const tagsHtml = asArray(p.tags)
          .map((t) => `<span class="mini-tag">${escapeHtml(t)}</span>`)
          .join("");
        return `
          <div class="player-item">
            <div class="player-item-emoji">${escapeHtml(p.emoji)}</div>
            <div class="player-item-body">
              <div class="player-item-top">
                <span class="player-item-name">${escapeHtml(p.name)}</span>
                <span class="player-item-year">${escapeHtml(formatAge(p.birth_year))}</span>
                ${p.is_mine ? `<span class="mine-tag">это ваша анкета</span>` : ""}
              </div>
              <div class="player-item-about">${escapeHtml(p.about)}</div>
              ${tagsHtml ? `<div class="player-item-tags">${tagsHtml}</div>` : ""}
            </div>
            ${
              canManagePlayer(p)
                ? `<button class="btn-del-player" data-del-id="${escapeHtml(p.id)}" title="${state.isAdmin ? "Удалить анкету (админ)" : "Удалить свою анкету"}">✕</button>`
                : ""
            }
          </div>
        `;
      })
      .join("");

    el.querySelectorAll("[data-del-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.delId;
        const res = await fetch(`/api/players/${encodeURIComponent(id)}`, {
          method: "DELETE",
          headers: ownerHeaders(),
        });
        let data = {};
        try {
          data = await res.json();
        } catch {}
        if (res.ok) {
          showToast("Анкета удалена");
          fetchState();
        } else {
          showToast(`⚠️ ${data.error || "Не удалось удалить анкету"}`);
        }
      });
    });
  }

  function renderHistory() {
    const container = document.getElementById("history-list");
    if (!state.history.length) {
      container.innerHTML = `<div class="empty-state" style="width:100%">История мэтчей пока пуста — запустите подбор на экране!</div>`;
      return;
    }
    container.innerHTML = [...state.history]
      .reverse()
      .slice(0, 12)
      .map(
        (h) => `
          <div class="history-chip">
            <span>${escapeHtml(h.male_emoji)} <b>${escapeHtml(h.male_name)}</b></span>
            <span>❤️</span>
            <span>${escapeHtml(h.female_emoji)} <b>${escapeHtml(h.female_name)}</b></span>
            <span class="badge">${h.score}%</span>
          </div>
        `
      )
      .join("");
  }

  // --- SUBMIT FORM ---
  document.getElementById("player-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const feedback = document.getElementById("form-feedback");
    const submitBtn = document.getElementById("submit-btn");
    feedback.textContent = "";
    feedback.className = "form-feedback";

    const name = document.getElementById("input-name").value.trim();
    const birth_year = Number(document.getElementById("input-year").value);
    const genderInput = document.querySelector('input[name="gender"]:checked');
    const emoji = document.getElementById("input-emoji").value || "😎";
    const about = document.getElementById("input-about").value.trim();

    if (!genderInput) {
      feedback.textContent = "Выберите пол!";
      feedback.classList.add("err");
      return;
    }

    submitBtn.disabled = true;
    try {
      const res = await fetch("/api/players", {
        method: "POST",
        headers: ownerHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          name,
          birth_year,
          gender: genderInput.value,
          emoji,
          about,
          tags: Array.from(state.selectedTags),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        feedback.textContent = data.error || "Ошибка сохранения анкеты";
        feedback.classList.add("err");
        return;
      }

      feedback.textContent = data.updated
        ? `✅ Анкета «${data.player.name}» обновлена! Теперь переходите на «Экран подбора».`
        : `🎉 Анкета «${data.player.name}» добавлена в игру! Переходите на «Экран подбора».`;
      if (data.owner_token) setOwnerToken(data.owner_token);
      feedback.classList.add("ok");
      showToast(`💘 ${data.player.emoji} ${data.player.name} в игре!`);
      playTick(680);
      state.myPlayerId = data.player.id;

      if (state.editingProfile) {
        // Режим редактирования: сохранили и вернулись к подбору
        state.editingProfile = false;
        setProfileEditorMode(false);
        activateTab("stage");
      } else {
        // Первая регистрация: больше анкету не показываем, сразу экран подбора
        setProfileEditorMode(false);
        activateTab("stage");
        document.getElementById("input-name").value = "";
        document.getElementById("input-year").value = "";
        document.getElementById("input-about").value = "";
        document.getElementById("char-counter").textContent = "0 / 350";
        state.selectedTags.clear();
        document.querySelectorAll(".tag-chip.selected").forEach((c) => c.classList.remove("selected"));
      }

      await fetchState();
    } catch (err) {
      feedback.textContent = "Не удалось связаться с сервером";
      feedback.classList.add("err");
    } finally {
      submitBtn.disabled = false;
    }
  });

  // --- ПРОФИЛЬ: редактирование своей анкеты через иконку в шапке ---
  function setProfileEditorMode(editing) {
    const titleEl = document.getElementById("form-title");
    const backBtn = document.getElementById("btn-close-profile");
    const submitBtn = document.getElementById("submit-btn");
    if (titleEl) titleEl.textContent = editing ? "✏️ Твоя анкета" : "Заполни анкету и найди свою половинку ✨";
    if (backBtn) backBtn.classList.toggle("hidden", !editing);
    if (submitBtn) submitBtn.textContent = editing ? "💾 Сохранить изменения" : "💌 Отправить анкету в игру";
  }

  function openProfileEditor() {
    const mine = asArray(state.players).find((p) => p.is_mine) || null;
    if (!mine) {
      setProfileEditorMode(false);
      activateTab("form");
      return;
    }
    state.editingProfile = true;
    setProfileEditorMode(true);

    document.getElementById("input-name").value = mine.name || "";
    document.getElementById("input-year").value = mine.birth_year || "";

    document.querySelectorAll('input[name="gender"]').forEach((r) => {
      r.checked = r.value === mine.gender;
    });

    const emoji = mine.emoji || "😎";
    document.getElementById("input-emoji").value = emoji;
    document.getElementById("emoji-preview").textContent = emoji;
    document.querySelectorAll(".emoji-btn").forEach((b) => b.classList.toggle("selected", b.textContent === emoji));

    const aboutEl = document.getElementById("input-about");
    aboutEl.value = mine.about || "";
    document.getElementById("char-counter").textContent = `${aboutEl.value.length} / 350`;

    state.selectedTags.clear();
    asArray(mine.tags).forEach((t) => state.selectedTags.add(t));
    document.querySelectorAll(".tag-chip").forEach((c) => c.classList.toggle("selected", state.selectedTags.has(c.textContent)));

    const feedback = document.getElementById("form-feedback");
    if (feedback) {
      feedback.textContent = "";
      feedback.className = "form-feedback";
    }

    const chip = document.getElementById("profile-chip");
    if (chip) chip.classList.add("hidden");
    activateTab("form");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const profileChip = document.getElementById("profile-chip");
  if (profileChip) profileChip.addEventListener("click", openProfileEditor);

  const closeProfileBtn = document.getElementById("btn-close-profile");
  if (closeProfileBtn) {
    closeProfileBtn.addEventListener("click", () => {
      state.editingProfile = false;
      setProfileEditorMode(false);
      activateTab("stage");
      fetchState();
    });
  }

  const openRosterBtn = document.getElementById("btn-open-roster");
  if (openRosterBtn) openRosterBtn.addEventListener("click", () => activateTab("roster"));

  const rosterBackBtn = document.getElementById("btn-roster-back");
  if (rosterBackBtn) rosterBackBtn.addEventListener("click", () => activateTab("stage"));

  // --- COPY LAN URL ---
  document.getElementById("copy-lan-btn").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(state.lanUrl);
      showToast(`📋 Скопировано: ${state.lanUrl}`);
    } catch {
      showToast(`Адрес: ${state.lanUrl}`);
    }
  });

  // --- DEMO & RESET ---
  document.getElementById("btn-load-demo").addEventListener("click", async () => {
    const res = await fetch("/api/demo", { method: "POST", headers: ownerHeaders() });
    let data = {};
    try {
      data = await res.json();
    } catch {}
    if (res.ok) {
      showToast(data.added > 0 ? `✨ Добавлено ${data.added} демо-участников` : "Демо-участники уже в игре");
      fetchState();
    } else {
      showToast(`⚠️ ${data.error || "Недоступно"}`);
    }
  });

  document.getElementById("btn-reset-all").addEventListener("click", async () => {
    if (!confirm("Точно удалить всех участников и историю подборов?")) return;
    const res = await fetch("/api/reset", { method: "POST", headers: ownerHeaders() });
    if (!res.ok) {
      let data = {};
      try {
        data = await res.json();
      } catch {}
      showToast(`⚠️ ${data.error || "Недоступно"}`);
      return;
    }
    {
      showToast("🗑️ Игра очищена");
      document.getElementById("results-board").classList.add("hidden");
      document.getElementById("verdict-box").classList.add("hidden");
      resetArenaDisplay();
      fetchState();
    }
  });

  // --- MATCHING ANIMATION ENGINE ---
  function resetArenaDisplay() {
    document.getElementById("slot-male-emoji").textContent = "❓";
    document.getElementById("slot-male-name").textContent = "Ожидание...";
    document.getElementById("slot-male-meta").textContent = "";
    document.getElementById("slot-male-about").textContent = "";
    document.getElementById("slot-female-emoji").textContent = "❓";
    document.getElementById("slot-female-name").textContent = "Ожидание...";
    document.getElementById("slot-female-meta").textContent = "";
    document.getElementById("slot-female-about").textContent = "";
    document.getElementById("compat-score").textContent = "—";
    document.getElementById("slot-male").classList.remove("spinning", "revealed");
    document.getElementById("slot-female").classList.remove("spinning", "revealed");
    document.getElementById("heart-pulse").classList.remove("beating", "exploded");
    document.getElementById("arena-status").textContent =
      "Готовы к магии? Добавьте участников и жмите «Запустить подбор»!";
  }

  function setSlotPerson(prefix, person, showDetails = false) {
    document.getElementById(`slot-${prefix}-emoji`).textContent = person.emoji || "✨";
    document.getElementById(`slot-${prefix}-name`).textContent = person.name;
    if (showDetails) {
      document.getElementById(`slot-${prefix}-meta`).textContent = formatAge(person.birth_year);
      document.getElementById(`slot-${prefix}-about`).textContent = person.about || "";
    } else {
      document.getElementById(`slot-${prefix}-meta`).textContent = "Анализируем анкету...";
      document.getElementById(`slot-${prefix}-about`).textContent = "";
    }
  }

  function runPairRevealAnimation(pair, pairNumber, totalPairs) {
    return new Promise((resolve) => {
      state.isSpinning = true;
      const slotMale = document.getElementById("slot-male");
      const slotFemale = document.getElementById("slot-female");
      const heart = document.getElementById("heart-pulse");
      const scoreEl = document.getElementById("compat-score");
      const statusEl = document.getElementById("arena-status");
      const verdictBox = document.getElementById("verdict-box");

      verdictBox.classList.add("hidden");
      slotMale.classList.remove("revealed");
      slotFemale.classList.remove("revealed");
      slotMale.classList.add("spinning");
      slotFemale.classList.add("spinning");
      heart.classList.remove("exploded");
      heart.classList.add("beating");

      const src = state.roundSource;
      statusEl.textContent = src
        ? `🔮 Ищем пару для ${src.name} (${src.emoji}) — вариант №${pairNumber} из ${totalPairs}: сканируем интересы и характеры...`
        : `🔮 Подбираем пару ${pairNumber} из ${totalPairs}: сканируем интересы и характеры...`;

      const malePool = state.roundCandidatesMale.length ? state.roundCandidatesMale : [pair.male];
      const femalePool = state.roundCandidatesFemale.length ? state.roundCandidatesFemale : [pair.female];

      let step = 0;
      const totalSteps = 28;
      let delay = 55;

      function tick() {
        step++;
        const randM = malePool[Math.floor(Math.random() * malePool.length)];
        const randF = femalePool[Math.floor(Math.random() * femalePool.length)];
        setSlotPerson("male", randM, false);
        setSlotPerson("female", randF, false);
        scoreEl.textContent = `${45 + Math.floor(Math.random() * 54)}%`;
        playTick(320 + step * 14);

        if (step < totalSteps) {
          // Плавное замедление барабана к финалу
          if (step > 16) delay += 18;
          if (step > 23) delay += 35;
          setTimeout(tick, delay);
        } else {
          // ФИНАЛЬНОЕ ОТКРЫТИЕ ПАРЫ (СТРОГО МУЖЧИНА + ЖЕНЩИНА)
          slotMale.classList.remove("spinning");
          slotFemale.classList.remove("spinning");
          slotMale.classList.add("revealed");
          slotFemale.classList.add("revealed");
          heart.classList.remove("beating");
          heart.classList.add("exploded");

          setSlotPerson("male", pair.male, true);
          setSlotPerson("female", pair.female, true);
          scoreEl.textContent = `${pair.compatibility.score}%`;
          statusEl.textContent = src
            ? `💘 ${src.name} → лучшая пара: ${pair.male.name} + ${pair.female.name}! (вариант №${pairNumber})`
            : `💘 Пара №${pairNumber}: ${pair.male.name} + ${pair.female.name}!`;

          document.getElementById("verdict-title").textContent = pair.compatibility.verdict;
          document.getElementById("verdict-reasons").innerHTML = asArray(pair.compatibility.reasons)
            .map((r) => `<li>${escapeHtml(r)}</li>`)
            .join("");

          verdictBox.classList.remove("hidden");
          playFanfare();
          launchConfetti(120);

          state.isSpinning = false;
          resolve();
        }
      }

      tick();
    });
  }

  function renderResultsBoard() {
    const board = document.getElementById("results-board");
    const grid = document.getElementById("pairs-grid");
    const unmatchedBox = document.getElementById("unmatched-box");
    const boardTitle = document.getElementById("board-title");

    if (boardTitle) {
      boardTitle.textContent = state.roundSource
        ? `🏆 Кандидаты для ${state.roundSource.emoji} ${state.roundSource.name} — от лучшего к остальным`
        : "🏆 Результаты подбора";
    }

    if (!state.roundShownPairs.length) {
      board.classList.add("hidden");
      return;
    }

    board.classList.remove("hidden");
    grid.innerHTML = state.roundShownPairs
      .map(
        (pair, idx) => `
          <div class="pair-result-card">
            <div class="pair-names-row">
              <div class="pair-person male-name">
                <span class="p-em">${escapeHtml(pair.male.emoji)}</span>
                <span>${escapeHtml(pair.male.name)}</span>
              </div>
              <span class="pair-score-badge">❤️ ${pair.compatibility.score}%</span>
              <div class="pair-person female-name">
                <span>${escapeHtml(pair.female.name)}</span>
                <span class="p-em">${escapeHtml(pair.female.emoji)}</span>
              </div>
            </div>
            <div class="pair-reason-mini">
              <b>#${idx + 1}:</b> ${escapeHtml(asArray(pair.compatibility.reasons)[0] || pair.compatibility.verdict)}
            </div>
          </div>
        `
      )
      .join("");

    if (state.roundIndex >= state.roundQueue.length && state.roundUnmatched.length > 0) {
      const names = state.roundUnmatched
        .map((p) => `${p.emoji} ${p.name}`)
        .join(", ");
      unmatchedBox.textContent = `⏳ В этом раунде без пары остались (из-за разного числа мужчин и женщин): ${names}. Запустите следующий раунд или пригласите ещё участников!`;
      unmatchedBox.classList.remove("hidden");
    } else {
      unmatchedBox.classList.add("hidden");
    }
  }

  async function revealNextQueuedPair() {
    if (state.isSpinning) return;
    if (state.roundIndex >= state.roundQueue.length) return;

    const pair = state.roundQueue[state.roundIndex];
    const nextWrap = document.getElementById("verdict-next-wrap");
    nextWrap.classList.add("hidden");

    setMatchButtonsDisabled(true);
    await runPairRevealAnimation(pair, state.roundIndex + 1, state.roundQueue.length);
    state.roundShownPairs.push(pair);
    state.roundIndex += 1;

    renderResultsBoard();

    if (state.roundIndex < state.roundQueue.length) {
      nextWrap.classList.remove("hidden");
    } else {
      nextWrap.classList.add("hidden");
    }
    setMatchButtonsDisabled(false);
    fetchState();
  }

  function setMatchButtonsDisabled(disabled) {
    document.getElementById("btn-match-all").disabled = disabled;
  }

  async function startMatching() {
    if (state.isSpinning) return;
    const playerId = state.myPlayerId || "";
    if (!playerId) {
      showToast("⚠️ Сначала заполните свою анкету", 3500);
      setProfileEditorMode(false);
      activateTab("form");
      return;
    }

    setMatchButtonsDisabled(true);
    try {
      const res = await fetch("/api/match", {
        method: "POST",
        headers: ownerHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ player_id: playerId }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(`⚠️ ${data.error || "Не удалось подобрать пару"}`, 4000);
        setMatchButtonsDisabled(false);
        return;
      }

      state.roundSource = data.source || null;
      state.roundQueue = asArray(data.pairs);        // все кандидаты, лучший — первым
      state.roundIndex = 0;
      state.roundShownPairs = [];
      state.roundUnmatched = [];

      // Для анимации: слот «своего» пола закреплён за тем, кто ищет,
      // а слот противоположного пола перебирает кандидатов.
      const source = state.roundSource;
      const isMale = source && source.gender === "male";
      state.roundCandidatesMale = isMale
        ? [source]
        : state.roundQueue.map((pr) => pr.male);
      state.roundCandidatesFemale = isMale
        ? state.roundQueue.map((pr) => pr.female)
        : [source];

      document.getElementById("results-board").classList.add("hidden");
      await revealNextQueuedPair();
    } catch (err) {
      showToast("Ошибка соединения с сервером");
      setMatchButtonsDisabled(false);
    }
  }

  document.getElementById("btn-match-all").addEventListener("click", () => startMatching());
  document.getElementById("btn-next-pair").addEventListener("click", () => revealNextQueuedPair());
  document.getElementById("btn-replay-round").addEventListener("click", () => startMatching());

  // --- СТАРТОВЫЙ ЭКРАН (статическая версия): создать игру или войти по ссылке ---
  function randomGameId() {
    const abc = "abcdefghijkmnpqrstuvwxyz23456789";
    let out = "";
    const arr = new Uint8Array(10);
    (window.crypto || window.msCrypto).getRandomValues(arr);
    for (let i = 0; i < arr.length; i++) out += abc[arr[i] % abc.length];
    return out;
  }

  function setupStartScreen() {
    const lanBar = document.getElementById("lan-bar");
    if (lanBar) lanBar.classList.add("hidden");
    const verEl = document.getElementById("app-version");
    if (verEl && window.LOVE_MATCH_VERSION) verEl.textContent = "v" + window.LOVE_MATCH_VERSION;
    const chip = document.getElementById("profile-chip");
    if (chip) chip.classList.add("hidden");

    const createBtn = document.getElementById("btn-create-game");
    const joinBtn = document.getElementById("btn-join-game");
    const joinInput = document.getElementById("input-game-link");

    const goToGame = (id) => {
      window.location.href = `${window.location.origin}${window.location.pathname}?g=${encodeURIComponent(id)}`;
    };

    if (createBtn) {
      createBtn.addEventListener("click", () => goToGame(randomGameId()));
    }

    const join = () => {
      const raw = ((joinInput && joinInput.value) || "").trim();
      if (!raw) return;
      let id = "";
      try {
        const u = new URL(raw, window.location.href);
        id = u.searchParams.get("g") || "";
      } catch {}
      if (!id && /^[A-Za-z0-9_-]{4,32}$/.test(raw)) id = raw;
      if (!id) {
        showToast("⚠️ Не вижу код игры в ссылке. Скопируйте ссылку целиком.", 3500);
        return;
      }
      goToGame(id);
    };

    if (joinBtn) joinBtn.addEventListener("click", join);
    if (joinInput) {
      joinInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") join();
      });
    }
  }

  // --- BOOTSTRAP ---
  initFormControls();
  if (IS_STATIC && !window.LOVE_MATCH_GAME_ID) {
    activateTab("start");
    setupStartScreen();
  } else {
    fetchState();
    // В статической версии общий «опрос сервера» не нужен: состояние читается по действиям пользователя
    if (!IS_STATIC) setInterval(fetchState, 3000);
  }
})();
