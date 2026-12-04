const GITHUB_OWNER = "code9xrs-hub";
const GITHUB_REPO = "CineDheu";
const REPO_API = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}`;
const LATEST_RELEASE_API = `${REPO_API}/releases/latest`;
const SHIELDS_STARS_API = `https://img.shields.io/github/stars/${GITHUB_OWNER}/${GITHUB_REPO}.json`;
const FALLBACK_DOWNLOAD_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest/download/app-release.apk`;
const FALLBACK_SHA256 = "5aaa71c1755c08bdacdb3e26e5c0cba61062cb2ddfbd7dbed68b6cf3df4e7956";
const RELEASE_CACHE_KEY = "cinedheu_release_cache_v1";
const STARS_CACHE_KEY = "cinedheu_stars_cache_v1";

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return "~4.59 MB";
  const mb = bytes / (1024 * 1024);
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(2)} MB`;
}

function formatDate(isoString) {
  if (!isoString) return "Released Dec 4, 2026";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "Released Dec 4, 2026";
  return `Released ${date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  })}`;
}

function setDownloadHref(url) {
  ["nav-download-btn", "hero-download-btn", "panel-download-btn"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.setAttribute("href", url);
  });
}

function applyReleaseData(data) {
  if (!data) return;
  const tag = data.tag || "v1.0.6";
  const formattedSize = data.formattedSize || "~4.60 MB";
  setDownloadHref(data.downloadUrl || FALLBACK_DOWNLOAD_URL);

  window.__cinedheuLatestTag = tag;
  window.__cinedheuLatestSize = formattedSize;

  if (typeof window.__cinedheuReapplyLanguage === "function") {
    window.__cinedheuReapplyLanguage();
  } else {
    const versionPill = document.getElementById("hero-version-pill");
    if (versionPill) versionPill.textContent = `Latest ${tag} • Android 8.0+`;
  }

  const metaVersion = document.getElementById("meta-version");
  if (metaVersion) metaVersion.textContent = tag;

  const metaSize = document.getElementById("meta-size");
  if (metaSize) metaSize.textContent = formattedSize;

  const matrixSummary = document.getElementById("matrix-apk-summary");
  if (matrixSummary) matrixSummary.textContent = `${tag} — ${formattedSize}`;
  const matrixCdVer = document.getElementById("matrix-cd-version");
  if (matrixCdVer) matrixCdVer.textContent = `${tag} — ${formattedSize}`;

  const releaseTitle = document.getElementById("release-title");
  if (releaseTitle) releaseTitle.textContent = data.name || `CineDheu ${tag}`;

  const releaseDate = document.getElementById("release-date");
  if (releaseDate && data.dateText) releaseDate.textContent = data.dateText;

  const notesList = document.getElementById("release-notes");
  if (notesList && Array.isArray(data.noteLines) && data.noteLines.length > 0) {
    notesList.innerHTML = "";
    data.noteLines.slice(0, 6).forEach((line) => {
      const li = document.createElement("li");
      li.textContent = line;
      notesList.appendChild(li);
    });
  }

  const shaEl = document.getElementById("release-sha");
  if (shaEl) {
    shaEl.textContent = data.sha256 || (tag === "v1.0.6" ? FALLBACK_SHA256 : "See app-release.apk.sha256 on GitHub Releases");
  }
}

async function loadLatestRelease() {
  try {
    const cached = JSON.parse(localStorage.getItem(RELEASE_CACHE_KEY) || "null");
    if (cached) applyReleaseData(cached);
  } catch (_) {
    // Ignore storage read errors
  }

  try {
    const res = await fetch(LATEST_RELEASE_API, {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const release = await res.json();

    const tag = release.tag_name || "v1.0.6";
    const assets = Array.isArray(release.assets) ? release.assets : [];
    const apkAsset =
      assets.find((a) => a.name === "app-release.apk") ||
      assets.find((a) => a.name && a.name.endsWith(".apk"));

    const formattedSize = apkAsset?.size ? formatBytes(apkAsset.size) : "~4.60 MB";
    let noteLines = [];
    if (release.body) {
      noteLines = release.body
        .split(/\r?\n/)
        .map((line) => line.replace(/^[-*]\s*/, "").replace(/\*\*/g, "").trim())
        .filter((line) => line.length > 0 && !line.startsWith("#"));
    }

    if (noteLines.length === 0) {
      const jsonAsset = assets.find((a) => a.name === "release.json");
      if (jsonAsset?.browser_download_url) {
        try {
          const rjRes = await fetch(jsonAsset.browser_download_url, { cache: "no-store" });
          if (rjRes.ok) {
            const rj = await rjRes.json();
            if (Array.isArray(rj.releaseNotes)) {
              noteLines = rj.releaseNotes.map((n) => String(n).trim()).filter(Boolean);
            }
          }
        } catch (_) {
          // Keep static fallback notes
        }
      }
    }

    const digest = apkAsset?.digest?.replace(/^sha256:/i, "") || (tag === "v1.0.6" ? FALLBACK_SHA256 : "");
    const payload = {
      tag,
      name: release.name || `CineDheu ${tag}`,
      dateText: formatDate(release.published_at),
      formattedSize,
      downloadUrl: apkAsset?.browser_download_url || FALLBACK_DOWNLOAD_URL,
      noteLines,
      sha256: digest,
    };

    applyReleaseData(payload);
    try {
      localStorage.setItem(RELEASE_CACHE_KEY, JSON.stringify(payload));
    } catch (_) {
      // Ignore storage write errors
    }
  } catch (_) {
    setDownloadHref(FALLBACK_DOWNLOAD_URL);
    const shaEl = document.getElementById("release-sha");
    if (shaEl && (!shaEl.textContent || shaEl.textContent.includes("Fetching"))) {
      shaEl.textContent = FALLBACK_SHA256;
    }
  }
}

function formatStarDisplay(count) {
  if (typeof count !== "number" || Number.isNaN(count)) return "★ GitHub";
  return count >= 1000
    ? `★ ${(count / 1000).toFixed(1).replace(/\.0$/, "")}k`
    : `★ ${count.toLocaleString()}`;
}

async function loadRepoStats() {
  const starsEl = document.getElementById("meta-stars");
  if (!starsEl) return;

  try {
    const cachedStars = localStorage.getItem(STARS_CACHE_KEY);
    if (cachedStars) starsEl.textContent = cachedStars;
  } catch (_) {
    // Ignore storage read errors
  }

  try {
    const res = await fetch(REPO_API, {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store",
    });
    if (res.ok) {
      const repo = await res.json();
      if (typeof repo.stargazers_count === "number") {
        const display = formatStarDisplay(repo.stargazers_count);
        starsEl.textContent = display;
        try { localStorage.setItem(STARS_CACHE_KEY, display); } catch (_) {}
        return;
      }
    }
  } catch (_) {
    // Fall through to shields.io
  }

  try {
    const shieldRes = await fetch(SHIELDS_STARS_API, { cache: "no-store" });
    if (shieldRes.ok) {
      const shield = await shieldRes.json();
      const rawVal = String(shield.value || shield.message || "").trim();
      if (rawVal) {
        const num = Number(rawVal.replace(/,/g, ""));
        const display = Number.isFinite(num) ? formatStarDisplay(num) : `★ ${rawVal}`;
        starsEl.textContent = display;
        try { localStorage.setItem(STARS_CACHE_KEY, display); } catch (_) {}
        return;
      }
    }
  } catch (_) {
    // Keep cached or fallback
  }

  if (!starsEl.textContent || starsEl.textContent === "★ —") {
    starsEl.textContent = "★ GitHub";
  }
}

function initToggles() {
  document.querySelectorAll(".preview-toggle__btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-preview-target");
      document.querySelectorAll(".preview-toggle__btn").forEach((b) => {
        const active = b === btn;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-selected", active ? "true" : "false");
      });
      document.querySelectorAll("[data-preview-panel]").forEach((panel) => {
        const show = panel.getAttribute("data-preview-panel") === target;
        panel.hidden = !show;
        panel.style.display = show ? "flex" : "none";
      });
    });
  });

  document.querySelectorAll(".qr-toggle__btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-qr-target");
      document.querySelectorAll(".qr-toggle__btn").forEach((b) => {
        const active = b === btn;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-selected", active ? "true" : "false");
      });
      document.querySelectorAll("[data-qr-panel]").forEach((panel) => {
        const show = panel.getAttribute("data-qr-panel") === target;
        panel.hidden = !show;
        panel.style.display = show ? "flex" : "none";
      });
    });
  });

  document.getElementById("copy-sha-btn")?.addEventListener("click", async (event) => {
    const shaText = document.getElementById("release-sha")?.textContent?.trim();
    if (!shaText) return;
    try {
      await navigator.clipboard.writeText(shaText);
      const btn = event.currentTarget;
      const t = window.__cinedheuGetDict ? window.__cinedheuGetDict() : null;
      btn.textContent = t?.rel_copied || "Copied";
      setTimeout(() => {
        btn.textContent = t?.rel_copy || "Copy";
      }, 1800);
    } catch (_) {
      // Clipboard blocked
    }
  });
}

function initSpotlightHover() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.querySelectorAll(".glass-card").forEach((card) => {
    card.addEventListener("pointermove", (e) => {
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - rect.left}px`);
      card.style.setProperty("--my", `${e.clientY - rect.top}px`);
    });
  });
}

function init3DSpatialTilt() {
  const stage = document.getElementById("hero-3d-stage");
  const rig = document.getElementById("hero-3d-rig");
  if (!stage || !rig) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  stage.addEventListener("pointermove", (e) => {
    const rect = stage.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    const ry = -10 + nx * 16;
    const rx = 5 - ny * 12;
    rig.style.transform = `rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg)`;
  });

  stage.addEventListener("pointerleave", () => {
    rig.style.transform = "rotateY(-10deg) rotateX(5deg)";
  });
}

function initMotionSystem() {
  if (typeof window.gsap === "undefined") return;
  const gsap = window.gsap;
  if (typeof window.ScrollTrigger !== "undefined") {
    gsap.registerPlugin(window.ScrollTrigger);
  }

  const mm = gsap.matchMedia();
  mm.add("(prefers-reduced-motion: no-preference)", () => {
    // Above-the-fold Hero Entrance
    gsap.from(".hero-anim", {
      x: -60,
      opacity: 0,
      filter: "blur(8px)",
      duration: 0.78,
      stagger: 0.1,
      ease: "power3.out",
      clearProps: "filter,transform",
    });

    gsap.from("#hero-3d-rig", {
      x: 80,
      scale: 0.92,
      opacity: 0,
      duration: 0.9,
      ease: "power3.out",
      clearProps: "opacity",
    });

    // Scroll-linked subtle 3D stage float
    if (typeof window.ScrollTrigger !== "undefined") {
      gsap.to("#hero-3d-stage", {
        y: -26,
        ease: "none",
        scrollTrigger: {
          trigger: ".hero",
          start: "top top",
          end: "bottom top",
          scrub: 0.8,
        },
      });

      document.querySelectorAll(".float-badge[data-parallax]").forEach((badge) => {
        const speed = parseFloat(badge.getAttribute("data-parallax") || "0.35");
        gsap.to(badge, {
          y: -50 * speed,
          ease: "none",
          scrollTrigger: {
            trigger: ".hero",
            start: "top top",
            end: "bottom top",
            scrub: true,
          },
        });
      });

      // Scroll-triggered Left / Right / Up Reveals
      document.querySelectorAll("[data-reveal]").forEach((el, idx) => {
        const dir = el.getAttribute("data-reveal");
        const fromVars = {
          opacity: 0,
          duration: 0.72,
          delay: (idx % 3) * 0.06,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: el,
            start: "top 82%",
            once: true,
          },
        };
        if (dir === "left") fromVars.x = -56;
        else if (dir === "right") fromVars.x = 56;
        else fromVars.y = 36;
        gsap.from(el, fromVars);
      });

      document.querySelectorAll(".reveal-up").forEach((el) => {
        gsap.from(el, {
          y: 30,
          opacity: 0,
          duration: 0.7,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: el,
            start: "top 82%",
            once: true,
          },
        });
      });
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initToggles();
  initSpotlightHover();
  init3DSpatialTilt();
  initMotionSystem();
  loadLatestRelease();
  loadRepoStats();
  setInterval(loadLatestRelease, 60000);
  setInterval(loadRepoStats, 60000);
});
