import "./styles.css";

const sections = Array.from(document.querySelectorAll(".story-section"));
const revealItems = Array.from(document.querySelectorAll(".reveal"));
const parallaxLayers = Array.from(document.querySelectorAll(".parallax"));
const particleField = document.getElementById("particle-field");

const langToggle = document.getElementById("lang-toggle");
const musicToggle = document.getElementById("music-toggle");
const syncToggle = document.getElementById("sync-toggle");
const audio = document.getElementById("ambient-audio");

const state = {
  language: "ar",
  syncEnabled: false,
  transcript: { ar: [], fr: [] },
  activeCueIndex: -1,
  activeSectionId: "",
};

function mmssToSeconds(value) {
  const [mins, secs] = value.split(":").map(Number);
  return mins * 60 + secs;
}

function buildParticles(count = 28) {
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < count; i += 1) {
    const particle = document.createElement("span");
    particle.className = "particle";
    particle.style.left = `${Math.random() * 100}%`;
    particle.style.top = `${50 + Math.random() * 60}%`;
    particle.style.animationDuration = `${8 + Math.random() * 10}s`;
    particle.style.animationDelay = `${Math.random() * 6}s`;
    particle.style.opacity = `${0.45 + Math.random() * 0.35}`;
    fragment.appendChild(particle);
  }
  particleField.appendChild(fragment);
}

async function loadTranscript() {
  const response = await fetch("/transcript.json", { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Transcript request failed (${response.status})`);
  }
  const payload = await response.json();
  const normalize = (track) =>
    track.map((cue) => ({
      ...cue,
      seconds: typeof cue.seconds === "number" ? cue.seconds : mmssToSeconds(cue.time),
    }));

  state.transcript.ar = normalize(payload.tracks?.ar || []);
  state.transcript.fr = normalize(payload.tracks?.fr || []);
}

function setLanguage(language) {
  state.language = language;
  state.activeCueIndex = -1;
  const root = document.documentElement;
  root.dataset.language = language;
  root.lang = language === "ar" ? "ar" : "fr";
  root.dir = language === "ar" ? "rtl" : "ltr";

  langToggle.textContent = language === "ar" ? "FR" : "AR";
  langToggle.setAttribute(
    "aria-label",
    language === "ar" ? "Passer en français" : "التحويل إلى العربية",
  );

  updateCueFromTime(audio.currentTime);
}

function setActiveSection(sectionId) {
  if (!sectionId || state.activeSectionId === sectionId) return;
  state.activeSectionId = sectionId;

  for (const section of sections) {
    section.classList.toggle("is-current", section.id === sectionId);
  }
}

function findCueIndex(seconds) {
  const cues = state.transcript[state.language];
  if (!cues.length) return -1;

  for (let i = cues.length - 1; i >= 0; i -= 1) {
    if (seconds >= cues[i].seconds) return i;
  }
  return 0;
}

function updateCueFromTime(seconds) {
  const cueIndex = findCueIndex(seconds);
  if (cueIndex < 0 || cueIndex === state.activeCueIndex) return;

  // Cue index changes are the trigger for highlight + optional auto-scroll.
  state.activeCueIndex = cueIndex;
  const cue = state.transcript[state.language][cueIndex];
  setActiveSection(cue.section);

  if (!state.syncEnabled) return;
  const target = document.getElementById(cue.section);
  if (!target) return;
  target.scrollIntoView({ behavior: "smooth", block: "start" });
}

function updateMusicButton() {
  const active = !audio.paused;
  musicToggle.classList.toggle("is-active", active);
  musicToggle.textContent = active ? "Music On" : "Music Off";
}

function updateSyncButton() {
  syncToggle.classList.toggle("is-active", state.syncEnabled);
  syncToggle.textContent = state.syncEnabled ? "Sync On" : "Sync Off";
}

function setupParallax() {
  // rAF throttling keeps transforms smooth without flooding layout on scroll.
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(() => {
      const y = window.scrollY;
      for (const layer of parallaxLayers) {
        const depth = Number(layer.dataset.depth || 0);
        layer.style.transform = `translate3d(0, ${y * depth}px, 0)`;
      }
      ticking = false;
    });
  };

  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
}

function setupRevealObserver() {
  // Reveal content once it enters view to preserve the cinematic pacing.
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
        }
      }
    },
    { threshold: 0.2, rootMargin: "0px 0px -8% 0px" },
  );

  for (const item of revealItems) {
    observer.observe(item);
  }
}

function setupSectionObserver() {
  // In manual mode, section focus follows viewport instead of audio time.
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && !state.syncEnabled) {
          setActiveSection(entry.target.id);
        }
      }
    },
    { threshold: 0.6 },
  );

  for (const section of sections) {
    observer.observe(section);
  }
}

function setupControls() {
  langToggle.addEventListener("click", () => {
    setLanguage(state.language === "ar" ? "fr" : "ar");
  });

  musicToggle.addEventListener("click", async () => {
    if (audio.paused) {
      try {
        await audio.play();
      } catch (error) {
        musicToggle.textContent = "Music Blocked";
        return;
      }
    } else {
      audio.pause();
    }
    updateMusicButton();
  });

  syncToggle.addEventListener("click", () => {
    state.syncEnabled = !state.syncEnabled;
    updateSyncButton();
    if (state.syncEnabled) {
      state.activeCueIndex = -1;
      updateCueFromTime(audio.currentTime);
    }
  });

  audio.addEventListener("timeupdate", () => {
    updateCueFromTime(audio.currentTime);
  });

  audio.addEventListener("play", updateMusicButton);
  audio.addEventListener("pause", updateMusicButton);

  audio.addEventListener("error", () => {
    musicToggle.textContent = "Music Unavailable";
    musicToggle.disabled = true;
  });
}

async function init() {
  buildParticles();
  setupParallax();
  setupRevealObserver();
  setupSectionObserver();
  setupControls();
  updateMusicButton();
  updateSyncButton();

  try {
    await loadTranscript();
  } catch (error) {
    syncToggle.disabled = true;
    syncToggle.textContent = "Sync Missing";
  }

  setLanguage("ar");
  setActiveSection("intro");
}

init();
