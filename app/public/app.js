(() => {
  "use strict";

  const FRAME_COUNT = 150;
  const PRODUCT_HANDLE_URL = "https://cncsit.co.uk/products/midnight-serenade-gown";
  const PRODUCT_DATA_URL = `${PRODUCT_HANDLE_URL}.js`;
  const isDebug = location.hostname === "localhost" || location.hostname === "127.0.0.1" || new URLSearchParams(location.search).has("debug");
  const mobileMedia = window.matchMedia("(max-width: 767px)");
  const reducedMotionMedia = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointerMedia = window.matchMedia("(pointer: fine)");
  const scrubEnabled = !mobileMedia.matches && !reducedMotionMedia.matches;

  const loader = document.querySelector("#loader");
  const loaderBar = document.querySelector("#loader-bar");
  const loaderCount = document.querySelector("#loader-count");
  const diagnostics = document.querySelector("#diagnostics");
  const siteHeader = document.querySelector("#site-header");
  const mobileBag = document.querySelector("[data-mobile-bag]");

  const debugState = {
    loaded: 0,
    total: scrubEnabled ? FRAME_COUNT * 3 : 4,
    missing: [],
    frame: 0,
    canvas: "pending",
    chapter: "loader"
  };

  const variants = new Map([
    ["S", { id: 43557759910084, available: true, price: 3999 }],
    ["M", { id: 43557759877316, available: true, price: 3999 }],
    ["L", { id: 43557759844548, available: true, price: 3999 }]
  ]);

  let selectedSize = "S";
  let selectedVariant = variants.get(selectedSize);
  let lenis = null;
  let renderQueued = false;
  let resizeTimer = 0;

  const padFrame = (frame) => String(frame).padStart(4, "0");
  const framePaths = {
    entrance: Array.from({ length: FRAME_COUNT }, (_, index) => `frames/entrance/frame_${padFrame(index + 1)}.jpg`),
    serenade: Array.from({ length: FRAME_COUNT }, (_, index) => `frames/serenade/frame_${padFrame(index + 1)}.jpg`),
    details: Array.from({ length: FRAME_COUNT }, (_, index) => `frames/details/frame_${padFrame(index + 1)}.jpg`)
  };

  const frameImages = {
    entrance: new Array(FRAME_COUNT),
    serenade: new Array(FRAME_COUNT),
    details: new Array(FRAME_COUNT)
  };

  const chapters = [
    { name: "entrance", source: "entrance", reverse: false, section: document.querySelector('[data-sequence="entrance"]'), canvas: document.querySelector('[data-canvas="entrance"]'), requested: 0, displayed: -1 },
    { name: "serenade", source: "serenade", reverse: false, section: document.querySelector('[data-sequence="serenade"]'), canvas: document.querySelector('[data-canvas="serenade"]'), requested: 0, displayed: -1 },
    { name: "return", source: "serenade", reverse: true, section: document.querySelector('[data-sequence="return"]'), canvas: document.querySelector('[data-canvas="return"]'), requested: FRAME_COUNT - 1, displayed: -1 },
    { name: "details", source: "details", reverse: false, section: document.querySelector('[data-sequence="details"]'), canvas: document.querySelector('[data-canvas="details"]'), requested: 0, displayed: -1 }
  ];

  const updateLoader = () => {
    const percentage = Math.round((debugState.loaded / Math.max(debugState.total, 1)) * 100);
    loaderBar.style.width = `${percentage}%`;
    loaderCount.textContent = `${percentage}%`;
    loader.setAttribute("aria-label", `Loading product experience, ${percentage} percent`);
    renderDiagnostics();
  };

  const renderDiagnostics = () => {
    if (!isDebug || !diagnostics) return;
    diagnostics.hidden = false;
    diagnostics.textContent = [
      `frames ${debugState.loaded}/${debugState.total}`,
      `missing ${debugState.missing.length}`,
      `frame ${debugState.frame + 1}/${FRAME_COUNT}`,
      `canvas ${debugState.canvas}`,
      `chapter ${debugState.chapter}`
    ].join("\n");
  };

  const loadImage = (path) => new Promise((resolve) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = async () => {
      try {
        if (image.decode) await image.decode();
      } catch {
        // The loaded image can still be painted when decode is unsupported.
      }
      resolve(image);
    };
    image.onerror = () => resolve(null);
    image.src = path;
  });

  const loadSequence = async (name, concurrency = 18) => {
    let cursor = 0;
    const workers = Array.from({ length: concurrency }, async () => {
      while (cursor < FRAME_COUNT) {
        const index = cursor;
        cursor += 1;
        const path = framePaths[name][index];
        const image = await loadImage(path);
        frameImages[name][index] = image;
        if (!image) debugState.missing.push(path);
        debugState.loaded += 1;
        updateLoader();
      }
    });
    await Promise.all(workers);
  };

  const preloadFallbackMedia = async () => {
    const poster = await loadImage("assets/generated/midnight-anchor.jpg");
    debugState.loaded += 1;
    if (!poster) debugState.missing.push("assets/generated/midnight-anchor.jpg");
    updateLoader();

    const videos = Array.from(document.querySelectorAll(".sequence__video")).slice(0, 3);
    await Promise.all(videos.map((video) => new Promise((resolve) => {
      let settled = false;
      const finish = (missing = false) => {
        if (settled) return;
        settled = true;
        if (missing) debugState.missing.push(video.querySelector("source")?.src || "video");
        debugState.loaded += 1;
        updateLoader();
        resolve();
      };
      video.addEventListener("loadedmetadata", () => finish(false), { once: true });
      video.addEventListener("error", () => finish(true), { once: true });
      window.setTimeout(() => finish(video.readyState === 0), 5000);
      video.load();
    })));
  };

  const nearestFrame = (frames, requested) => {
    if (frames[requested]) return frames[requested];
    for (let offset = 1; offset < FRAME_COUNT; offset += 1) {
      const before = requested - offset;
      const after = requested + offset;
      if (before >= 0 && frames[before]) return frames[before];
      if (after < FRAME_COUNT && frames[after]) return frames[after];
    }
    return null;
  };

  const sizeCanvas = (chapter) => {
    const canvas = chapter.canvas;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      chapter.displayed = -1;
    }
    debugState.canvas = `${width}×${height} @${dpr}`;
  };

  const paintChapter = (chapter) => {
    const canvas = chapter.canvas;
    if (!canvas || chapter.displayed === chapter.requested) return;
    const image = nearestFrame(frameImages[chapter.source], chapter.requested);
    if (!image) return;
    const context = canvas.getContext("2d", { alpha: false, desynchronized: true });
    if (!context) return;

    const canvasRatio = canvas.width / canvas.height;
    const imageRatio = image.naturalWidth / image.naturalHeight;
    let sourceX = 0;
    let sourceY = 0;
    let sourceWidth = image.naturalWidth;
    let sourceHeight = image.naturalHeight;

    if (imageRatio > canvasRatio) {
      sourceWidth = image.naturalHeight * canvasRatio;
      sourceX = (image.naturalWidth - sourceWidth) / 2;
    } else {
      sourceHeight = image.naturalWidth / canvasRatio;
      sourceY = (image.naturalHeight - sourceHeight) / 2;
    }

    context.fillStyle = "#050505";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height);
    chapter.displayed = chapter.requested;
    debugState.frame = chapter.requested;
    renderDiagnostics();
  };

  const renderChapters = () => {
    renderQueued = false;
    chapters.forEach(paintChapter);
  };

  const requestRender = () => {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(renderChapters);
  };

  const setChapterProgress = (chapter, progress) => {
    const clamped = Math.min(1, Math.max(0, progress));
    const naturalIndex = Math.round(clamped * (FRAME_COUNT - 1));
    chapter.requested = chapter.reverse ? FRAME_COUNT - 1 - naturalIndex : naturalIndex;
    debugState.chapter = chapter.name;
    requestRender();

    if (chapter.name === "serenade") updateCallouts(clamped);
    if (chapter.name === "details") updateDetailLabels(clamped);
  };

  const fadeWindow = (progress, start, end) => {
    const fade = Math.min(0.045, (end - start) / 3);
    if (progress <= start || progress >= end) return 0;
    if (progress < start + fade) return (progress - start) / fade;
    if (progress > end - fade) return (end - progress) / fade;
    return 1;
  };

  const updateCallouts = (progress) => {
    document.querySelectorAll("[data-callout-start]").forEach((callout) => {
      const opacity = fadeWindow(progress, Number(callout.dataset.calloutStart), Number(callout.dataset.calloutEnd));
      callout.style.opacity = String(opacity);
      callout.style.transform = `translateY(${(1 - opacity) * 10}px)`;
    });
  };

  const updateDetailLabels = (progress) => {
    document.querySelectorAll("[data-detail-start]").forEach((label) => {
      const opacity = fadeWindow(progress, Number(label.dataset.detailStart), Number(label.dataset.detailEnd));
      label.style.opacity = String(opacity);
      label.style.transform = `translateY(calc(-50% + ${(1 - opacity) * 18}px))`;
    });
  };

  const initSequences = () => {
    if (!scrubEnabled || !window.gsap || !window.ScrollTrigger) return;
    window.gsap.registerPlugin(window.ScrollTrigger);
    chapters.forEach((chapter) => {
      sizeCanvas(chapter);
      setChapterProgress(chapter, 0);
      window.ScrollTrigger.create({
        trigger: chapter.section,
        start: "top top",
        end: "bottom bottom",
        scrub: true,
        invalidateOnRefresh: true,
        onEnter: () => { debugState.chapter = chapter.name; },
        onEnterBack: () => { debugState.chapter = chapter.name; },
        onUpdate: (self) => setChapterProgress(chapter, self.progress)
      });
    });

    window.gsap.to(".hero-copy h1", {
      yPercent: -12,
      letterSpacing: "0.015em",
      opacity: 0.18,
      ease: "none",
      scrollTrigger: { trigger: "#entrance", start: "top top", end: "bottom bottom", scrub: true }
    });
    window.gsap.to(".hero-copy__line, .hero-copy__overline, .scroll-cue", {
      y: -36,
      opacity: 0,
      ease: "none",
      scrollTrigger: { trigger: "#entrance", start: "top top", end: "35% top", scrub: true }
    });

    document.querySelectorAll(".manifesto__lines p").forEach((line, index) => {
      window.gsap.to(line, {
        color: "#eeece7",
        y: 0,
        ease: "none",
        scrollTrigger: {
          trigger: line,
          start: `${40 + index * 5}% 78%`,
          end: `${65 + index * 5}% 48%`,
          scrub: true
        }
      });
    });

    window.gsap.to(".return-copy p", {
      opacity: 1,
      y: 0,
      stagger: 0.12,
      ease: "power3.out",
      scrollTrigger: { trigger: "#return", start: "35% top", end: "70% top", scrub: true }
    });

    document.querySelectorAll(".reveal-image").forEach((figure) => {
      window.gsap.to(figure, {
        clipPath: "inset(0 0 0% 0)",
        ease: "power3.out",
        scrollTrigger: { trigger: figure, start: "top 88%", end: "top 58%", scrub: 0.5 }
      });
    });

    window.ScrollTrigger.create({
      trigger: "#manifesto",
      start: "top 72px",
      onEnter: () => siteHeader.classList.add("is-scrolled"),
      onLeaveBack: () => siteHeader.classList.remove("is-scrolled")
    });

    window.ScrollTrigger.create({
      trigger: "#product",
      start: "top 80%",
      endTrigger: "#own",
      end: "bottom top",
      onEnter: () => mobileBag?.classList.add("is-visible"),
      onLeaveBack: () => mobileBag?.classList.remove("is-visible"),
      onLeave: () => mobileBag?.classList.remove("is-visible"),
      onEnterBack: () => mobileBag?.classList.add("is-visible")
    });
  };

  const initLenis = () => {
    if (!scrubEnabled || !window.Lenis || !window.gsap) return;
    lenis = new window.Lenis({
      duration: 1.05,
      smoothWheel: true,
      wheelMultiplier: 0.92,
      touchMultiplier: 1
    });
    lenis.on("scroll", () => window.ScrollTrigger?.update());
    window.gsap.ticker.add((time) => lenis.raf(time * 1000));
    window.gsap.ticker.lagSmoothing(0);
  };

  const initFallbackVideos = () => {
    if (scrubEnabled) return;
    document.querySelectorAll(".sequence__video").forEach((video) => {
      const play = video.play();
      if (play && typeof play.catch === "function") play.catch(() => video.pause());
    });
    siteHeader.classList.add("is-scrolled");
    document.querySelectorAll(".manifesto__lines p").forEach((line) => { line.style.color = "#eeece7"; });
    document.querySelectorAll(".reveal-image").forEach((figure) => { figure.style.clipPath = "none"; });
  };

  const initMagneticButtons = () => {
    if (!finePointerMedia.matches || reducedMotionMedia.matches) return;
    document.querySelectorAll(".magnetic").forEach((button) => {
      let pointerX = 0;
      let pointerY = 0;
      let queued = false;
      const render = () => {
        queued = false;
        const rect = button.getBoundingClientRect();
        const x = Math.max(-6, Math.min(6, (pointerX - rect.left - rect.width / 2) * 0.08));
        const y = Math.max(-6, Math.min(6, (pointerY - rect.top - rect.height / 2) * 0.08));
        button.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      };
      button.addEventListener("pointermove", (event) => {
        pointerX = event.clientX;
        pointerY = event.clientY;
        if (!queued) {
          queued = true;
          requestAnimationFrame(render);
        }
      });
      button.addEventListener("pointerleave", () => { button.style.transform = "translate3d(0, 0, 0)"; });
    });
  };

  const initCustomCursor = () => {
    if (!finePointerMedia.matches || reducedMotionMedia.matches) return;
    const cursor = document.createElement("span");
    cursor.className = "cursor-dot";
    cursor.setAttribute("aria-hidden", "true");
    document.body.append(cursor);
    document.body.classList.add("has-custom-cursor");
    let x = -20;
    let y = -20;
    let queued = false;
    document.addEventListener("pointermove", (event) => {
      x = event.clientX;
      y = event.clientY;
      if (!queued) {
        queued = true;
        requestAnimationFrame(() => {
          queued = false;
          cursor.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        });
      }
    }, { passive: true });
    document.querySelectorAll("a, button, .lookbook figure").forEach((element) => {
      element.addEventListener("pointerenter", () => cursor.classList.add("is-hovering"));
      element.addEventListener("pointerleave", () => cursor.classList.remove("is-hovering"));
    });
  };

  const formatPrice = (pence) => new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(pence / 100);

  const updatePurchaseUI = () => {
    selectedVariant = variants.get(selectedSize);
    document.querySelectorAll("[data-size]").forEach((button) => {
      const isSelected = button.dataset.size === selectedSize;
      const variant = variants.get(button.dataset.size);
      button.setAttribute("aria-pressed", String(isSelected));
      button.disabled = !variant?.available;
      button.setAttribute("aria-label", `${button.dataset.size}${variant?.available ? "" : ", unavailable"}`);
    });
    document.querySelectorAll("[data-view-product]").forEach((link) => {
      link.href = `${PRODUCT_HANDLE_URL}?variant=${selectedVariant?.id || ""}`;
    });
    document.querySelectorAll("[data-add-to-bag]").forEach((button) => {
      button.disabled = !selectedVariant?.available;
    });
    document.querySelectorAll("[data-mobile-size]").forEach((element) => {
      element.textContent = `Size ${selectedSize} · ${formatPrice(selectedVariant?.price || 3999)}`;
    });
    document.querySelectorAll("[data-purchase-status]").forEach((element) => { element.textContent = ""; });
  };

  const setPurchaseStatus = (message) => {
    document.querySelectorAll("[data-purchase-status]").forEach((element) => { element.textContent = message; });
  };

  const addToBag = async (button) => {
    if (!selectedVariant?.available) {
      setPurchaseStatus("Select an available size.");
      return;
    }

    if (!location.hostname.endsWith("cncsit.co.uk")) {
      window.location.assign(`${PRODUCT_HANDLE_URL}?variant=${selectedVariant.id}`);
      return;
    }

    const originalLabel = button.textContent;
    button.disabled = true;
    button.textContent = "Adding";
    setPurchaseStatus("Adding the selected size to your bag.");
    try {
      const response = await fetch("/cart/add.js", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ id: selectedVariant.id, quantity: 1 })
      });
      if (!response.ok) throw new Error("Cart request failed");
      setPurchaseStatus(`Size ${selectedSize} was added to your CNCSIT bag.`);
      button.textContent = "Added";
    } catch {
      setPurchaseStatus("The cart could not be updated. Opening the official product page.");
      window.location.assign(`${PRODUCT_HANDLE_URL}?variant=${selectedVariant.id}`);
    } finally {
      window.setTimeout(() => {
        button.disabled = !selectedVariant?.available;
        button.textContent = originalLabel;
      }, 1400);
    }
  };

  const initPurchaseForms = () => {
    document.querySelectorAll("[data-size]").forEach((button) => {
      button.addEventListener("click", () => {
        selectedSize = button.dataset.size;
        updatePurchaseUI();
      });
    });
    document.querySelectorAll("[data-purchase-form]").forEach((form) => {
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        addToBag(form.querySelector("[data-add-to-bag]"));
      });
    });
    document.querySelector("[data-mobile-add]")?.addEventListener("click", () => {
      document.querySelector("[data-purchase-form]")?.requestSubmit();
    });
    updatePurchaseUI();
  };

  const refreshProductData = async () => {
    try {
      const response = await fetch(PRODUCT_DATA_URL, { headers: { "Accept": "application/json" } });
      if (!response.ok) return;
      const product = await response.json();
      if (typeof product.price === "number") {
        document.querySelectorAll("[data-price]").forEach((element) => { element.textContent = formatPrice(product.price); });
      }
      product.variants?.forEach((variant) => {
        const size = variant.option2;
        if (!variants.has(size)) return;
        variants.set(size, { id: variant.id, available: Boolean(variant.available), price: variant.price });
      });
      updatePurchaseUI();
    } catch {
      // Verified server-side fallback data remains active when cross-origin refresh is unavailable.
    }
  };

  const finishLoading = async () => {
    chapters.forEach(sizeCanvas);
    requestRender();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    loaderBar.style.width = "100%";
    loaderCount.textContent = "100%";
    loader.classList.add("is-complete");
    document.body.classList.remove("is-loading");
    initSequences();
    initLenis();
    initFallbackVideos();
    initMagneticButtons();
    initCustomCursor();
    window.ScrollTrigger?.refresh();
    renderDiagnostics();
  };

  const boot = async () => {
    initPurchaseForms();
    refreshProductData();
    if (scrubEnabled) {
      await loadSequence("entrance");
      await Promise.all([loadSequence("serenade"), loadSequence("details")]);
    } else {
      await preloadFallbackMedia();
    }
    await finishLoading();
  };

  window.addEventListener("resize", () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      chapters.forEach(sizeCanvas);
      requestRender();
      window.ScrollTrigger?.refresh();
    }, 180);
  }, { passive: true });

  boot();
})();
