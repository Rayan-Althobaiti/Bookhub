document.addEventListener("DOMContentLoaded", async () => {
  const searchForm = document.getElementById("homeSearchForm");
  if (searchForm) {
    searchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const q = document.getElementById("homeSearchInput").value.trim();
      window.location.href = q ? `books.html?search=${encodeURIComponent(q)}` : "books.html";
    });
  }

  try {
    const [booksRes, reqRes] = await Promise.all([
      fetch("/api/books"),
      fetch("/api/requests")
    ]);
    const books = await booksRes.json();
    const requests = await reqRes.json();

    const totalCopies = books.reduce((sum, b) => sum + Number(b.availableCopies || 0), 0);
    const categories = [...new Set(books.map((b) => b.category))];

    document.getElementById("statTotalBooks").textContent = books.length;
    document.getElementById("statAvailableCopies").textContent = totalCopies;
    document.getElementById("statTotalRequests").textContent = requests.length;
    document.getElementById("statCategories").textContent = categories.length;

    // Render category quick links
    const catGrid = document.getElementById("homeCategoriesGrid");
    catGrid.innerHTML = categories
      .map((cat) => {
        const count = books.filter((b) => b.category === cat).length;
        return `
          <div class="col-6 col-md-3">
            <a href="books.html?category=${encodeURIComponent(cat)}" class="card text-decoration-none text-dark h-100 shadow-sm border-1">
              <div class="card-body d-flex flex-column justify-content-between">
                <div class="fw-bold text-primary mb-1">${escapeHtml(cat)}</div>
                <div class="small text-muted">${count} Open-Access Titles</div>
              </div>
            </a>
          </div>
        `;
      })
      .join("");

    // Render 6 featured books across categories
    const featured = books.slice(0, 6);
    const featuredGrid = document.getElementById("featuredBooksGrid");
    featuredGrid.innerHTML = featured.map(renderBookCard).join("");
  } catch (err) {
    showGlobalAlert("Unable to load library summary from server.", "danger");
  }
});
