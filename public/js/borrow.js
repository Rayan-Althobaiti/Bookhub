document.addEventListener("DOMContentLoaded", async () => {
  const select = document.getElementById("bookSelect");
  const borrowDateInput = document.getElementById("borrowDate");
  const dueDateInput = document.getElementById("dueDate");
  const form = document.getElementById("borrowForm");
  const feedback = document.getElementById("borrowFeedback");

  // Default dates: today and +14 days
  const today = new Date();
  const twoWeeks = new Date(today.getTime() + 14 * 24 * 60 * 60 * 1000);
  borrowDateInput.value = today.toISOString().split("T")[0];
  dueDateInput.value = twoWeeks.toISOString().split("T")[0];

  const params = new URLSearchParams(window.location.search);
  const preselectedId = params.get("bookId");

  try {
    const res = await fetch("/api/books");
    const books = await res.json();
    books.forEach((b) => {
      const opt = document.createElement("option");
      opt.value = b.id;
      const avail = Number(b.availableCopies);
      opt.textContent = `${b.title} — ${b.author} (${avail} available)`;
      if (avail <= 0) opt.disabled = true;
      if (preselectedId && b.id === preselectedId && avail > 0) opt.selected = true;
      select.appendChild(opt);
    });
  } catch {
    feedback.innerHTML = `<div class="alert alert-danger">Unable to load books list from server.</div>`;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    feedback.innerHTML = "";

    // Custom date check
    const startMs = Date.parse(`${borrowDateInput.value}T00:00:00Z`);
    const endMs = Date.parse(`${dueDateInput.value}T00:00:00Z`);
    const diffDays = Math.round((endMs - startMs) / (1000 * 60 * 60 * 24));

    if (Number.isNaN(diffDays) || diffDays < 1 || diffDays > 30) {
      dueDateInput.setCustomValidity("Return date must be 1 to 30 days after borrow date.");
    } else {
      dueDateInput.setCustomValidity("");
    }

    if (!form.checkValidity()) {
      form.classList.add("was-validated");
      return;
    }

    const payload = {
      bookId: select.value,
      borrowerName: document.getElementById("borrowerName").value.trim(),
      studentId: document.getElementById("studentId").value.trim(),
      borrowerEmail: document.getElementById("borrowerEmail").value.trim(),
      borrowDate: borrowDateInput.value,
      dueDate: dueDateInput.value,
      notes: document.getElementById("borrowNotes").value.trim()
    };

    const submitBtn = document.getElementById("submitBorrowBtn");
    submitBtn.disabled = true;

    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (!res.ok) {
        feedback.innerHTML = `<div class="alert alert-danger" role="alert">${escapeHtml(data.error || "Request validation failed.")}</div>`;
        submitBtn.disabled = false;
        return;
      }

      localStorage.setItem("bookhub_last_email", payload.borrowerEmail);
      feedback.innerHTML = `
        <div class="alert alert-success" role="alert">
          <h2 class="h6 fw-bold mb-1">Borrowing Request Submitted!</h2>
          <p class="mb-2">Your Request ID is <strong>${escapeHtml(data.id)}</strong> for <em>${escapeHtml(data.bookTitle)}</em>. Status: <strong>Pending Librarian Approval</strong>.</p>
          <a href="my-requests.html" class="btn btn-sm btn-success">Track My Requests</a>
        </div>
      `;
      form.reset();
      form.classList.remove("was-validated");
      borrowDateInput.value = today.toISOString().split("T")[0];
      dueDateInput.value = twoWeeks.toISOString().split("T")[0];
    } catch {
      feedback.innerHTML = `<div class="alert alert-danger">Network error submitting borrowing request.</div>`;
    } finally {
      submitBtn.disabled = false;
    }
  });
});
