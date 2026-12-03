async function loadAdminDashboard() {
  const statusFilter = document.getElementById("adminStatusFilter").value;
  const tbody = document.getElementById("adminRequestsBody");

  try {
    const [booksRes, reqRes] = await Promise.all([
      fetch("/api/books"),
      fetch("/api/requests")
    ]);
    const books = await booksRes.json();
    const allRequests = await reqRes.json();

    document.getElementById("adminStatBooks").textContent = books.length;
    document.getElementById("adminStatPending").textContent = allRequests.filter((r) => r.status === "pending").length;
    document.getElementById("adminStatApproved").textContent = allRequests.filter((r) => r.status === "approved").length;
    document.getElementById("adminStatReturned").textContent = allRequests.filter((r) => r.status === "returned").length;

    const filtered = statusFilter === "all" ? allRequests : allRequests.filter((r) => r.status === statusFilter);

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-muted">No requests in this queue.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((r) => {
        let actionsHtml = `<span class="small text-muted">Completed</span>`;
        if (r.status === "pending") {
          actionsHtml = `
            <div class="btn-group btn-group-sm" role="group" aria-label="Actions for ${escapeHtml(r.id)}">
              <button type="button" class="btn btn-success btn-admin-action" data-action="approve" data-id="${escapeHtml(r.id)}">Approve</button>
              <button type="button" class="btn btn-danger btn-admin-action" data-action="reject" data-id="${escapeHtml(r.id)}">Reject</button>
            </div>
          `;
        } else if (r.status === "approved") {
          actionsHtml = `
            <button type="button" class="btn btn-sm btn-outline-primary btn-admin-action" data-action="return" data-id="${escapeHtml(r.id)}">Mark Returned</button>
          `;
        }

        return `
          <tr>
            <td><code>${escapeHtml(r.id)}</code></td>
            <td class="fw-semibold">${escapeHtml(r.bookTitle)}</td>
            <td>
              <div>${escapeHtml(r.borrowerName)} (${escapeHtml(r.studentId)})</div>
              <small class="text-muted">${escapeHtml(r.borrowerEmail)}</small>
            </td>
            <td><small>${escapeHtml(r.borrowDate)} to ${escapeHtml(r.dueDate)}</small></td>
            <td>${renderStatusBadge(r.status)}</td>
            <td>${actionsHtml}</td>
          </tr>
        `;
      })
      .join("");
  } catch {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger py-4">Failed to load admin queue.</td></tr>`;
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  await loadAdminDashboard();

  document.getElementById("adminStatusFilter").addEventListener("change", loadAdminDashboard);

  document.getElementById("adminRequestsBody").addEventListener("click", async (e) => {
    const btn = e.target.closest(".btn-admin-action");
    if (!btn) return;
    const action = btn.getAttribute("data-action");
    const reqId = btn.getAttribute("data-id");
    btn.disabled = true;

    try {
      const res = await fetch(`/api/requests/${encodeURIComponent(reqId)}/${encodeURIComponent(action)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      });
      const data = await res.json();
      if (!res.ok) {
        showGlobalAlert(data.error || `Failed to ${action} request.`, "danger");
        btn.disabled = false;
        return;
      }
      showGlobalAlert(`Request ${reqId} ${action}d successfully.`, "success");
      await loadAdminDashboard();
    } catch {
      showGlobalAlert("Server error processing admin action.", "danger");
      btn.disabled = false;
    }
  });

  // ISBN Open Library Auto-fill
  document.getElementById("isbnLookupBtn").addEventListener("click", async () => {
    const isbn = document.getElementById("isbnLookupInput").value.trim().replace(/[^0-9Xx]/g, "");
    if (!isbn) {
      showGlobalAlert("Please enter a valid ISBN-10 or ISBN-13 first.", "warning");
      return;
    }
    try {
      const res = await fetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(isbn)}&format=json&jscmd=data`);
      const data = await res.json();
      const book = data[`ISBN:${isbn}`];
      if (!book) {
        showGlobalAlert(`No Open Library metadata found for ISBN ${isbn}.`, "warning");
        return;
      }
      document.getElementById("newBookTitle").value = book.title || "";
      document.getElementById("newBookAuthor").value = (book.authors || []).map((a) => a.name).join(", ");
      document.getElementById("newBookIsbn").value = isbn;
      document.getElementById("newBookUrl").value = book.url || `https://openlibrary.org/isbn/${isbn}`;
      document.getElementById("newBookDescription").value = `Fetched from Open Library (${book.title}).`;
      showGlobalAlert(`Populated metadata for "${book.title}" from Open Library!`, "info");
    } catch {
      showGlobalAlert("Error reaching Open Library API.", "danger");
    }
  });

  // Add New Book Form
  document.getElementById("addBookForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    if (!form.checkValidity()) {
      form.classList.add("was-validated");
      return;
    }

    const isbn = document.getElementById("newBookIsbn").value.trim();
    const payload = {
      title: document.getElementById("newBookTitle").value.trim(),
      author: document.getElementById("newBookAuthor").value.trim(),
      category: document.getElementById("newBookCategory").value,
      isbn,
      year: parseInt(document.getElementById("newBookYear").value, 10) || 2024,
      totalCopies: parseInt(document.getElementById("newBookCopies").value, 10) || 3,
      license: document.getElementById("newBookLicense").value.trim(),
      openSourceUrl: document.getElementById("newBookUrl").value.trim() || `https://openlibrary.org/isbn/${isbn}`,
      coverUrl: isbn ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg` : "",
      description: document.getElementById("newBookDescription").value.trim()
    };

    try {
      const res = await fetch("/api/books", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) {
        showGlobalAlert(data.error || "Could not add book.", "danger");
        return;
      }
      showGlobalAlert(`Book "${data.title}" (${data.id}) added to catalog!`, "success");
      form.reset();
      form.classList.remove("was-validated");
      await loadAdminDashboard();
    } catch {
      showGlobalAlert("Network error saving book.", "danger");
    }
  });
});
