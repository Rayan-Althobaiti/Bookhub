let allBooks = [];

function populateCategories(books) {
  const select = document.getElementById("categoryFilter");
  const categories = [...new Set(books.map((b) => b.category))].sort();
  select.innerHTML = '<option value="all">All Categories</option>';
  categories.forEach((cat) => {
    const opt = document.createElement("option");
    opt.value = cat;
    opt.textContent = cat;
    select.appendChild(opt);
  });
}

function applyCatalogFilters() {
  const q = document.getElementById("searchInput").value.trim().toLowerCase();
  const cat = document.getElementById("categoryFilter").value;
  const sort = document.getElementById("sortSelect").value;
  const availOnly = document.getElementById("availableOnlyCheck").checked;

  let filtered = allBooks.filter((b) => {
    const matchesCat = cat === "all" || b.category === cat;
    const matchesAvail = !availOnly || Number(b.availableCopies) > 0;
    const matchesSearch =
      !q ||
      b.title.toLowerCase().includes(q) ||
      b.author.toLowerCase().includes(q) ||
      b.isbn.toLowerCase().includes(q) ||
      b.category.toLowerCase().includes(q);
    return matchesCat && matchesAvail && matchesSearch;
  });

  filtered.sort((a, b) => {
    if (sort === "title-asc") return a.title.localeCompare(b.title);
    if (sort === "title-desc") return b.title.localeCompare(a.title);
    if (sort === "year-desc") return Number(b.year) - Number(a.year);
    if (sort === "avail-desc") return Number(b.availableCopies) - Number(a.availableCopies);
    return 0;
  });

  const badge = document.getElementById("catalogCountBadge");
  badge.textContent = `Showing ${filtered.length} of ${allBooks.length} Books`;

  const grid = document.getElementById("catalogGrid");
  if (filtered.length === 0) {
    grid.innerHTML = `
      <div class="col-12">
        <div class="alert alert-warning mb-0">No books match your current filter criteria. Try resetting filters or searching Open Library below.</div>
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered.map(renderBookCard).join("");
}

async function loadLocalBooks() {
  const res = await fetch("/api/books");
  allBooks = await res.json();
  populateCategories(allBooks);

  const params = new URLSearchParams(window.location.search);
  if (params.get("search")) {
    document.getElementById("searchInput").value = params.get("search");
  }
  if (params.get("category")) {
    document.getElementById("categoryFilter").value = params.get("category");
  }

  applyCatalogFilters();
}

async function searchOpenLibrary(query) {
  const resultsContainer = document.getElementById("openLibResults");
  resultsContainer.innerHTML = `
    <div class="col-12 text-center py-3">
      <div class="spinner-border text-primary" role="status"><span class="visually-hidden">Searching Open Library...</span></div>
      <p class="small text-muted mt-2 mb-0">Querying openlibrary.org API...</p>
    </div>
  `;

  try {
    const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=6`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("Open Library API unreachable.");
    const data = await res.json();
    const docs = data.docs || [];

    if (docs.length === 0) {
      resultsContainer.innerHTML = `<div class="col-12"><div class="alert alert-info mb-0">No Open Library records found for "${escapeHtml(query)}".</div></div>`;
      return;
    }

    resultsContainer.innerHTML = docs
      .map((doc, index) => {
        const title = doc.title || "Untitled Work";
        const author = Array.isArray(doc.author_name) ? doc.author_name.slice(0, 2).join(", ") : "Unknown Author";
        const year = doc.first_publish_year || 2020;
        const isbn = Array.isArray(doc.isbn) && doc.isbn.length > 0 ? doc.isbn[0] : `OL-${Date.now()}-${index}`;
        const coverUrl = doc.cover_i
          ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
          : FALLBACK_COVER_SVG;
        const olKey = doc.key || "";
        const sourceUrl = olKey ? `https://openlibrary.org${olKey}` : "https://openlibrary.org";

        const payload = encodeURIComponent(
          JSON.stringify({
            title,
            author,
            category: "Computer Science",
            isbn,
            year,
            pages: doc.number_of_pages_median || 280,
            openSourceUrl: sourceUrl,
            coverUrl,
            description: `Imported from Open Library (${olKey || "openlibrary.org"}). Subjects: ${(doc.subject || []).slice(0, 4).join(", ") || "Open Access Literature"}.`,
            totalCopies: 3
          })
        );

        return `
          <div class="col-md-6 col-lg-4">
            <div class="card h-100 border-1">
              <div class="card-body d-flex flex-column">
                <div class="d-flex gap-3 mb-2">
                  <img src="${escapeHtml(coverUrl)}" alt="Cover of ${escapeHtml(title)}" style="width:60px;height:85px;object-fit:cover;border-radius:4px;" onerror="this.onerror=null;this.src='${FALLBACK_COVER_SVG}';" />
                  <div>
                    <h3 class="h6 fw-bold mb-1">${escapeHtml(title)}</h3>
                    <div class="small text-muted">${escapeHtml(author)}</div>
                    <div class="small text-secondary">Year: ${escapeHtml(year)} &bull; ISBN: ${escapeHtml(isbn)}</div>
                  </div>
                </div>
                <div class="mt-auto pt-2 d-flex gap-2">
                  <a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-outline-secondary">Open Library</a>
                  <button type="button" class="btn btn-sm btn-success flex-grow-1 btn-import-ol" data-book-payload="${payload}">
                    <i class="bi bi-plus-circle me-1" aria-hidden="true"></i> Import to Catalog
                  </button>
                </div>
              </div>
            </div>
          </div>
        `;
      })
      .join("");
  } catch (err) {
    resultsContainer.innerHTML = `<div class="col-12"><div class="alert alert-danger mb-0">Error fetching Open Library API: ${escapeHtml(err.message)}</div></div>`;
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  await loadLocalBooks();

  document.getElementById("searchInput").addEventListener("input", applyCatalogFilters);
  document.getElementById("categoryFilter").addEventListener("change", applyCatalogFilters);
  document.getElementById("sortSelect").addEventListener("change", applyCatalogFilters);
  document.getElementById("availableOnlyCheck").addEventListener("change", applyCatalogFilters);

  document.getElementById("resetFiltersBtn").addEventListener("click", () => {
    document.getElementById("searchInput").value = "";
    document.getElementById("categoryFilter").value = "all";
    document.getElementById("sortSelect").value = "title-asc";
    document.getElementById("availableOnlyCheck").checked = false;
    applyCatalogFilters();
  });

  document.getElementById("openLibraryForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const q = document.getElementById("openLibQuery").value.trim();
    if (q) searchOpenLibrary(q);
  });

  document.getElementById("openLibResults").addEventListener("click", async (e) => {
    const btn = e.target.closest(".btn-import-ol");
    if (!btn) return;
    btn.disabled = true;
    btn.textContent = "Importing...";
    try {
      const bookObj = JSON.parse(decodeURIComponent(btn.getAttribute("data-book-payload")));
      const res = await fetch("/api/books", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bookObj)
      });
      const data = await res.json();
      if (!res.ok) {
        showGlobalAlert(data.error || "Could not import book.", "warning");
        btn.disabled = false;
        btn.textContent = "Import to Catalog";
        return;
      }
      showGlobalAlert(`Imported "${data.title}" (${data.id}) into local catalog!`, "success");
      btn.className = "btn btn-sm btn-outline-success flex-grow-1";
      btn.textContent = "Imported ✓";
      await loadLocalBooks();
    } catch (err) {
      showGlobalAlert("Network error importing book.", "danger");
      btn.disabled = false;
    }
  });
});
