const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const DATA_DIR = path.join(__dirname, 'data');
const BOOKS_FILE = path.join(DATA_DIR, 'books.json');
const REQUESTS_FILE = path.join(DATA_DIR, 'requests.json');

// Middleware
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Helper: Read JSON safely
function readJson(filePath) {
  try {
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, '[]', 'utf8');
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    console.error(`Error reading ${filePath}:`, err);
    throw new Error('Failed to read local JSON data store.');
  }
}

// Helper: Write JSON atomically
function writeJson(filePath, data) {
  try {
    const tempFile = `${filePath}.tmp`;
    fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tempFile, filePath);
  } catch (err) {
    console.error(`Error writing ${filePath}:`, err);
    throw new Error('Failed to persist data to local JSON store.');
  }
}

// Helper: Sanitize string input to mitigate XSS
function sanitizeText(value, maxLen = 500) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

// Helper: Validate email format
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Helper: Validate ISO YYYY-MM-DD date string
function isValidDateString(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const d = new Date(`${dateStr}T00:00:00Z`);
  return !Number.isNaN(d.getTime());
}

// ==================== API ROUTES ====================

// GET /api/health - System status & summary counts
app.get('/api/health', (req, res) => {
  try {
    const books = readJson(BOOKS_FILE);
    const requests = readJson(REQUESTS_FILE);
    res.json({
      status: 'ok',
      totalBooks: books.length,
      availableBooks: books.filter((b) => b.availableCopies > 0).length,
      totalRequests: requests.length,
      pendingRequests: requests.filter((r) => r.status === 'pending').length
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/books - Retrieve catalog with optional search, category, and availability filters
app.get('/api/books', (req, res) => {
  try {
    let books = readJson(BOOKS_FILE);
    const { category, search, available } = req.query;

    if (category && category !== 'all') {
      const catLower = sanitizeText(category, 100).toLowerCase();
      books = books.filter((b) => b.category.toLowerCase() === catLower);
    }

    if (available === 'true') {
      books = books.filter((b) => Number(b.availableCopies) > 0);
    }

    if (search) {
      const q = sanitizeText(search, 150).toLowerCase();
      books = books.filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q) ||
          b.isbn.toLowerCase().includes(q) ||
          b.category.toLowerCase().includes(q)
      );
    }

    res.json(books);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/books/:id - Retrieve single book details
app.get('/api/books/:id', (req, res) => {
  try {
    const books = readJson(BOOKS_FILE);
    const id = sanitizeText(req.params.id, 50);
    const book = books.find((b) => b.id === id);

    if (!book) {
      return res.status(404).json({ error: 'Book not found in catalog.' });
    }

    res.json(book);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/books - Add a new book to local books.json (Admin / Open Library Import)
app.post('/api/books', (req, res) => {
  try {
    const title = sanitizeText(req.body.title, 200);
    const author = sanitizeText(req.body.author, 200);
    const category = sanitizeText(req.body.category, 80) || 'General';
    const isbn = sanitizeText(req.body.isbn, 30).replace(/[^0-9Xx-]/g, '');
    const year = parseInt(req.body.year, 10) || new Date().getFullYear();
    const pages = parseInt(req.body.pages, 10) || 200;
    const language = sanitizeText(req.body.language, 40) || 'English';
    const license = sanitizeText(req.body.license, 120) || 'Open Library / Public Domain';
    const openSourceUrl = sanitizeText(req.body.openSourceUrl, 300) || `https://openlibrary.org/isbn/${isbn}`;
    const coverUrl = sanitizeText(req.body.coverUrl, 300) || (isbn ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg` : '');
    const description = sanitizeText(req.body.description, 1000) || 'Added via BookHub Open Library catalog integration.';
    const totalCopies = parseInt(req.body.totalCopies, 10) || 3;

    if (!title || title.length < 2) {
      return res.status(400).json({ error: 'Book title is required (minimum 2 characters).' });
    }
    if (!author || author.length < 2) {
      return res.status(400).json({ error: 'Author name is required (minimum 2 characters).' });
    }
    if (!Number.isInteger(totalCopies) || totalCopies < 1 || totalCopies > 100) {
      return res.status(400).json({ error: 'Total copies must be an integer between 1 and 100.' });
    }

    const books = readJson(BOOKS_FILE);

    if (isbn && books.some((b) => b.isbn === isbn)) {
      return res.status(409).json({ error: `A book with ISBN ${isbn} already exists in the catalog.` });
    }

    const nextNumber = books.reduce((max, b) => {
      const match = /^BK-(\d+)$/.exec(b.id);
      return match ? Math.max(max, parseInt(match[1], 10)) : max;
    }, 0) + 1;

    const newBook = {
      id: `BK-${String(nextNumber).padStart(3, '0')}`,
      title,
      author,
      category,
      isbn: isbn || `OL-${Date.now()}`,
      year,
      pages: Math.max(1, pages),
      language,
      license,
      openSourceUrl,
      coverUrl,
      description,
      totalCopies,
      availableCopies: totalCopies
    };

    books.push(newBook);
    writeJson(BOOKS_FILE, books);

    res.status(201).json(newBook);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/requests - Retrieve all borrowing requests (optional email/status filter)
app.get('/api/requests', (req, res) => {
  try {
    let requests = readJson(REQUESTS_FILE);
    const { email, status } = req.query;

    if (email) {
      const emailLower = sanitizeText(email, 150).toLowerCase();
      requests = requests.filter((r) => r.borrowerEmail.toLowerCase() === emailLower);
    }

    if (status && status !== 'all') {
      const statusLower = sanitizeText(status, 40).toLowerCase();
      requests = requests.filter((r) => r.status.toLowerCase() === statusLower);
    }

    // Most recent first
    requests.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json(requests);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/requests - Submit a new book borrowing request with strict server-side validation
app.post('/api/requests', (req, res) => {
  try {
    const bookId = sanitizeText(req.body.bookId, 50);
    const borrowerName = sanitizeText(req.body.borrowerName, 120);
    const studentId = sanitizeText(req.body.studentId, 30);
    const borrowerEmail = sanitizeText(req.body.borrowerEmail, 150).toLowerCase();
    const borrowDate = sanitizeText(req.body.borrowDate, 20);
    const dueDate = sanitizeText(req.body.dueDate, 20);
    const notes = sanitizeText(req.body.notes, 400);

    // Server-side field validation
    if (!bookId) {
      return res.status(400).json({ error: 'Please select a valid book to borrow.' });
    }
    if (!borrowerName || borrowerName.length < 2) {
      return res.status(400).json({ error: 'Full name is required (minimum 2 characters).' });
    }
    if (!studentId || !/^[A-Za-z0-9-]{4,20}$/.test(studentId)) {
      return res.status(400).json({ error: 'University/Library ID must be 4–20 alphanumeric characters.' });
    }
    if (!borrowerEmail || !isValidEmail(borrowerEmail)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (!isValidDateString(borrowDate) || !isValidDateString(dueDate)) {
      return res.status(400).json({ error: 'Valid borrow date and due date (YYYY-MM-DD) are required.' });
    }

    const startMs = Date.parse(`${borrowDate}T00:00:00Z`);
    const endMs = Date.parse(`${dueDate}T00:00:00Z`);
    const diffDays = Math.round((endMs - startMs) / (1000 * 60 * 60 * 24));

    if (diffDays < 1) {
      return res.status(400).json({ error: 'Return due date must be at least 1 day after the borrow date.' });
    }
    if (diffDays > 30) {
      return res.status(400).json({ error: 'Maximum borrowing duration is 30 days.' });
    }

    const books = readJson(BOOKS_FILE);
    const book = books.find((b) => b.id === bookId);

    if (!book) {
      return res.status(404).json({ error: 'Selected book does not exist.' });
    }
    if (Number(book.availableCopies) <= 0) {
      return res.status(400).json({ error: 'No copies are currently available for borrowing.' });
    }

    const requests = readJson(REQUESTS_FILE);

    // Prevent duplicate active/pending borrow request for same book by same user
    const duplicate = requests.find(
      (r) =>
        r.bookId === bookId &&
        r.borrowerEmail.toLowerCase() === borrowerEmail &&
        (r.status === 'pending' || r.status === 'approved')
    );
    if (duplicate) {
      return res.status(409).json({
        error: `You already have an active (${duplicate.status}) request (${duplicate.id}) for this book.`
      });
    }

    const nextReqNum = requests.reduce((max, r) => {
      const match = /^REQ-(\d+)$/.exec(r.id);
      return match ? Math.max(max, parseInt(match[1], 10)) : max;
    }, 1000) + 1;

    const nowIso = new Date().toISOString();
    const newRequest = {
      id: `REQ-${nextReqNum}`,
      bookId: book.id,
      bookTitle: book.title,
      borrowerName,
      studentId,
      borrowerEmail,
      borrowDate,
      dueDate,
      notes,
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso
    };

    requests.push(newRequest);
    writeJson(REQUESTS_FILE, requests);

    res.status(201).json(newRequest);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/requests/:id/approve - Approve pending borrow request and decrement availableCopies
app.post('/api/requests/:id/approve', (req, res) => {
  try {
    const reqId = sanitizeText(req.params.id, 50);
    const requests = readJson(REQUESTS_FILE);
    const requestItem = requests.find((r) => r.id === reqId);

    if (!requestItem) {
      return res.status(404).json({ error: 'Borrowing request not found.' });
    }
    if (requestItem.status !== 'pending') {
      return res.status(400).json({ error: `Cannot approve a request with status "${requestItem.status}".` });
    }

    const books = readJson(BOOKS_FILE);
    const book = books.find((b) => b.id === requestItem.bookId);
    if (!book) {
      return res.status(404).json({ error: 'Associated book not found in catalog.' });
    }
    if (Number(book.availableCopies) <= 0) {
      return res.status(400).json({ error: 'Cannot approve: 0 copies remaining in stock.' });
    }

    book.availableCopies = Number(book.availableCopies) - 1;
    requestItem.status = 'approved';
    requestItem.updatedAt = new Date().toISOString();

    writeJson(BOOKS_FILE, books);
    writeJson(REQUESTS_FILE, requests);

    res.json({ message: 'Request approved successfully.', request: requestItem, book });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/requests/:id/reject - Reject pending borrow request
app.post('/api/requests/:id/reject', (req, res) => {
  try {
    const reqId = sanitizeText(req.params.id, 50);
    const adminNote = sanitizeText(req.body.adminNote, 250);
    const requests = readJson(REQUESTS_FILE);
    const requestItem = requests.find((r) => r.id === reqId);

    if (!requestItem) {
      return res.status(404).json({ error: 'Borrowing request not found.' });
    }
    if (requestItem.status !== 'pending') {
      return res.status(400).json({ error: `Cannot reject a request with status "${requestItem.status}".` });
    }

    requestItem.status = 'rejected';
    if (adminNote) {
      requestItem.adminNote = adminNote;
    }
    requestItem.updatedAt = new Date().toISOString();

    writeJson(REQUESTS_FILE, requests);

    res.json({ message: 'Request rejected.', request: requestItem });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/requests/:id/return - Mark approved borrow request as returned and increment availableCopies
app.post('/api/requests/:id/return', (req, res) => {
  try {
    const reqId = sanitizeText(req.params.id, 50);
    const requests = readJson(REQUESTS_FILE);
    const requestItem = requests.find((r) => r.id === reqId);

    if (!requestItem) {
      return res.status(404).json({ error: 'Borrowing request not found.' });
    }
    if (requestItem.status !== 'approved') {
      return res.status(400).json({ error: 'Only currently approved/borrowed books can be returned.' });
    }

    const books = readJson(BOOKS_FILE);
    const book = books.find((b) => b.id === requestItem.bookId);
    if (book) {
      book.availableCopies = Math.min(Number(book.totalCopies), Number(book.availableCopies) + 1);
      writeJson(BOOKS_FILE, books);
    }

    requestItem.status = 'returned';
    requestItem.updatedAt = new Date().toISOString();
    writeJson(REQUESTS_FILE, requests);

    res.json({ message: 'Book returned successfully.', request: requestItem, book });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 404 handler for unknown API routes
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err);
  res.status(500).json({ error: 'Internal server error.' });
});

app.listen(PORT, () => {
  console.log(`BookHub server running at http://localhost:${PORT}`);
});
