(function () {
  // Guard against the script being included more than once
  if (window.__lightboxInit) return;
  window.__lightboxInit = true;

  document.addEventListener("DOMContentLoaded", function () {
    // Gallery images navigate within their own gallery; other content images
    // (posts, book reviews) form one group.
    const groups = new Map();
    document.querySelectorAll(".content__body img, article img").forEach(function (img) {
      if (img.closest(".aside, .page__aside") || img.hasAttribute("data-no-lightbox")) return;
      const grid = img.closest(".art-grid");
      const key = grid || document;
      if (!groups.has(key)) groups.set(key, []);
      const list = groups.get(key);
      if (list.includes(img)) return;
      list.push(img);
    });
    if (groups.size === 0) return;

    // Build the overlay once
    const overlay = document.createElement("div");
    overlay.className = "lightbox-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Image viewer");
    overlay.innerHTML =
      '<div class="lightbox-inner">' +
      '<img class="lightbox-img" alt="">' +
      '<div class="lightbox-desc"></div>' +
      "</div>" +
      '<span class="lightbox-counter" aria-live="polite"></span>' +
      '<button type="button" class="lightbox-prev" aria-label="Previous image">←</button>' +
      '<button type="button" class="lightbox-next" aria-label="Next image">→</button>' +
      '<button type="button" class="lightbox-close" aria-label="Close image viewer">×</button>';
    document.body.appendChild(overlay);

    const lbImg = overlay.querySelector(".lightbox-img");
    const lbDesc = overlay.querySelector(".lightbox-desc");
    const counter = overlay.querySelector(".lightbox-counter");
    const prevBtn = overlay.querySelector(".lightbox-prev");
    const nextBtn = overlay.querySelector(".lightbox-next");
    const closeBtn = overlay.querySelector(".lightbox-close");

    let current = [];
    let index = -1;
    let lastFocused = null;

    function isOpen() {
      return overlay.classList.contains("active");
    }

    function render() {
      const img = current[index];
      lbImg.src = img.currentSrc || img.src;
      lbImg.alt = img.alt || "";

      const tile = img.closest(".art-tile");
      const sourceEl = tile && tile.querySelector(".art-desc-source");
      const descRaw = sourceEl ? (sourceEl.textContent || "").trim() : "";
      if (descRaw) {
        lbDesc.innerHTML = renderMarkdown(descRaw);
        lbDesc.hidden = false;
      } else if (tile) {
        lbDesc.textContent = "Artwork by Tedsig42";
        lbDesc.hidden = false;
      } else {
        lbDesc.textContent = "";
        lbDesc.hidden = true;
      }
      lbDesc.scrollTop = 0;
      counter.textContent = index + 1 + " / " + current.length;
      overlay.classList.toggle("single", current.length < 2);

      // Preload neighbours so prev/next feels instant
      [index - 1, index + 1].forEach(function (i) {
        const n = current[(i + current.length) % current.length];
        if (n) new Image().src = n.currentSrc || n.src;
      });
    }

    function open(list, i) {
      current = list;
      index = i;
      lastFocused = document.activeElement;
      render();
      overlay.classList.add("active");
      document.documentElement.classList.add("lightbox-open");
      closeBtn.focus({ preventScroll: true });
    }

    function close() {
      if (!isOpen()) return;
      overlay.classList.remove("active");
      document.documentElement.classList.remove("lightbox-open");
      lbImg.removeAttribute("src");
      if (lastFocused && lastFocused.focus) lastFocused.focus({ preventScroll: true });
    }

    function step(delta) {
      if (current.length < 2) return;
      index = (index + delta + current.length) % current.length;
      render();
    }

    // Wire up thumbnails (click + keyboard)
    groups.forEach(function (list) {
      list.forEach(function (img, i) {
        img.style.cursor = "zoom-in";
        if (img.closest(".art-tile")) {
          img.tabIndex = 0;
          img.setAttribute("role", "button");
        }
        img.addEventListener("click", function (e) {
          e.preventDefault();
          open(list, i);
        });
        img.addEventListener("keydown", function (e) {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            open(list, i);
          }
        });
      });
    });

    prevBtn.addEventListener("click", function (e) { e.stopPropagation(); step(-1); });
    nextBtn.addEventListener("click", function (e) { e.stopPropagation(); step(1); });
    closeBtn.addEventListener("click", function (e) { e.stopPropagation(); close(); });

    // Click anywhere outside the image / description closes
    overlay.addEventListener("click", function (e) {
      if (e.target === lbImg || lbDesc.contains(e.target)) return;
      close();
    });

    document.addEventListener("keydown", function (e) {
      if (!isOpen()) return;
      if (e.key === "Escape") { e.preventDefault(); close(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
      else if (e.key === "Tab") {
        // keep focus inside the dialog
        const f = [prevBtn, nextBtn, closeBtn].filter(function (b) { return b.offsetParent; });
        const pos = f.indexOf(document.activeElement);
        e.preventDefault();
        const next = e.shiftKey ? (pos <= 0 ? f.length - 1 : pos - 1) : (pos + 1) % f.length;
        f[next].focus();
      }
    });

    // Swipe left/right on touch screens
    let startX = null, startY = null;
    overlay.addEventListener("touchstart", function (e) {
      if (e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    }, { passive: true });
    overlay.addEventListener("touchend", function (e) {
      if (startX === null) return;
      const dx = e.changedTouches[0].clientX - startX;
      const dy = e.changedTouches[0].clientY - startY;
      startX = startY = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
    }, { passive: true });
  });

  function renderMarkdown(text) {
    const escaped = text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

    return escaped
      .split(/\n{2,}/)
      .map(function (block) {
        block = block.trim();
        const h = block.match(/^(#{1,3})\s+(.*)$/);
        const inline = function (s) {
          return s
            .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
            .replace(/\*(.*?)\*/g, "<em>$1</em>")
            .replace(/(^|[^\w])@([A-Za-z0-9_.]*[A-Za-z0-9_])/g, function (_m, pre, handle) {
              return pre + '<a class="art-handle" href="https://www.instagram.com/' + handle +
                '/" target="_blank" rel="noopener noreferrer">@' + handle + "</a>";
            })
            .replace(/\n/g, "<br>");
        };
        if (h && !block.includes("\n")) {
          const lvl = h[1].length;
          return "<h" + lvl + ">" + inline(h[2]) + "</h" + lvl + ">";
        }
        return "<p>" + inline(block) + "</p>";
      })
      .join("");
  }
})();
