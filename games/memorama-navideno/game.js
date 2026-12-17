(() => {
  const CHRISTMAS_PAIRS = [
    { id: "tree", emoji: "🎄", label: "Árbol de Navidad" },
    { id: "santa", emoji: "🎅", label: "Santa Claus" },
    { id: "gift", emoji: "🎁", label: "Regalo" },
    { id: "snowman", emoji: "⛄", label: "Muñeco de nieve" },
    { id: "snowflake", emoji: "❄️", label: "Copo de nieve" },
    { id: "bell", emoji: "🔔", label: "Campana" },
    { id: "reindeer", emoji: "🦌", label: "Reno" },
    { id: "star", emoji: "⭐", label: "Estrella" }
  ];

  const boardEl = document.getElementById("board");
  const attemptsEl = document.getElementById("attempts");
  const pairsEl = document.getElementById("pairs");
  const restartBtn = document.getElementById("restart");
  const soundBtn = document.getElementById("sound");
  const winOverlay = document.getElementById("win-overlay");
  const winMessage = document.getElementById("win-message");
  const playAgainBtn = document.getElementById("play-again");

  let firstCard = null;
  let secondCard = null;
  let isLocked = false;
  let attempts = 0;
  let matchedPairs = 0;
  let mismatchTimer = null;
  let winTimer = null;
  let soundEnabled = true;
  let audioCtx = null;

  function playTone(freq, duration, delay = 0, type = "sine", volume = 0.08) {
    if (!soundEnabled) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }

    const startTime = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  function playFlipSound() {
    playTone(520, 0.08, 0, "triangle", 0.06);
  }

  function playMatchSound() {
    playTone(587.33, 0.14, 0, "sine", 0.08);
    playTone(880, 0.2, 0.09, "sine", 0.09);
  }

  function playMismatchSound() {
    playTone(280, 0.14, 0, "triangle", 0.05);
    playTone(220, 0.16, 0.08, "triangle", 0.04);
  }

  function playWinSound() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, index) => {
      playTone(freq, 0.24, index * 0.1, "sine", 0.09);
    });
  }

  function shuffle(items) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function updateScoreboard() {
    attemptsEl.textContent = String(attempts);
    pairsEl.textContent = `${matchedPairs} / ${CHRISTMAS_PAIRS.length}`;
  }

  function updateCardAria(cardEl, revealed) {
    const index = cardEl.dataset.index;
    const label = cardEl.dataset.label;
    cardEl.setAttribute(
      "aria-label",
      revealed ? `Carta ${index}: ${label}` : `Carta ${index}, boca abajo`
    );
  }

  function createCardElement(item, index) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "card";
    card.dataset.id = item.id;
    card.dataset.label = item.label;
    card.dataset.index = String(index + 1);
    card.setAttribute("role", "gridcell");
    updateCardAria(card, false);

    const back = document.createElement("span");
    back.className = "card-face card-back";
    back.setAttribute("aria-hidden", "true");
    back.textContent = "✦";

    const front = document.createElement("span");
    front.className = "card-face card-front";
    front.setAttribute("aria-hidden", "true");
    front.textContent = item.emoji;

    card.append(back, front);
    card.addEventListener("click", () => handleCardClick(card));
    return card;
  }

  function resetTurn() {
    firstCard = null;
    secondCard = null;
    isLocked = false;
  }

  function showWinMessage() {
    const unit = attempts === 1 ? "intento" : "intentos";
    winMessage.innerHTML = `Encontraste los ${CHRISTMAS_PAIRS.length} pares navideños en <strong>${attempts} ${unit}</strong>.`;
    winOverlay.hidden = false;
    playWinSound();
    playAgainBtn.focus();
  }

  function handleCardClick(card) {
    if (isLocked) return;
    if (card === firstCard) return;
    if (card.classList.contains("is-matched")) return;

    card.classList.add("is-flipped");
    updateCardAria(card, true);
    playFlipSound();

    if (!firstCard) {
      firstCard = card;
      return;
    }

    secondCard = card;
    attempts += 1;
    updateScoreboard();

    const isMatch = firstCard.dataset.id === secondCard.dataset.id;
    if (isMatch) {
      firstCard.classList.add("is-matched");
      secondCard.classList.add("is-matched");
      firstCard.disabled = true;
      secondCard.disabled = true;
      matchedPairs += 1;
      updateScoreboard();
      playMatchSound();
      resetTurn();

      if (matchedPairs === CHRISTMAS_PAIRS.length) {
        winTimer = setTimeout(showWinMessage, 320);
      }
      return;
    }

    isLocked = true;
    playMismatchSound();
    mismatchTimer = setTimeout(() => {
      mismatchTimer = null;
      firstCard.classList.remove("is-flipped");
      secondCard.classList.remove("is-flipped");
      updateCardAria(firstCard, false);
      updateCardAria(secondCard, false);
      resetTurn();
    }, 750);
  }

  function startGame() {
    if (mismatchTimer) {
      clearTimeout(mismatchTimer);
      mismatchTimer = null;
    }
    if (winTimer) {
      clearTimeout(winTimer);
      winTimer = null;
    }
    winOverlay.hidden = true;
    firstCard = null;
    secondCard = null;
    isLocked = false;
    attempts = 0;
    matchedPairs = 0;
    updateScoreboard();

    const deck = shuffle([...CHRISTMAS_PAIRS, ...CHRISTMAS_PAIRS]);
    boardEl.replaceChildren(...deck.map((item, index) => createCardElement(item, index)));
  }

  restartBtn.addEventListener("click", startGame);
  playAgainBtn.addEventListener("click", startGame);

  soundBtn.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    soundBtn.setAttribute("aria-pressed", String(soundEnabled));
    soundBtn.textContent = `Sonido: ${soundEnabled ? "sí" : "no"}`;
  });

  startGame();
})();
