// Shared utilities for BookHub (Vanilla JS — no prohibited frontend frameworks)

const FALLBACK_COVER_SVG =
  "data:image/svg+xml;charset=UTF-8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="320" viewBox="0 0 240 320">
      <rect width="240" height="320" rx="10" fill="#0f4c81"/>
      <rect x="16" y="16" width="208" height="288" rx="6" fill="none" stroke="#93c5fd" stroke-width="2"/>
      <text x="120" y="140" font-family="system-ui, sans-serif" font-size="22" font-weight="bold" fill="#ffffff" text-anchor="middle">BookHub</text>
      <text x="120" y="172" font-family="system-ui, sans-serif" font-size="13" fill="#dbeafe" text-anchor="middle">Open-Access Edition</text>
    </svg>`
  );

function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showGlobalAlert(message, type = "success") {
  const region = document.getElementById("globalAlertRegion");
  if (!region) return;
  region.innerHTML = `
    <div class="alert alert-${escapeHtml(type)} alert-dismissible fade show" role="alert">
      ${escapeHtml(message)}
      <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close notification"></button>
    </div>
  `;
}

// Reading List persistence in localStorage
const READING_LIST_KEY = "bookhub_reading_list_v1";

function getReadingList() {
  try {
    const raw = localStorage.getItem(READING_LIST_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function isInReadingList(bookId) {
  return getReadingList().includes(bookId);
}

function toggleReadingList(bookId, bookTitle = "Book") {
  const list = getReadingList();
  const idx = list.indexOf(bookId);
  let added = false;
  if (idx === -1) {
    list.push(bookId);
    added = true;
    showGlobalAlert(`Added "${bookTitle}" to your Reading List.`, "success");
  } else {
    list.splice(idx, 1);
    showGlobalAlert(`Removed "${bookTitle}" from your Reading List.`, "info");
  }
  localStorage.setItem(READING_LIST_KEY, JSON.stringify(list));
  updateNavReadingBadge();
  return added;
}

function updateNavReadingBadge() {
  const badge = document.getElementById("navReadingCount");
  if (badge) {
    badge.textContent = String(getReadingList().length);
  }
}

function renderStatusBadge(status) {
  const clean = escapeHtml(status);
  const label = clean.charAt(0).toUpperCase() + clean.slice(1);
  return `<span class="badge badge-status-${clean} px-2 py-1">${label}</span>`;
}

function renderBookCard(book) {
  const saved = isInReadingList(book.id);
  const isAvail = Number(book.availableCopies) > 0;
  return `
    <div class="col-sm-6 col-lg-4">
      <article class="book-card p-3">
        <div class="book-cover-wrapper mb-3">
          <img
            src="${escapeHtml(book.coverUrl || FALLBACK_COVER_SVG)}"
            alt="Cover of ${escapeHtml(book.title)}"
            class="book-cover-img"
            loading="lazy"
            onerror="this.onerror=null;this.src='${FALLBACK_COVER_SVG}';"
          />
        </div>
        <div class="d-flex justify-content-between align-items-center mb-2 gap-2">
          <span class="badge bg-light text-dark border">${escapeHtml(book.category)}</span>
          <span class="badge ${isAvail ? "badge-available" : "badge-unavailable"}">
            ${isAvail ? `${book.availableCopies}/${book.totalCopies} Available` : "Out of Stock"}
          </span>
        </div>
        <h3 class="h6 fw-bold mb-1">
          <a href="book-details.html?id=${encodeURIComponent(book.id)}" class="text-decoration-none text-dark">
            ${escapeHtml(book.title)}
          </a>
        </h3>
        <p class="small text-muted mb-2">${escapeHtml(book.author)} (${escapeHtml(book.year)})</p>
        <p class="small text-secondary flex-grow-1 mb-3">${escapeHtml(book.description.slice(0, 115))}...</p>
        <div class="d-flex flex-wrap gap-2 mt-auto pt-2 border-top">
          <a href="book-details.html?id=${encodeURIComponent(book.id)}" class="btn btn-sm btn-outline-primary flex-grow-1">
            Details
          </a>
          <a href="borrow.html?bookId=${encodeURIComponent(book.id)}" class="btn btn-sm btn-primary-bh flex-grow-1 ${isAvail ? "" : "disabled"}" ${isAvail ? "" : 'aria-disabled="true" tabindex="-1"'}>
            Borrow
          </a>
          <button
            type="button"
            class="btn btn-sm ${saved ? "btn-warning" : "btn-outline-secondary"} btn-reading-toggle"
            data-book-id="${escapeHtml(book.id)}"
            data-book-title="${escapeHtml(book.title)}"
            aria-label="${saved ? "Remove from reading list" : "Save to reading list"}: ${escapeHtml(book.title)}"
          >
            <i class="bi ${saved ? "bi-bookmark-check-fill" : "bi-bookmark-plus"}" aria-hidden="true"></i>
          </button>
        </div>
      </article>
    </div>
  `;
}

document.addEventListener("DOMContentLoaded", () => {
  updateNavReadingBadge();
  document.body.addEventListener("click", (e) => {
    const btn = e.target.closest(".btn-reading-toggle");
    if (!btn) return;
    const bookId = btn.getAttribute("data-book-id");
    const bookTitle = btn.getAttribute("data-book-title");
    const added = toggleReadingList(bookId, bookTitle);
    btn.classList.toggle("btn-warning", added);
    btn.classList.toggle("btn-outline-secondary", !added);
    const icon = btn.querySelector("i");
    if (icon) {
      icon.className = added ? "bi bi-bookmark-check-fill" : "bi bi-bookmark-plus";
    }
  });
});
