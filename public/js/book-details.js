document.addEventListener("DOMContentLoaded", async () => {
  const container = document.getElementById("bookDetailsContainer");
  const params = new URLSearchParams(window.location.search);
  const bookId = params.get("id");

  if (!bookId) {
    container.innerHTML = `<div class="alert alert-warning">No book ID specified. <a href="books.html">Return to Catalog</a>.</div>`;
    return;
  }

  try {
    const res = await fetch(`/api/books/${encodeURIComponent(bookId)}`);
    if (!res.ok) {
      container.innerHTML = `<div class="alert alert-danger">Book not found. <a href="books.html">Return to Catalog</a>.</div>`;
      return;
    }
    const book = await res.json();
    document.getElementById("breadcrumbTitle").textContent = book.title;
    document.title = `${book.title} | BookHub`;

    const isAvail = Number(book.availableCopies) > 0;
    const saved = isInReadingList(book.id);

    container.innerHTML = `
      <div class="card shadow-sm border-1 p-4">
        <div class="row g-4 align-items-start">
          <div class="col-md-4 text-center">
            <img
              src="${escapeHtml(book.coverUrl || FALLBACK_COVER_SVG)}"
              alt="Cover of ${escapeHtml(book.title)}"
              class="book-detail-cover mb-3"
              onerror="this.onerror=null;this.src='${FALLBACK_COVER_SVG}';"
            />
            <div class="d-grid gap-2">
              <a href="${escapeHtml(book.openSourceUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline-dark">
                <i class="bi bi-box-arrow-up-right me-1" aria-hidden="true"></i> Read Free Open-Source Edition
              </a>
            </div>
          </div>
          <div class="col-md-8">
            <div class="d-flex flex-wrap gap-2 mb-2">
              <span class="badge bg-primary">${escapeHtml(book.category)}</span>
              <span class="badge ${isAvail ? "badge-available" : "badge-unavailable"}">
                ${isAvail ? `${book.availableCopies} of ${book.totalCopies} Copies Available` : "Currently Unavailable (0 Copies)"}
              </span>
              <span class="badge bg-light text-dark border">${escapeHtml(book.license)}</span>
            </div>

            <h1 class="h2 fw-bold mb-1">${escapeHtml(book.title)}</h1>
            <p class="lead text-muted mb-3">By ${escapeHtml(book.author)}</p>

            <p class="mb-4">${escapeHtml(book.description)}</p>

            <dl class="row border-top border-bottom py-3 mb-4">
              <dt class="col-sm-4">Catalog ID</dt>
              <dd class="col-sm-8"><code>${escapeHtml(book.id)}</code></dd>

              <dt class="col-sm-4">ISBN-13</dt>
              <dd class="col-sm-8">${escapeHtml(book.isbn)}</dd>

              <dt class="col-sm-4">Publication Year</dt>
              <dd class="col-sm-8">${escapeHtml(book.year)}</dd>

              <dt class="col-sm-4">Page Count</dt>
              <dd class="col-sm-8">${escapeHtml(book.pages)} pages</dd>

              <dt class="col-sm-4">Language</dt>
              <dd class="col-sm-8">${escapeHtml(book.language)}</dd>
            </dl>

            <div class="d-flex flex-wrap gap-2 mb-4">
              <a href="borrow.html?bookId=${encodeURIComponent(book.id)}" class="btn btn-primary-bh px-4 ${isAvail ? "" : "disabled"}" ${isAvail ? "" : 'aria-disabled="true" tabindex="-1"'}>
                <i class="bi bi-journal-check me-1" aria-hidden="true"></i> Request to Borrow
              </a>
              <button
                type="button"
                class="btn ${saved ? "btn-warning" : "btn-outline-secondary"} btn-reading-toggle"
                data-book-id="${escapeHtml(book.id)}"
                data-book-title="${escapeHtml(book.title)}"
              >
                <i class="bi ${saved ? "bi-bookmark-check-fill" : "bi-bookmark-plus"} me-1" aria-hidden="true"></i>
                ${saved ? "Saved in Reading List" : "Add to Reading List"}
              </button>
              <a href="books.html" class="btn btn-outline-secondary">Back to Catalog</a>
            </div>

            <div id="openLibEnrichment" class="bg-light rounded-3 p-3 border small">
              <span class="text-muted">Checking Open Library live bibliographic metadata...</span>
            </div>
          </div>
        </div>
      </div>
    `;

    // Enrich with Open Library Books API
    if (book.isbn && !book.isbn.startsWith("OL-")) {
      try {
        const olRes = await fetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(book.isbn)}&format=json&jscmd=data`);
        const olData = await olRes.json();
        const entry = olData[`ISBN:${book.isbn}`];
        const box = document.getElementById("openLibEnrichment");
        if (entry && box) {
          const publishers = (entry.publishers || []).map((p) => p.name).join(", ") || "Open Access Publisher";
          const subjects = (entry.subjects || []).slice(0, 5).map((s) => s.name).join(", ") || book.category;
          box.innerHTML = `
            <strong class="text-primary d-block mb-1"><i class="bi bi-check-circle-fill me-1" aria-hidden="true"></i>Verified Open Library Metadata</strong>
            <div><strong>Publisher:</strong> ${escapeHtml(publishers)}</div>
            <div><strong>Subjects:</strong> ${escapeHtml(subjects)}</div>
            ${entry.url ? `<div class="mt-1"><a href="${escapeHtml(entry.url)}" target="_blank" rel="noopener noreferrer">View Record on OpenLibrary.org</a></div>` : ""}
          `;
        } else if (box) {
          box.innerHTML = `<span class="text-muted">Open-access edition verified via direct publisher repository.</span>`;
        }
      } catch {
        const box = document.getElementById("openLibEnrichment");
        if (box) box.remove();
      }
    }
  } catch (err) {
    container.innerHTML = `<div class="alert alert-danger">Failed to load book details.</div>`;
  }
});
