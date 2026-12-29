(function () {
    "use strict";

    // --- State ---
    var state = {
        direction: localStorage.getItem("nurlu_dir") || "osm-tr",
        mode: localStorage.getItem("nurlu_mode") || "cards",
        autoSpeak: localStorage.getItem("nurlu_autospeak") !== "false",
        packs: [],

        // Solo session
        sessionKey: null,
        sessionTitle: "",
        originalWords: [],
        queue: [],
        distractorPool: [],
        learnedCount: 0,
        quizCorrectFirstTry: 0,
        quizHadWrongOnCurrent: false,
        quizLocked: false,
        currentWord: null,
        revealed: false,

        // 2-Player QR Room
        roomId: null,
        roomToken: null,
        roomState: null,
        eventSource: null,
        qrTimerInterval: null,
        qrExpiresAt: 0,
        lastMpPrompt: null
    };

    // --- Speech Synthesis (Android / Redmi 8 compatible) ---
    var ttsSupported = "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
    var cachedVoices = [];

    function loadVoices() {
        if (!ttsSupported) return;
        cachedVoices = window.speechSynthesis.getVoices() || [];
    }

    if (ttsSupported) {
        loadVoices();
        if (typeof window.speechSynthesis.onvoiceschanged !== "undefined") {
            window.speechSynthesis.onvoiceschanged = loadVoices;
        }
    }

    function pickVoice(langPrefix) {
        if (!cachedVoices.length) loadVoices();
        var prefix = langPrefix.toLowerCase();
        var exact = null;
        var partial = null;
        for (var i = 0; i < cachedVoices.length; i++) {
            var v = cachedVoices[i];
            var vLang = (v.lang || "").toLowerCase().replace("_", "-");
            if (vLang === prefix) {
                exact = v;
                break;
            }
            if (!partial && vLang.indexOf(prefix.split("-")[0]) === 0) {
                partial = v;
            }
        }
        return exact || partial;
    }

    function speakText(text, lang, rate) {
        if (!ttsSupported || !text) return;
        try {
            window.speechSynthesis.cancel();
            var utter = new SpeechSynthesisUtterance(text);
            utter.lang = lang || "tr-TR";
            utter.rate = rate || 0.85;
            utter.pitch = 1.0;
            var voice = pickVoice(utter.lang);
            if (voice) utter.voice = voice;
            window.speechSynthesis.speak(utter);
        } catch (e) {}
    }

    // --- Completed packs in localStorage ---
    function getCompletedPacks() {
        try {
            return JSON.parse(localStorage.getItem("nurlu_completed_packs") || "{}");
        } catch (e) {
            return {};
        }
    }

    function markPackCompleted(packId) {
        if (!packId) return;
        var map = getCompletedPacks();
        map[String(packId)] = true;
        try {
            localStorage.setItem("nurlu_completed_packs", JSON.stringify(map));
        } catch (e) {}
    }

    // --- Toast ---
    var toastTimer = null;
    function showToast(msg) {
        var el = document.getElementById("toast");
        el.textContent = msg;
        el.classList.remove("hidden");
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
            el.classList.add("hidden");
        }, 2600);
    }

    function escapeHtml(str) {
        if (!str) return "";
        return String(str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function setScriptElement(elId, scriptText) {
        var el = document.getElementById(elId);
        if (scriptText && scriptText.trim()) {
            el.textContent = scriptText.trim();
            el.classList.remove("hidden");
        } else {
            el.textContent = "";
            el.classList.add("hidden");
        }
    }

    // --- View switching ---
    function showView(viewId) {
        var views = ["homeView", "qrWaitView", "twoPlayerView", "studyView", "doneView"];
        for (var i = 0; i < views.length; i++) {
            document.getElementById(views[i]).classList.add("hidden");
        }
        document.getElementById(viewId).classList.remove("hidden");

        var controls = document.getElementById("controlsPanel");
        if (viewId === "qrWaitView" || viewId === "twoPlayerView") {
            controls.classList.add("hidden");
        } else {
            controls.classList.remove("hidden");
        }
    }

    // --- HTTP helpers ---
    function fetchJson(url, options) {
        return fetch(url, options || {}).then(function (res) {
            return res.json().then(function (data) {
                if (!res.ok) {
                    throw new Error((data && data.error) || "Sunucu hatası (" + res.status + ")");
                }
                return data;
            });
        });
    }

    // --- Home / Packs ---
    function loadPacks() {
        fetchJson("/api/packs")
            .then(function (packs) {
                state.packs = packs || [];
                renderPacks();
            })
            .catch(function () {
                document.getElementById("packsList").innerHTML =
                    '<div class="empty-box">Paketler yüklenemedi. İnternet bağlantısını kontrol edin.</div>';
            });
    }

    function renderPacks() {
        var listEl = document.getElementById("packsList");
        listEl.innerHTML = "";
        var completed = getCompletedPacks();

        if (!state.packs.length) {
            listEl.innerHTML = '<div class="empty-box">Henüz kelime paketi eklenmemiş.</div>';
            return;
        }

        for (var i = 0; i < state.packs.length; i++) {
            (function (pack) {
                var card = document.createElement("div");
                card.className = "pack-card";
                var emoji = escapeHtml(pack.emoji || "🌙");
                var star = completed[String(pack.id)] ? "⭐" : "";
                var disabledAttr = pack.wordCount === 0 ? " disabled" : "";

                card.innerHTML =
                    '<div class="pack-header">' +
                    '  <div class="pack-info">' +
                    '    <div class="pack-emoji">' + emoji + '</div>' +
                    '    <div>' +
                    '      <div class="pack-name">' + escapeHtml(pack.name) + '</div>' +
                    '      <div class="pack-meta">' + pack.wordCount + ' kelime</div>' +
                    '    </div>' +
                    '  </div>' +
                    '  <div class="pack-star">' + star + '</div>' +
                    '</div>' +
                    '<div class="pack-actions">' +
                    '  <button type="button" class="pack-btn pack-btn-2p"' + disabledAttr + '>👥 2 Kişilik (QR)</button>' +
                    '  <button type="button" class="pack-btn pack-btn-1p"' + disabledAttr + '>👤 Tek Çalış</button>' +
                    '</div>';

                card.querySelector(".pack-btn-2p").addEventListener("click", function () {
                    createTwoPlayerRoom(pack);
                });
                card.querySelector(".pack-btn-1p").addEventListener("click", function () {
                    startSoloPack(pack);
                });

                listEl.appendChild(card);
            })(state.packs[i]);
        }
    }

    // =========================================================
    //  2-PLAYER QR GAME (SAME-PLACE PAIRING + SSE)
    // =========================================================
    function cleanupRoomClient() {
        if (state.eventSource) {
            try { state.eventSource.close(); } catch (e) {}
            state.eventSource = null;
        }
        if (state.qrTimerInterval) {
            clearInterval(state.qrTimerInterval);
            state.qrTimerInterval = null;
        }
        state.roomId = null;
        state.roomToken = null;
        state.roomState = null;
        state.lastMpPrompt = null;
    }

    function createTwoPlayerRoom(pack) {
        cleanupRoomClient();
        fetchJson("/api/rooms", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ packId: pack.id, direction: state.direction })
        }).then(function (res) {
            state.roomId = res.roomId;
            state.roomToken = res.hostToken;
            state.qrExpiresAt = res.joinExpiresAt;

            document.getElementById("qrPackTitle").textContent = "👥 " + (pack.emoji ? pack.emoji + " " : "") + pack.name;
            updateQrImage();
            startQrCountdown();
            subscribeToRoom(state.roomId, state.roomToken);
            showView("qrWaitView");
        }).catch(function (err) {
            showToast(err.message || "Oda kurulamadı.");
        });
    }

    function updateQrImage() {
        if (!state.roomId || !state.roomToken) return;
        var url = "/api/rooms/" + encodeURIComponent(state.roomId) +
            "/qr.svg?token=" + encodeURIComponent(state.roomToken) +
            "&t=" + Date.now();
        document.getElementById("qrImage").src = url;
    }

    function startQrCountdown() {
        if (state.qrTimerInterval) clearInterval(state.qrTimerInterval);
        var timerEl = document.getElementById("qrTimerText");

        function tick() {
            var remaining = Math.max(0, Math.ceil((state.qrExpiresAt - Date.now()) / 1000));
            timerEl.textContent = "QR yenilenmesine: " + remaining + " sn";
            if (remaining <= 2 && state.roomId && state.roomToken) {
                refreshQrToken();
            }
        }
        tick();
        state.qrTimerInterval = setInterval(tick, 1000);
    }

    function refreshQrToken() {
        if (!state.roomId || !state.roomToken) return;
        fetchJson("/api/rooms/" + encodeURIComponent(state.roomId) + "/refresh-qr", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: state.roomToken })
        }).then(function (res) {
            state.qrExpiresAt = res.joinExpiresAt;
            updateQrImage();
        }).catch(function () {});
    }

    function joinRoomByToken(joinToken) {
        cleanupRoomClient();
        fetchJson("/api/rooms/join", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ joinToken: joinToken })
        }).then(function (res) {
            state.roomId = res.roomId;
            state.roomToken = res.token;
            showToast("Odaya bağlandın! Oyun başlıyor 🎉");
            subscribeToRoom(state.roomId, state.roomToken);
            applyRoomState(res.state);
        }).catch(function (err) {
            showToast(err.message || "QR kodu geçersiz veya süresi dolmuş.");
            showView("homeView");
        });
    }

    function subscribeToRoom(roomId, token) {
        if (state.eventSource) {
            try { state.eventSource.close(); } catch (e) {}
        }
        var url = "/api/rooms/" + encodeURIComponent(roomId) + "/events?token=" + encodeURIComponent(token);
        var es = new EventSource(url);
        state.eventSource = es;

        es.addEventListener("state", function (ev) {
            try {
                var data = JSON.parse(ev.data);
                applyRoomState(data);
            } catch (e) {}
        });
    }

    function applyRoomState(rs) {
        if (!rs) return;
        var prevLearned = state.roomState ? state.roomState.learnedCount : 0;
        var prevRetry = state.roomState ? state.roomState.retryCount : 0;
        state.roomState = rs;

        if (rs.status === "CLOSED") {
            showToast("Oyun sonlandırıldı.");
            cleanupRoomClient();
            showView("homeView");
            return;
        }

        if (rs.status === "WAITING") {
            showView("qrWaitView");
            return;
        }

        if (state.qrTimerInterval) {
            clearInterval(state.qrTimerInterval);
            state.qrTimerInterval = null;
        }

        if (rs.status === "FINISHED") {
            markPackCompleted(rs.packId);
            document.getElementById("doneSummary").textContent =
                rs.packName + " — " + rs.totalWords + " kelimeyi birlikte tamamladınız!" +
                (rs.retryCount > 0 ? (" (" + rs.retryCount + " tekrar)") : " (Hiç hata yok 🌟)");
            document.getElementById("soloDoneActions").classList.add("hidden");
            document.getElementById("mpDoneActions").classList.remove("hidden");
            showView("doneView");
            loadPacks();
            return;
        }

        showView("twoPlayerView");

        if (!rs.asker && (rs.learnedCount > prevLearned || rs.retryCount > prevRetry)) {
            if (rs.lastFeedback === "KNOWN") {
                showToast("✅ Maşallah! Doğru bildin!");
            } else if (rs.lastFeedback === "RETRY") {
                showToast("🔄 Sorun değil, birazdan tekrar sorulacak!");
            }
        }

        var step = Math.min(rs.learnedCount + 1, rs.totalWords);
        document.getElementById("mpTitle").textContent = rs.packName;
        document.getElementById("mpProgressText").textContent = step + " / " + rs.totalWords;
        var pct = rs.totalWords > 0 ? Math.round((rs.learnedCount / rs.totalWords) * 100) : 0;
        document.getElementById("mpProgressBar").style.width = pct + "%";

        var banner = document.getElementById("mpRoleBanner");
        var answerBox = document.getElementById("mpAnswerBox");
        var askerBtns = document.getElementById("mpAskerButtons");
        var guesserHint = document.getElementById("mpGuesserHint");

        if (rs.asker) {
            banner.textContent = "🎤 SORAN (Soruyu ve Cevabı Gören)";
            banner.className = "role-banner role-asker";
            answerBox.classList.remove("hidden");
            askerBtns.classList.remove("hidden");
            guesserHint.classList.add("hidden");
        } else {
            banner.textContent = "🤔 TAHMİN EDEN (Sadece Soruyu Gören)";
            banner.className = "role-banner role-guesser";
            answerBox.classList.add("hidden");
            askerBtns.classList.add("hidden");
            guesserHint.classList.remove("hidden");
        }

        var card = rs.currentCard;
        if (card) {
            document.getElementById("mpEmoji").textContent = card.emoji || "✨";
            document.getElementById("mpPromptLang").textContent = card.promptLabel;
            document.getElementById("mpPromptWord").textContent = card.prompt;
            setScriptElement("mpPromptScript", card.promptScript);

            if (rs.asker && card.answer) {
                document.getElementById("mpAnswerLang").textContent = card.answerLabel;
                document.getElementById("mpAnswerWord").textContent = card.answer;
                setScriptElement("mpAnswerScript", card.answerScript);
            } else {
                setScriptElement("mpAnswerScript", null);
            }

            var cardKey = step + "|" + card.prompt + "|" + rs.retryCount;
            if (!rs.asker && state.autoSpeak && state.lastMpPrompt !== cardKey) {
                state.lastMpPrompt = cardKey;
                speakText(card.prompt, card.promptLang, 0.85);
            }
        }
    }

    function sendJudge(action) {
        if (!state.roomId || !state.roomToken) return;
        fetchJson("/api/rooms/" + encodeURIComponent(state.roomId) + "/judge", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: state.roomToken, action: action })
        }).then(function (rs) {
            applyRoomState(rs);
        }).catch(function (err) {
            showToast(err.message);
        });
    }

    function restartRoom(swapRoles) {
        if (!state.roomId || !state.roomToken) return;
        fetchJson("/api/rooms/" + encodeURIComponent(state.roomId) + "/restart", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: state.roomToken, swapRoles: swapRoles })
        }).then(function (rs) {
            applyRoomState(rs);
        }).catch(function (err) {
            showToast(err.message);
        });
    }

    function leaveActiveRoom() {
        var rId = state.roomId;
        var rTok = state.roomToken;
        cleanupRoomClient();
        if (rId && rTok) {
            fetch("/api/rooms/" + encodeURIComponent(rId) + "/leave", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token: rTok })
            }).catch(function () {});
        }
        showView("homeView");
    }

    // =========================================================
    //  SOLO STUDY MODE (FLASHCARDS + 4-CHOICE QUIZ)
    // =========================================================
    function startSoloPack(pack) {
        fetchJson("/api/packs/" + encodeURIComponent(pack.id) + "/words")
            .then(function (words) {
                if (!words || !words.length) {
                    showToast("Bu pakette henüz kelime yok.");
                    return;
                }
                beginSoloSession(String(pack.id), pack.name, words);
            })
            .catch(function () {
                showToast("Kelimeler yüklenemedi.");
            });
    }

    function startReviewSession() {
        fetchJson("/api/words/review?limit=10")
            .then(function (words) {
                if (!words || !words.length) {
                    showToast("Henüz hiç kelime eklenmemiş.");
                    return;
                }
                beginSoloSession("review", "Karışık Tekrar", words);
            })
            .catch(function () {
                showToast("Tekrar kelimeleri yüklenemedi.");
            });
    }

    function beginSoloSession(key, title, words) {
        state.sessionKey = key;
        state.sessionTitle = title;
        state.originalWords = words.slice();
        state.queue = words.slice();
        state.learnedCount = 0;
        state.quizCorrectFirstTry = 0;
        state.distractorPool = words.slice();

        if (words.length < 4) {
            fetchJson("/api/words/review?limit=12")
                .then(function (extra) {
                    if (extra && extra.length > words.length) {
                        state.distractorPool = extra;
                    }
                    if (state.mode === "quiz") renderCurrentSoloWord();
                })
                .catch(function () {});
        }

        document.getElementById("studyTitle").textContent = title;
        showView("studyView");
        nextSoloWord();
    }

    function getPromptAndAnswer(word) {
        if (state.direction === "osm-tr") {
            return {
                promptText: word.ottoman,
                promptScript: word.ottomanScript || null,
                promptLang: "tr-TR",
                promptLabel: "OSMANLICA",
                answerText: word.turkish,
                answerScript: null,
                answerLang: "tr-TR",
                answerLabel: "TÜRKÇE"
            };
        }
        return {
            promptText: word.turkish,
            promptScript: null,
            promptLang: "tr-TR",
            promptLabel: "TÜRKÇE",
            answerText: word.ottoman,
            answerScript: word.ottomanScript || null,
            answerLang: "tr-TR",
            answerLabel: "OSMANLICA"
        };
    }

    function updateSoloProgress() {
        var total = state.originalWords.length;
        var currentStep = Math.min(state.learnedCount + 1, total);
        document.getElementById("progressText").textContent = currentStep + " / " + total;
        var pct = total > 0 ? Math.round((state.learnedCount / total) * 100) : 0;
        document.getElementById("progressBar").style.width = pct + "%";
    }

    function nextSoloWord() {
        if (state.queue.length === 0) {
            finishSoloSession();
            return;
        }
        state.currentWord = state.queue[0];
        state.revealed = false;
        state.quizHadWrongOnCurrent = false;
        state.quizLocked = false;
        updateSoloProgress();
        renderCurrentSoloWord();
    }

    function renderCurrentSoloWord() {
        if (!state.currentWord) return;
        var pa = getPromptAndAnswer(state.currentWord);
        var emoji = state.currentWord.emoji || "✨";

        if (state.mode === "cards") {
            document.getElementById("cardModeArea").classList.remove("hidden");
            document.getElementById("quizModeArea").classList.add("hidden");

            document.getElementById("cardEmoji").textContent = emoji;
            document.getElementById("questionLangTag").textContent = pa.promptLabel;
            document.getElementById("questionWord").textContent = pa.promptText;
            setScriptElement("questionOttomanScript", pa.promptScript);

            document.getElementById("answerLangTag").textContent = pa.answerLabel;
            document.getElementById("answerWord").textContent = pa.answerText;
            setScriptElement("answerOttomanScript", pa.answerScript);

            var answerBox = document.getElementById("answerBox");
            var revealBtn = document.getElementById("revealBtn");
            var judgeButtons = document.getElementById("judgeButtons");

            if (state.revealed) {
                answerBox.classList.remove("hidden");
                revealBtn.classList.add("hidden");
                judgeButtons.classList.remove("hidden");
            } else {
                answerBox.classList.add("hidden");
                revealBtn.classList.remove("hidden");
                judgeButtons.classList.add("hidden");
            }

            if (state.autoSpeak && !state.revealed) {
                speakText(pa.promptText, pa.promptLang, 0.85);
            }
        } else {
            document.getElementById("cardModeArea").classList.add("hidden");
            document.getElementById("quizModeArea").classList.remove("hidden");

            document.getElementById("quizEmoji").textContent = emoji;
            document.getElementById("quizLangTag").textContent = pa.promptLabel;
            document.getElementById("quizWord").textContent = pa.promptText;
            setScriptElement("quizOttomanScript", pa.promptScript);

            renderQuizOptions(state.currentWord);

            if (state.autoSpeak) {
                speakText(pa.promptText, pa.promptLang, 0.85);
            }
        }
    }

    function revealCard() {
        if (state.revealed || !state.currentWord) return;
        state.revealed = true;
        document.getElementById("answerBox").classList.remove("hidden");
        document.getElementById("revealBtn").classList.add("hidden");
        document.getElementById("judgeButtons").classList.remove("hidden");

        var pa = getPromptAndAnswer(state.currentWord);
        if (state.autoSpeak) {
            speakText(pa.answerText, pa.answerLang, 0.85);
        }
    }

    function markKnew() {
        state.queue.shift();
        state.learnedCount++;
        nextSoloWord();
    }

    function markRetry() {
        var word = state.queue.shift();
        state.queue.push(word);
        showToast("Bu kelimeyi birazdan tekrar soracağım!");
        nextSoloWord();
    }

    function shuffleArray(arr) {
        var copy = arr.slice();
        for (var i = copy.length - 1; i > 0; i--) {
            var j = Math.floor(Math.random() * (i + 1));
            var tmp = copy[i];
            copy[i] = copy[j];
            copy[j] = tmp;
        }
        return copy;
    }

    function renderQuizOptions(correctWord) {
        var container = document.getElementById("quizOptions");
        container.innerHTML = "";

        var isTrToOsm = state.direction === "tr-osm";
        var field = isTrToOsm ? "ottoman" : "turkish";
        var correctVal = correctWord[field];

        var candidates = [];
        for (var i = 0; i < state.distractorPool.length; i++) {
            var item = state.distractorPool[i];
            if (item[field] && item[field].toLowerCase() !== correctVal.toLowerCase()) {
                var exists = false;
                for (var k = 0; k < candidates.length; k++) {
                    if (candidates[k].text.toLowerCase() === item[field].toLowerCase()) {
                        exists = true;
                        break;
                    }
                }
                if (!exists) {
                    candidates.push({
                        text: item[field],
                        script: isTrToOsm ? (item.ottomanScript || null) : null
                    });
                }
            }
        }

        var correctOption = {
            text: correctVal,
            script: isTrToOsm ? (correctWord.ottomanScript || null) : null
        };
        var options = shuffleArray([correctOption].concat(shuffleArray(candidates).slice(0, 3)));

        for (var m = 0; m < options.length; m++) {
            (function (opt) {
                var btn = document.createElement("button");
                btn.type = "button";
                btn.className = "quiz-option";
                var html = '<span>' + escapeHtml(opt.text) + '</span>';
                if (opt.script) {
                    html += '<span class="ottoman-script-sm" dir="rtl">' + escapeHtml(opt.script) + '</span>';
                }
                btn.innerHTML = html;
                btn.addEventListener("click", function () {
                    handleQuizChoice(btn, opt.text, correctVal);
                });
                container.appendChild(btn);
            })(options[m]);
        }
    }

    function handleQuizChoice(btn, chosenText, correctText) {
        if (state.quizLocked) return;
        if (chosenText === correctText) {
            state.quizLocked = true;
            btn.classList.add("correct");
            if (!state.quizHadWrongOnCurrent) state.quizCorrectFirstTry++;
            if (state.autoSpeak) speakText(state.currentWord.ottoman, "tr-TR", 0.85);
            setTimeout(function () {
                state.queue.shift();
                state.learnedCount++;
                nextSoloWord();
            }, 800);
        } else {
            state.quizHadWrongOnCurrent = true;
            btn.classList.add("wrong");
            btn.disabled = true;
        }
    }

    function finishSoloSession() {
        document.getElementById("progressBar").style.width = "100%";
        if (state.sessionKey && state.sessionKey !== "review") {
            markPackCompleted(state.sessionKey);
        }
        var total = state.originalWords.length;
        var summary = state.sessionTitle + " — " + total + " kelimeyi başarıyla tamamladın!";
        if (state.mode === "quiz") {
            summary += " (İlk denemede " + state.quizCorrectFirstTry + " / " + total + " doğru ⭐)";
        }
        document.getElementById("doneSummary").textContent = summary;
        document.getElementById("soloDoneActions").classList.remove("hidden");
        document.getElementById("mpDoneActions").classList.add("hidden");
        showView("doneView");
        loadPacks();
    }

    // --- Controls & Listeners ---
    function syncControlButtons() {
        document.getElementById("dirOsmTr").classList.toggle("active", state.direction === "osm-tr");
        document.getElementById("dirTrOsm").classList.toggle("active", state.direction === "tr-osm");
        document.getElementById("modeCards").classList.toggle("active", state.mode === "cards");
        document.getElementById("modeQuiz").classList.toggle("active", state.mode === "quiz");
        document.getElementById("autoSpeakToggle").checked = state.autoSpeak;
        if (!ttsSupported) {
            document.getElementById("ttsStatus").textContent = "🔇 Ses desteklenmiyor";
        }
    }

    function setDirection(dir) {
        state.direction = dir;
        localStorage.setItem("nurlu_dir", dir);
        syncControlButtons();
        if (!document.getElementById("studyView").classList.contains("hidden")) {
            state.revealed = false;
            renderCurrentSoloWord();
        }
    }

    function setMode(mode) {
        state.mode = mode;
        localStorage.setItem("nurlu_mode", mode);
        syncControlButtons();
        if (!document.getElementById("studyView").classList.contains("hidden")) {
            state.revealed = false;
            renderCurrentSoloWord();
        }
    }

    document.getElementById("dirOsmTr").addEventListener("click", function () { setDirection("osm-tr"); });
    document.getElementById("dirTrOsm").addEventListener("click", function () { setDirection("tr-osm"); });
    document.getElementById("modeCards").addEventListener("click", function () { setMode("cards"); });
    document.getElementById("modeQuiz").addEventListener("click", function () { setMode("quiz"); });
    document.getElementById("autoSpeakToggle").addEventListener("change", function (e) {
        state.autoSpeak = e.target.checked;
        localStorage.setItem("nurlu_autospeak", state.autoSpeak ? "true" : "false");
    });

    document.getElementById("startReviewBtn").addEventListener("click", startReviewSession);

    document.getElementById("brandHome").addEventListener("click", function (e) {
        e.preventDefault();
        if (ttsSupported) window.speechSynthesis.cancel();
        if (state.roomId) {
            leaveActiveRoom();
        } else {
            showView("homeView");
        }
    });

    document.getElementById("cancelQrBtn").addEventListener("click", leaveActiveRoom);
    document.getElementById("leaveRoomBtn").addEventListener("click", leaveActiveRoom);
    document.getElementById("mpDoneHomeBtn").addEventListener("click", leaveActiveRoom);
    document.getElementById("mpKnownBtn").addEventListener("click", function () { sendJudge("KNOWN"); });
    document.getElementById("mpRetryBtn").addEventListener("click", function () { sendJudge("RETRY"); });
    document.getElementById("mpSwapRestartBtn").addEventListener("click", function () { restartRoom(true); });
    document.getElementById("mpSameRestartBtn").addEventListener("click", function () { restartRoom(false); });

    document.getElementById("mpSpeakPromptBtn").addEventListener("click", function () {
        if (!state.roomState || !state.roomState.currentCard) return;
        var c = state.roomState.currentCard;
        speakText(c.prompt, c.promptLang, 0.85);
    });
    document.getElementById("mpSpeakPromptSlowBtn").addEventListener("click", function () {
        if (!state.roomState || !state.roomState.currentCard) return;
        var c = state.roomState.currentCard;
        speakText(c.prompt, c.promptLang, 0.55);
    });

    document.getElementById("backHomeBtn").addEventListener("click", function () {
        if (ttsSupported) window.speechSynthesis.cancel();
        showView("homeView");
    });
    document.getElementById("revealBtn").addEventListener("click", revealCard);
    document.getElementById("knewBtn").addEventListener("click", markKnew);
    document.getElementById("retryBtn").addEventListener("click", markRetry);

    document.getElementById("speakQuestionBtn").addEventListener("click", function () {
        if (!state.currentWord) return;
        var pa = getPromptAndAnswer(state.currentWord);
        speakText(pa.promptText, pa.promptLang, 0.85);
    });
    document.getElementById("speakQuestionSlowBtn").addEventListener("click", function () {
        if (!state.currentWord) return;
        var pa = getPromptAndAnswer(state.currentWord);
        speakText(pa.promptText, pa.promptLang, 0.55);
    });
    document.getElementById("speakAnswerBtn").addEventListener("click", function () {
        if (!state.currentWord) return;
        var pa = getPromptAndAnswer(state.currentWord);
        speakText(pa.answerText, pa.answerLang, 0.85);
    });
    document.getElementById("speakAnswerSlowBtn").addEventListener("click", function () {
        if (!state.currentWord) return;
        var pa = getPromptAndAnswer(state.currentWord);
        speakText(pa.answerText, pa.answerLang, 0.55);
    });
    document.getElementById("speakQuizBtn").addEventListener("click", function () {
        if (!state.currentWord) return;
        var pa = getPromptAndAnswer(state.currentWord);
        speakText(pa.promptText, pa.promptLang, 0.85);
    });
    document.getElementById("speakQuizSlowBtn").addEventListener("click", function () {
        if (!state.currentWord) return;
        var pa = getPromptAndAnswer(state.currentWord);
        speakText(pa.promptText, pa.promptLang, 0.55);
    });

    document.getElementById("restartSessionBtn").addEventListener("click", function () {
        beginSoloSession(state.sessionKey, state.sessionTitle, state.originalWords);
    });
    document.getElementById("doneHomeBtn").addEventListener("click", function () {
        showView("homeView");
    });

    // --- PWA Install Button ---
    var deferredInstallPrompt = null;
    var installPwaBtn = document.getElementById("installPwaBtn");
    var installHelpModal = document.getElementById("installHelpModal");
    var installHelpBody = document.getElementById("installHelpBody");
    var closeInstallHelpBtn = document.getElementById("closeInstallHelpBtn");

    function isStandaloneMode() {
        var dm = window.matchMedia && window.matchMedia("(display-mode: standalone)").matches;
        return Boolean(dm || window.navigator.standalone === true);
    }

    function isIosDevice() {
        var ua = window.navigator.userAgent || "";
        var iOS = /iPad|iPhone|iPod/.test(ua);
        var iPadOs = window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1;
        return iOS || iPadOs;
    }

    function updateInstallButtonVisibility() {
        if (!installPwaBtn) return;
        if (isStandaloneMode()) {
            installPwaBtn.classList.add("hidden");
        } else {
            installPwaBtn.classList.remove("hidden");
        }
    }

    function openInstallHelpModal() {
        if (!installHelpModal || !installHelpBody) return;
        if (isIosDevice()) {
            installHelpBody.innerHTML =
                "<ol>" +
                "<li>Safari ekranının altındaki <strong>Paylaş (⬆️)</strong> simgesine dokun.</li>" +
                "<li>Açılan listede <strong>Ana Ekrana Ekle</strong> seçeneğini bul ve dokun.</li>" +
                "<li>Sağ üstteki <strong>Ekle</strong> butonuna bas.</li>" +
                "</ol>";
        } else {
            installHelpBody.innerHTML =
                "<ol>" +
                "<li>Tarayıcının sağ üstündeki menüye (<strong>⋮</strong>) dokun.</li>" +
                "<li><strong>Uygulamayı yükle</strong> veya <strong>Ana ekrana ekle</strong> seçeneğine dokun.</li>" +
                "<li>Açılan onay penceresinde <strong>Yükle</strong> butonuna bas.</li>" +
                "</ol>";
        }
        installHelpModal.classList.remove("hidden");
    }

    function closeInstallHelpModal() {
        if (installHelpModal) installHelpModal.classList.add("hidden");
    }

    window.addEventListener("beforeinstallprompt", function (e) {
        e.preventDefault();
        deferredInstallPrompt = e;
        updateInstallButtonVisibility();
    });

    window.addEventListener("appinstalled", function () {
        deferredInstallPrompt = null;
        if (installPwaBtn) installPwaBtn.classList.add("hidden");
        closeInstallHelpModal();
        showToast("Uygulama telefona yüklendi! 🎉");
    });

    if (installPwaBtn) {
        installPwaBtn.addEventListener("click", function () {
            if (deferredInstallPrompt) {
                deferredInstallPrompt.prompt();
                deferredInstallPrompt.userChoice.then(function (choice) {
                    if (choice && choice.outcome === "accepted") {
                        installPwaBtn.classList.add("hidden");
                        showToast("Uygulama yükleniyor...");
                    }
                    deferredInstallPrompt = null;
                }).catch(function () {
                    deferredInstallPrompt = null;
                });
            } else {
                openInstallHelpModal();
            }
        });
    }

    if (closeInstallHelpBtn) {
        closeInstallHelpBtn.addEventListener("click", closeInstallHelpModal);
    }
    if (installHelpModal) {
        installHelpModal.addEventListener("click", function (e) {
            if (e.target === installHelpModal) closeInstallHelpModal();
        });
    }

    // --- Init ---
    updateInstallButtonVisibility();
    syncControlButtons();
    loadPacks();

    var params = new URLSearchParams(window.location.search);
    var joinToken = params.get("join");
    if (joinToken) {
        if (window.history && window.history.replaceState) {
            window.history.replaceState({}, document.title, "/");
        }
        joinRoomByToken(joinToken);
    }
})();
