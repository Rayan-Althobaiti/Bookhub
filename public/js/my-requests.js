async function loadRequestsTable() {
  const email = document.getElementById("filterEmailInput").value.trim();
  const status = document.getElementById("filterStatusSelect").value;
  const tbody = document.getElementById("requestsTableBody");

  const params = new URLSearchParams();
  if (email) params.set("email", email);
  if (status && status !== "all") params.set("status", status);

  try {
    const res = await fetch(`/api/requests?${params.toString()}`);
    const requests = await res.json();

    if (requests.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-muted">No borrowing requests found matching your filter.</td></tr>`;
      return;
    }

    tbody.innerHTML = requests
      .map((r) => {
        const canReturn = r.status === "approved";
        return `
          <tr>
            <td><code>${escapeHtml(r.id)}</code></td>
            <td>
              <a href="book-details.html?id=${encodeURIComponent(r.bookId)}" class="fw-semibold text-decoration-none">
                ${escapeHtml(r.bookTitle)}
              </a>
            </td>
            <td>
              <div>${escapeHtml(r.borrowerName)}</div>
              <small class="text-muted">${escapeHtml(r.borrowerEmail)} (ID: ${escapeHtml(r.studentId)})</small>
            </td>
            <td>
              <small>${escapeHtml(r.borrowDate)} &rarr; ${escapeHtml(r.dueDate)}</small>
            </td>
            <td>${renderStatusBadge(r.status)}</td>
            <td>
              ${
                canReturn
                  ? `<button type="button" class="btn btn-sm btn-outline-primary btn-return-book" data-req-id="${escapeHtml(r.id)}">Return Book</button>`
                  : `<span class="small text-muted">—</span>`
              }
            </td>
          </tr>
        `;
      })
      .join("");
  } catch {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger py-4">Failed to load requests.</td></tr>`;
  }
}

async function loadReadingListSection() {
  const grid = document.getElementById("readingListGrid");
  const savedIds = getReadingList();

  if (savedIds.length === 0) {
    grid.innerHTML = `<div class="col-12"><div class="alert alert-light border">Your personal reading list is currently empty. Browse the <a href="books.html">Catalog</a> and click the bookmark icon on any book to save it here.</div></div>`;
    return;
  }

  try {
    const res = await fetch("/api/books");
    const books = await res.json();
    const savedBooks = books.filter((b) => savedIds.includes(b.id));
    grid.innerHTML = savedBooks.map(renderBookCard).join("");
  } catch {
    grid.innerHTML = `<div class="col-12"><div class="alert alert-danger">Unable to load saved books.</div></div>`;
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  await loadRequestsTable();
  await loadReadingListSection();

  document.getElementById("filterRequestsForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    await loadRequestsTable();
  });

  document.getElementById("requestsTableBody").addEventListener("click", async (e) => {
    const btn = e.target.closest(".btn-return-book");
    if (!btn) return;
    const reqId = btn.getAttribute("data-req-id");
    btn.disabled = true;
    try {
      const res = await fetch(`/api/requests/${encodeURIComponent(reqId)}/return`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        showGlobalAlert(data.error || "Unable to return book.", "danger");
        btn.disabled = false;
        return;
      }
      showGlobalAlert(`Book returned for request ${reqId}. Stock count updated!`, "success");
      await loadRequestsTable();
      await loadReadingListSection();
    } catch {
      showGlobalAlert("Network error returning book.", "danger");
      btn.disabled = false;
    }
  });

  document.getElementById("clearReadingListBtn").addEventListener("click", async () => {
    localStorage.removeItem(READING_LIST_KEY);
    updateNavReadingBadge();
    showGlobalAlert("Reading list cleared.", "info");
    await loadReadingListSection();
  });
});
