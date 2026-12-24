/* Love Match — статическая (браузерная) версия.
   Работает на любом бесплатном статическом хостинге (Netlify Drop, GitHub Pages, Vercel, Surge).
   Общая база игры хранится в бесплатном облачном key-value хранилище kvdb.io (без регистрации).
   Алгоритм подбора полностью перенесён из server.py и считается прямо в браузере. */
(function () {
  "use strict";

  window.LOVE_MATCH_STATIC = true;
  window.LOVE_MATCH_VERSION = "2.1";

  var STORAGE_BUCKET = "4nuSDvFraJypEm2Zy28Mzx";
  var STORAGE_BASE = "https://kvdb.io/" + STORAGE_BUCKET + "/";

  var STOP_WORDS = new Set(["и", "в", "во", "не", "что", "он", "на", "я", "с", "со", "как", "а", "то", "все", "она", "так", "его", "но", "да", "ты", "к", "у", "же", "вы", "за", "бы", "по", "только", "ее", "мне", "было", "вот", "от", "меня", "еще", "нет", "о", "из", "ему", "теперь", "когда", "даже", "ну", "вдруг", "ли", "если", "уже", "или", "ни", "быть", "был", "него", "до", "вас", "нибудь", "опять", "уж", "вам", "ведь", "там", "потом", "себя", "ничего", "ей", "может", "они", "тут", "где", "есть", "надо", "ней", "для", "мы", "тебя", "их", "чем", "была", "сам", "чтоб", "без", "будто", "чего", "раз", "тоже", "себе", "под", "будет", "тогда", "кто", "этот", "того", "потому", "этого", "какой", "совсем", "ним", "здесь", "этом", "один", "почти", "мой", "тем", "чтобы", "нее", "сейчас", "были", "куда", "зачем", "всех", "никогда", "можно", "при", "наконец", "два", "об", "другой", "хоть", "после", "над", "больше", "тот", "через", "эти", "нас", "про", "всего", "них", "какая", "много", "разве", "три", "эту", "моя", "впрочем", "хорошо", "свою", "этой", "перед", "иногда", "лучше", "чуть", "том", "нельзя", "такой", "им", "более", "всегда", "конечно", "всю", "между", "очень", "люблю", "нравится", "обожаю", "увлекаюсь", "хобби", "интересы", "люди", "человек", "ищу", "хочу", "это", "просто", "свой", "своя", "свои", "прямо", "часто"]);
  var INTEREST_CLUSTERS = {"путешествия и приключения": ["путешеств", "поездк", "море", "гор", "поход", "туризм", "кемпинг", "перелет", "самолет", "стран", "приключ", "дорог", "отпуск", "палатк"], "спорт и активный образ жизни": ["спорт", "бег", "фитнес", "зал", "йог", "плаван", "велосипед", "велик", "футбол", "волейбол", "теннис", "лыж", "сноуборд", "танц", "трениров", "бокс", "кроссфит", "коньк", "ролик", "активн"], "кино и сериалы": ["кино", "фильм", "сериал", "театр", "аниме", "мульт", "комеди", "триллер", "фантастик", "драм", "нетфликс", "netflix", "кинотеатр"], "музыка и концерты": ["музык", "концерт", "гитар", "пианин", "петь", "вокал", "рок", "джаз", "поп", "рэп", "электрон", "винил", "караоке", "фестивал", "плейлист"], "кулинария и гастрономия": ["готов", "кулинар", "еда", "кофе", "кофейн", "чай", "вино", "ресторан", "выпечк", "торт", "пицц", "суши", "вкусн", "десерт", "завтрак", "ужин"], "игры и гик-культура": ["игр", "гейм", "настолк", "настольн", "компьютер", "консол", "playstation", "xbox", "steam", "dota", "шахмат", "квиз", "мафи", "квест", "it", "программир", "код", "технолог", "гаджет"], "книги и саморазвитие": ["книг", "чита", "литератур", "психолог", "философ", "учеба", "курс", "язык", "английск", "истори", "наук", "подкаст", "саморазвит", "лекц"], "творчество и искусство": ["рисова", "фото", "фотограф", "дизайн", "искусств", "музе", "выставк", "вяза", "шить", "рукодел", "керамик", "лепк", "писат", "стих", "креатив"], "природа и животные": ["природ", "лес", "парк", "прогулк", "гуля", "собак", "кошк", "кот", "питомц", "животн", "сад", "цвет", "растен", "дач", "эколог"], "юмор и общение": ["юмор", "шут", "смех", "весел", "компан", "друз", "общен", "вечеринк", "мем", "стендап", "позитив", "улыбк", "добр", "искрен", "душевн"]};
  var COMPATIBILITY_TITLES = [[90, "Идеальный мэтч! Звёзды и алгоритм в восторге"], [80, "Огненная химия! У вас куча точек соприкосновения"], [70, "Отличная пара! Скучно вместе точно не будет"], [60, "Очень перспективный союз — есть о чём поговорить за кофе"], [0, "Интригующая пара! Противоположности притягиваются"]];

  // ---------- КОД ИГРЫ ИЗ АДРЕСА СТРАНИЦЫ (?g=xxxx) ----------
  function readGameId() {
    try {
      var p = new URLSearchParams(window.location.search).get("g") || "";
      return p.trim().replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32);
    } catch (e) {
      return "";
    }
  }

  var GAME_ID = "site_" + Array.from(window.location.host + window.location.pathname).reduce(function (h, c) { return ((h * 31 + c.charCodeAt(0)) >>> 0); }, 0).toString(36);
  window.LOVE_MATCH_GAME_ID = GAME_ID;

  if (GAME_ID) {
    window.LOVE_MATCH_SHARE_URL =
      window.location.origin + window.location.pathname;
  }

  var STATE_KEY = "love_match_" + GAME_ID;

  // ---------- МЕЛКИЕ УТИЛИТЫ ----------
  function randomHex(n) {
    var out = "";
    var c = window.crypto || window.msCrypto;
    var buf = new Uint8Array(Math.ceil(n / 2));
    if (c && c.getRandomValues) c.getRandomValues(buf);
    else for (var i = 0; i < buf.length; i++) buf[i] = Math.floor(Math.random() * 256);
    for (var j = 0; j < buf.length; j++) out += ("0" + buf[j].toString(16)).slice(-2);
    return out.slice(0, n);
  }

  function sleep(ms) {
    return new Promise(function (r) {
      setTimeout(r, ms);
    });
  }

  function pad2(n) {
    return ("0" + n).slice(-2);
  }

  function nowTime() {
    var d = new Date();
    return pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
  }

  // ---------- ХРАНИЛИЩЕ (kvdb.io, один ключ на игру) ----------
  function emptyDoc() {
    return { players: [], history: [], stamp: "" };
  }

  function normalizeDoc(d) {
    if (!d || typeof d !== "object") return emptyDoc();
    if (!Array.isArray(d.players)) d.players = [];
    if (!Array.isArray(d.history)) d.history = [];
    return d;
  }

  function storageGet() {
    return fetch(STORAGE_BASE + STATE_KEY + "?ts=" + Date.now(), { cache: "no-store" })
      .then(function (r) {
        if (r.status === 404) return emptyDoc();
        if (!r.ok) throw new Error("Хранилище игры недоступно (" + r.status + ")");
        return r.text();
      })
      .then(function (t) {
        if (!t) return emptyDoc();
        try {
          return normalizeDoc(JSON.parse(t));
        } catch (e) {
          return emptyDoc();
        }
      });
  }

  function storagePut(doc) {
    return fetch(STORAGE_BASE + STATE_KEY, {
      method: "PUT",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(doc),
    }).then(function (r) {
      if (!r.ok) throw new Error("Не удалось сохранить в хранилище (" + r.status + ")");
      return true;
    });
  }

  // Запись с оптимистичной проверкой: если между чтением и записью кто-то ещё записал,
  // повторяем операцию на свежих данных (до 5 раз).
  function mutateDoc(mutator) {
    var attempt = 0;

    function tryOnce() {
      attempt += 1;
      return storageGet().then(function (doc) {
        var res = mutator(doc);
        if (res && res.__abort) return res;

        var stamp = Date.now().toString(36) + "-" + randomHex(6);
        doc.stamp = stamp;
        return storagePut(doc)
          .then(function () {
            return sleep(120 + Math.random() * 220);
          })
          .then(function () {
            return storageGet();
          })
          .then(function (check) {
            if (check.stamp === stamp) return res || {};
            if (attempt >= 5) {
              throw new Error("Слишком много одновременных записей. Попробуйте ещё раз.");
            }
            return sleep(120 + Math.random() * 300).then(tryOnce);
          });
      });
    }

    return tryOnce();
  }

  // ---------- ПРЕДСТАВЛЕНИЕ ДАННЫХ (как в серверной версии) ----------
  function safePlayer(p, token) {
    return {
      id: p.id,
      name: p.name,
      emoji: p.emoji,
      birth_year: p.birth_year,
      gender: p.gender,
      about: p.about,
      tags: p.tags || [],
      created_at: p.created_at,
      is_mine: !!(token && p.owner_token && p.owner_token === token),
    };
  }

  function safePair(pr, token) {
    return {
      pair_id: pr.pair_id,
      male: safePlayer(pr.male, token),
      female: safePlayer(pr.female, token),
      compatibility: pr.compatibility,
    };
  }

  // ---------- АЛГОРИТМ СОВМЕСТИМОСТИ (порт server.py) ----------
  function tokenize(text) {
    var low = String(text || "").toLowerCase().replace(/ё/g, "е");
    var words = low.match(/[а-яa-z0-9]+/g) || [];
    var out = [];
    for (var i = 0; i < words.length; i++) {
      if (words[i].length >= 3 && !STOP_WORDS.has(words[i])) out.push(words[i]);
    }
    return out;
  }

  function stemWord(word) {
    if (word.length <= 4) return word;
    if (word.length <= 6) return word.slice(0, 4);
    return word.slice(0, 5);
  }

  function extractClusters(text) {
    var lower = String(text || "").toLowerCase().replace(/ё/g, "е");
    var found = {};
    for (var name in INTEREST_CLUSTERS) {
      if (!Object.prototype.hasOwnProperty.call(INTEREST_CLUSTERS, name)) continue;
      var stems = INTEREST_CLUSTERS[name];
      for (var i = 0; i < stems.length; i++) {
        if (lower.indexOf(stems[i]) >= 0) {
          found[name] = true;
          break;
        }
      }
    }
    var arr = [];
    for (var k in found) arr.push(k);
    return arr.sort();
  }

  function computeCompatibility(male, female) {
    // 1. Возрастная близость (макс 25 баллов)
    var ageDiff = Math.abs(Number(male.birth_year) - Number(female.birth_year));
    var ageScore;
    if (ageDiff <= 2) ageScore = 25;
    else if (ageDiff <= 5) ageScore = 22;
    else if (ageDiff <= 8) ageScore = 17;
    else if (ageDiff <= 12) ageScore = 12;
    else ageScore = Math.max(5, 12 - (ageDiff - 12));

    // 2. Тематические кластеры (макс 35 баллов)
    var mText = String(male.about || "") + " " + (male.tags || []).join(" ");
    var fText = String(female.about || "") + " " + (female.tags || []).join(" ");
    var mClusters = extractClusters(mText);
    var fClusters = extractClusters(fText);
    var sharedClusters = mClusters.filter(function (c) {
      return fClusters.indexOf(c) >= 0;
    });
    var clusterScore;
    if (sharedClusters.length) clusterScore = Math.min(35, 14 + sharedClusters.length * 9);
    else clusterScore = 8;

    // 3. Прямые совпадения тегов и ключевых слов (макс 25 баллов)
    var mTags = {};
    (male.tags || []).forEach(function (t) {
      var s = String(t).toLowerCase().trim();
      if (s) mTags[s] = true;
    });
    var fTags = {};
    (female.tags || []).forEach(function (t) {
      var s = String(t).toLowerCase().trim();
      if (s) fTags[s] = true;
    });
    var sharedTags = Object.keys(mTags)
      .filter(function (t) {
        return !!fTags[t];
      })
      .sort();

    var mStems = {};
    tokenize(mText).forEach(function (w) {
      mStems[stemWord(w)] = w;
    });
    var fStems = {};
    tokenize(fText).forEach(function (w) {
      fStems[stemWord(w)] = w;
    });
    var sharedStems = Object.keys(mStems)
      .filter(function (s) {
        return Object.prototype.hasOwnProperty.call(fStems, s);
      })
      .sort();
    var sharedWords = sharedStems.slice(0, 5).map(function (s) {
      return mStems[s];
    });

    var keywordPoints = sharedTags.length * 7 + sharedStems.length * 4;
    var keywordScore = Math.min(25, keywordPoints > 0 ? keywordPoints : 6);

    // 4. Детерминированная «искра судьбы» (5..14 баллов)
    var seedStr = String(male.id) + String(female.id) + String(male.name) + String(female.name);
    var pairSeed = 0;
    for (var i = 0; i < seedStr.length; i++) pairSeed += seedStr.codePointAt(i) || 0;
    var sparkScore = 5 + (pairSeed % 10);

    var total = Math.min(99, Math.max(48, ageScore + clusterScore + keywordScore + sparkScore));

    // Человеческие причины совместимости
    var reasons = [];
    if (sharedTags.length) reasons.push("Общие интересы: " + sharedTags.slice(0, 4).join(", "));
    if (sharedClusters.length) reasons.push("Совпадение по вайбу: " + sharedClusters.slice(0, 3).join(", "));
    if (!sharedTags.length && sharedWords.length)
      reasons.push("Одинаковые акценты в анкетах: " + sharedWords.slice(0, 3).join(", "));

    if (ageDiff === 0) reasons.push("Ровесники — на одной волне с самого рождения!");
    else if (ageDiff <= 3) reasons.push("Комфортная разница в возрасте (" + ageDiff + " г.)");
    else if (ageDiff <= 7)
      reasons.push("Отличный баланс опыта и энергии (разница " + ageDiff + " лет)");
    else reasons.push("Разный жизненный опыт — будет чему научить друг друга");

    if (reasons.length < 2)
      reasons.push("Яркий контраст характеров, который притягивает внимание");

    var verdict = COMPATIBILITY_TITLES[COMPATIBILITY_TITLES.length - 1][1];
    for (var vi = 0; vi < COMPATIBILITY_TITLES.length; vi++) {
      if (total >= COMPATIBILITY_TITLES[vi][0]) {
        verdict = COMPATIBILITY_TITLES[vi][1];
        break;
      }
    }

    return {
      score: Math.trunc(total),
      verdict: verdict,
      reasons: reasons.slice(0, 3),
      shared_clusters: sharedClusters,
      shared_tags: sharedTags,
    };
  }

  // ---------- ОТВЕТЫ «СЕРВЕРА» ----------
  function jsonResponse(obj, status) {
    return new Response(JSON.stringify(obj), {
      status: status || 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  function apiError(msg, status) {
    return jsonResponse({ error: msg }, status || 400);
  }

  function header(init, name) {
    init = init || {};
    var h = init.headers || {};
    var low = name.toLowerCase();
    if (typeof h.get === "function") return h.get(name) || "";
    for (var k in h) {
      if (String(k).toLowerCase() === low) return String(h[k]);
    }
    return "";
  }

  // ---------- ЭНДПОИНТЫ ----------
  function apiState(token) {
    return storageGet().then(function (doc) {
      var players = doc.players || [];
      var visible = token
        ? players.filter(function (p) {
            return p.owner_token === token;
          })
        : [];
      var ownNames = {};
      visible.forEach(function (p) {
        ownNames[p.name] = true;
      });
      var hist = (doc.history || [])
        .filter(function (h) {
          return !!ownNames[h.for_name];
        })
        .slice(-20);
      var males = visible.filter(function (p) {
        return p.gender === "male";
      }).length;
      var females = visible.length - males;

      return jsonResponse({
        players: visible.map(function (p) {
          return safePlayer(p, token);
        }),
        history: hist,
        stats: {
          total: visible.length,
          males: males,
          females: females,
          possible_pairs: Math.min(males, females),
        },
        server_info: {
          ips: [],
          port: 0,
          current_year: new Date().getFullYear(),
          is_admin: false,
          version: window.LOVE_MATCH_VERSION,
        },
      });
    });
  }

  function apiSavePlayer(init, token) {
    var body = {};
    try {
      body = JSON.parse((init && init.body) || "{}") || {};
    } catch (e) {
      return apiError("Некорректный JSON", 400);
    }

    var name = String(body.name || "").trim();
    var emoji = String(body.emoji || "").trim() || "😎";
    var gender = String(body.gender || "").trim().toLowerCase();
    var about = String(body.about || "").trim();
    var birthYear = parseInt(body.birth_year, 10) || 0;
    var year = new Date().getFullYear();

    if (name.length < 2 || name.length > 40)
      return apiError("Имя должно содержать от 2 до 40 символов", 400);
    if (gender !== "male" && gender !== "female")
      return apiError("Укажите пол: мужской или женский", 400);
    if (birthYear < 1940 || birthYear > year - 14)
      return apiError("Год рождения должен быть от 1940 до " + (year - 14), 400);
    if (about.length < 5 || about.length > 350)
      return apiError("Напишите пару слов о себе и увлечениях (от 5 до 350 символов)", 400);

    var tags = [];
    if (Array.isArray(body.tags)) {
      body.tags.slice(0, 8).forEach(function (t) {
        var s = String(t).trim();
        if (s.length >= 1 && s.length <= 30 && tags.indexOf(s) === -1) tags.push(s);
      });
    }

    var createdAt = nowTime();

    return mutateDoc(function (doc) {
      var idx = -1;
      var i;
      if (token) {
        for (i = 0; i < doc.players.length; i++) {
          if (doc.players[i].owner_token === token) {
            idx = i;
            break;
          }
        }
      }
      if (idx < 0) {
        for (i = 0; i < doc.players.length; i++) {
          var pl = doc.players[i];
          if (String(pl.name).toLowerCase() === name.toLowerCase() && pl.gender === gender) {
            idx = i;
            break;
          }
        }
      }
      if (idx >= 0) {
        var ex = doc.players[idx];
        if (ex.owner_token && token !== ex.owner_token) {
          return {
            __abort: true,
            response: apiError(
              "Анкета с таким именем уже есть. Если она ваша — откройте игру в том же браузере, где её создавали.",
              409
            ),
          };
        }
      }

      var ownerToken =
        idx >= 0 && doc.players[idx].owner_token
          ? doc.players[idx].owner_token
          : token || randomHex(32);

      var player = {
        id: idx >= 0 ? doc.players[idx].id : randomHex(10),
        name: name,
        emoji: emoji.slice(0, 8),
        birth_year: birthYear,
        gender: gender,
        about: about,
        tags: tags,
        created_at: createdAt,
        owner_token: ownerToken,
      };

      var updated;
      if (idx >= 0) {
        doc.players[idx] = player;
        updated = true;
      } else {
        doc.players.push(player);
        updated = false;
      }

      return {
        player: safePlayer(player, ownerToken),
        updated: updated,
        owner_token: ownerToken,
      };
    }).then(function (res) {
      if (res && res.__abort) return res.response;
      return jsonResponse(
        { player: res.player, updated: res.updated, owner_token: res.owner_token },
        201
      );
    });
  }

  function apiMatch(init, token) {
    var body = {};
    try {
      body = JSON.parse((init && init.body) || "{}") || {};
    } catch (e) {
      body = {};
    }
    var requestedId = String(body.player_id || "").trim();

    return mutateDoc(function (doc) {
      var source = null;
      var i;
      if (requestedId) {
        for (i = 0; i < doc.players.length; i++) {
          if (doc.players[i].id === requestedId) {
            source = doc.players[i];
            break;
          }
        }
      }
      if (!source && token) {
        for (i = 0; i < doc.players.length; i++) {
          if (doc.players[i].owner_token === token) {
            source = doc.players[i];
            break;
          }
        }
      }
      if (!source) return { __abort: true, response: apiError("Участник не найден", 404) };

      var opposite = source.gender === "male" ? "female" : "male";
      var results = [];
      doc.players.forEach(function (c) {
        if (c.id === source.id || c.gender !== opposite) return;
        var m = source.gender === "male" ? source : c;
        var f = source.gender === "male" ? c : source;
        results.push({
          pair_id: randomHex(8),
          male: m,
          female: f,
          compatibility: computeCompatibility(m, f),
        });
      });

      if (!results.length) {
        var need = source.gender === "male" ? "женщин" : "мужчин";
        return {
          __abort: true,
          response: apiError(
            "Пока некого искать: в игре нет ни одного «" +
              need +
              "» помимо анкеты " +
              source.name +
              ". Пусть друзья зарегистрируются — и попробуйте снова.",
            400
          ),
        };
      }

      results.sort(function (a, b) {
        return b.compatibility.score - a.compatibility.score;
      });

      var best = results[0];
      doc.history.push({
        timestamp: nowTime(),
        for_name: source.name,
        for_emoji: source.emoji,
        male_name: best.male.name,
        male_emoji: best.male.emoji,
        female_name: best.female.name,
        female_emoji: best.female.emoji,
        score: best.compatibility.score,
      });
      if (doc.history.length > 300) doc.history = doc.history.slice(-300);

      return {
        source: safePlayer(source, token),
        pairs: results.map(function (pr) {
          return safePair(pr, token);
        }),
      };
    }).then(function (res) {
      if (res && res.__abort) return res.response;
      return jsonResponse({ mode: "for_player", source: res.source, pairs: res.pairs });
    });
  }

  function apiDeletePlayer(id, token) {
    return mutateDoc(function (doc) {
      var idx = -1;
      for (var i = 0; i < doc.players.length; i++) {
        if (doc.players[i].id === id) {
          idx = i;
          break;
        }
      }
      if (idx < 0) return { __abort: true, response: apiError("Участник не найден", 404) };
      if (!token || doc.players[idx].owner_token !== token) {
        return { __abort: true, response: apiError("Можно удалить только свою анкету.", 403) };
      }
      doc.players.splice(idx, 1);
      return { deleted: id };
    }).then(function (res) {
      if (res && res.__abort) return res.response;
      return jsonResponse({ deleted: res.deleted });
    });
  }

  function apiReset() {
    return mutateDoc(function (doc) {
      doc.players = [];
      doc.history = [];
      return { ok: true };
    }).then(function () {
      return jsonResponse({ ok: true });
    });
  }

  // ---------- МАРШРУТИЗАЦИЯ ----------
  function handleApi(url, init) {
    var method = String((init && init.method) || "GET").toUpperCase();
    if (url.indexOf("?") >= 0) url = url.slice(0, url.indexOf("?"));
    var token = header(init, "X-Owner-Token").trim();

    if (method === "GET" && url === "/api/state") return apiState(token);
    if (method === "POST" && url === "/api/players") return apiSavePlayer(init, token);
    if (method === "POST" && url === "/api/match") return apiMatch(init, token);
    if (method === "POST" && url === "/api/demo")
      return apiError("Демо-игроки недоступны в веб-версии", 403);
    if (method === "POST" && url === "/api/reset") return apiReset(token);
    if (method === "DELETE" && url.indexOf("/api/players/") === 0) {
      return apiDeletePlayer(
        decodeURIComponent(url.slice("/api/players/".length)),
        token
      );
    }
    return apiError("Маршрут не найден", 404);
  }

  // ---------- ПЕРЕХВАТ fetch для /api/* ----------
  var realFetch = window.fetch.bind(window);

  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    if (url.indexOf("/api/") === 0) {
      if (!GAME_ID) return Promise.resolve(apiError("Игра не выбрана", 400));
      var result;
      try {
        result = handleApi(url, init || {});
      } catch (err) {
        result = Promise.reject(err);
      }
      return Promise.resolve(result).catch(function (e) {
        return jsonResponse(
          { error: (e && e.message) || "Ошибка соединения с хранилищем игры" },
          500
        );
      });
    }
    return realFetch(input, init);
  };
})();
