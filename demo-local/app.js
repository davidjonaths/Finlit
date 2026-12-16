
(() => {
  "use strict";

  const config = window.FINLIT_SUPABASE || {};
  const db = window.supabase && /^https:\/\/[^/]+\.supabase\.co$/.test(config.url || "") && /^sb_publishable_(?!REPLACE_ME).+/.test(config.publishableKey || "") && !config.url.includes("YOUR-PROJECT")
    ? window.supabase.createClient(config.url, config.publishableKey) : null;

  const localNow = new Date();
  const today = `${localNow.getFullYear()}-${String(localNow.getMonth() + 1).padStart(2, "0")}-${String(localNow.getDate()).padStart(2, "0")}`;

  const categories = {
    INCOME: ["Gaji", "Freelance", "Investasi", "Lainnya"],
    EXPENSE: ["Makan & Minum", "Transport", "Pendidikan", "Hiburan", "Kesehatan", "Belanja", "Lainnya"]
  };

  const questions = [
    {
      topic: "Budgeting",
      question: "Apa yang dimaksud dengan budgeting?",
      options: ["Meminjam uang dari bank", "Merencanakan pemasukan dan pengeluaran", "Membeli saham", "Membayar semua tagihan"],
      answer: 1,
      explanation: "Budgeting membantu merencanakan pendapatan dan pengeluaran secara terstruktur."
    },
    {
      topic: "Tabungan",
      question: "Menurut aturan 50/30/20, berapa persen penghasilan yang dialokasikan untuk tabungan?",
      options: ["50%", "30%", "20%", "10%"],
      answer: 2,
      explanation: "Aturan 50/30/20 mengalokasikan 20% untuk tabungan dan investasi."
    },
    {
      topic: "Dana Darurat",
      question: "Berapa bulan pengeluaran yang umumnya disarankan untuk dana darurat?",
      options: ["1-2 bulan", "3-6 bulan", "10-12 bulan", "2 tahun"],
      answer: 1,
      explanation: "Dana darurat sebesar 3-6 bulan pengeluaran dapat membantu menghadapi kebutuhan tak terduga."
    },
    {
      topic: "Investasi",
      question: "Apa tujuan utama diversifikasi investasi?",
      options: ["Menghindari pajak", "Menyebar risiko ke berbagai instrumen", "Menjamin keuntungan", "Mempercepat transaksi"],
      answer: 1,
      explanation: "Diversifikasi menyebar risiko ke berbagai instrumen investasi."
    },
    {
      topic: "Utang & Kredit",
      question: "Apa risiko utama kartu kredit jika tidak dikelola dengan baik?",
      options: ["Skor kredit selalu naik", "Mendapat cashback", "Terjebak utang berbunga tinggi", "Transaksi lebih cepat"],
      answer: 2,
      explanation: "Saldo yang tidak dibayar dapat terkena bunga dan membuat utang menumpuk."
    }
  ];

  const articles = [
    {
      category: "Budgeting",
      title: "Mulai Mengatur Anggaran dengan Aturan 50/30/20",
      summary: "Cara sederhana membagi penghasilan untuk kebutuhan, keinginan, dan masa depan.",
      body: "Aturan 50/30/20 membagi penghasilan bersih menjadi tiga bagian: sekitar 50% untuk kebutuhan pokok, 30% untuk keinginan, dan 20% untuk tabungan atau pembayaran utang. Angka ini adalah titik awal, bukan aturan mutlak. Sesuaikan dengan kondisi dan biaya hidupmu."
    },
    {
      category: "Tabungan",
      title: "Membangun Dana Darurat Secara Bertahap",
      summary: "Kenali fungsi dana darurat dan tentukan target yang realistis.",
      body: "Dana darurat disiapkan untuk kejadian tidak terduga seperti biaya kesehatan atau kehilangan penghasilan. Mulailah dengan target kecil, sisihkan secara rutin, dan simpan terpisah dari uang belanja harian agar lebih mudah dipantau."
    },
    {
      category: "Investasi",
      title: "Diversifikasi: Jangan Menaruh Semua Telur di Satu Keranjang",
      summary: "Memahami cara menyebarkan risiko saat mulai berinvestasi.",
      body: "Diversifikasi berarti menyebarkan dana ke beberapa jenis aset. Strategi ini tidak menghilangkan risiko atau menjamin keuntungan, tetapi dapat mengurangi dampak jika satu aset mengalami penurunan. Pahami tujuan, jangka waktu, dan profil risiko sebelum berinvestasi."
    },
    {
      category: "Utang & Kredit",
      title: "Menggunakan Kartu Kredit dengan Bijak",
      summary: "Kebiasaan sederhana untuk menghindari utang yang menumpuk.",
      body: "Gunakan kartu kredit hanya untuk pembelian yang sudah masuk anggaran. Catat transaksi, periksa tagihan secara rutin, dan usahakan membayar penuh sebelum jatuh tempo. Pahami bunga, biaya, serta ketentuan setiap produk."
    }
  ];

  const app = document.getElementById("app");
  let state = initialState();
  let busy = false;
  let toastTimer;
  let quizIndex = 0;
  let quizScore = 0;
  let quizChoice = null;

  function initialState() {
    return { userId: null, profile: null, transactions: [], goals: [] };
  }

  function checked(result) {
    if (result.error) throw result.error;
    return result.data;
  }

  async function readAll(table, uid) {
    const rows = [];

    for (let offset = 0; ; offset += 500) {
      const batch = checked(
        await db.from(table)
          .select("*")
          .eq("user_id", uid)
          .order("id")
          .range(offset, offset + 499)
      );

      rows.push(...batch);

      if (batch.length < 500) return rows;
    }
  }

  async function loadAccount(user) {
    state = initialState();

    if (!user) return;

    const uid = user.id;
    const name = String(
      user.user_metadata?.name ||
      user.email?.split("@")[0] ||
      "Akun"
    ).trim().slice(0, 50) || "Akun";

    checked(await db.from("profiles").upsert(
      { id: uid, name },
      { onConflict: "id", ignoreDuplicates: true }
    ));

    const [profile, transactions, goals] = await Promise.all([
      db.from("profiles").select("name").eq("id", uid).single().then(checked),
      readAll("transactions", uid),
      readAll("saving_goals", uid)
    ]);

    state = {
      userId: uid,
      profile: {
        name: profile.name,
        email: user.email
      },
      transactions,
      goals
    };
  }

  function resetAccount() {
    state = initialState();
    quizIndex = 0;
    quizScore = 0;
    quizChoice = null;
  }

  function requireBackend() {
    if (!db) {
      throw new Error("Konfigurasi Supabase belum diisi atau SDK tidak berhasil dimuat.");
    }
  }

  function displayError(error, auth = false) {
    console.error("FinLit:", error);
    const message = error?.message || "Terjadi kesalahan. Coba lagi.";

    if (auth) {
      setAuthError(message);
    } else {
      showToast(message, true);
    }
  }

  async function syncSession() {
    requireBackend();

    const session = checked(await db.auth.getSession())?.session;

    if (!session) {
      resetAccount();
      return;
    }

    const user = checked(await db.auth.getUser()).user;

    if (user?.id !== state.userId) {
      await loadAccount(user);
    }
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function money(value) {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0
    }).format(Number(value) || 0);
  }

  function shortDate(value) {
    if (!value) return "—";

    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium"
    }).format(new Date(`${value}T00:00:00`));
  }

  function route() {
    return location.hash.slice(1).split("?")[0] || "home";
  }

  function navigate(page) {
    location.hash = page;
  }

  function totals(transactions = state.transactions) {
    return transactions.reduce((sum, item) => {
      if (item.type === "INCOME") {
        sum.income += Number(item.amount) || 0;
      } else {
        sum.expense += Number(item.amount) || 0;
      }

      return sum;
    }, { income: 0, expense: 0 });
  }

  function navigation(active) {
    const links = [
      ["home", "Beranda"],
      ["transactions", "Transaksi"],
      ["goals", "Tabungan"],
      ["reports", "Laporan"],
      ["articles", "Artikel"],
      ["quiz", "Kuis"],
      ["profile", "Profil"]
    ];

    return `<nav class="navbar">
      <div class="container">
        <div class="navbar-inner">
          <a href="#home" class="navbar-brand">Fin<span>Lit</span></a>
          <div class="navbar-nav">
            ${links.map(([id, label]) =>
              `<a href="#${id}" class="nav-link ${active === id ? "active" : ""}">${label}</a>`
            ).join("")}
            <span class="navbar-divider"></span>
            <button class="nav-logout" data-action="logout">Keluar</button>
          </div>
          <span class="navbar-user">${escapeHtml(state.profile?.name || "Akun")}</span>
        </div>
      </div>
    </nav>`;
  }

  function shell(title, active, content) {
    document.title = `${title} — FinLit`;

    app.innerHTML = `${navigation(active)}${content}
      <div id="toast" class="toast" hidden></div>`;

    window.scrollTo(0, 0);
  }

  function showToast(message, isError = false) {
    let element = document.getElementById("toast");

    if (!element) {
      element = document.createElement("div");
      element.id = "toast";
      element.className = "toast";
      document.body.append(element);
    }

    element.textContent = message;
    element.classList.toggle("error", isError);
    element.hidden = false;

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
      element.hidden = true;
    }, 3500);
  }

  function welcome() {
    const isRegister = route() === "register";

    document.title = `${isRegister ? "Daftar" : "Masuk"} — FinLit`;

    app.innerHTML = `<main class="auth-wrap">
      <section class="auth-left">
        <div class="auth-intro">
          <div class="auth-brand-big">Fin<span>Lit</span></div>
          <p class="auth-tagline">
            Platform literasi dan simulasi keuangan untuk generasi yang lebih cerdas secara finansial.
          </p>
        </div>
        <div class="auth-features">
          <article class="auth-feature auth-feature-income">
            <h3>Catat Transaksi</h3>
            <p>Lacak setiap rupiah yang masuk dan keluar</p>
          </article>
          <article class="auth-feature auth-feature-goals">
            <h3>Simulasi Target</h3>
            <p>Strategi menabung yang personal dan terukur</p>
          </article>
        </div>
      </section>

      <section class="auth-right">
        <div class="auth-form-wrap">
          <h2>${isRegister ? "Buat akun FinLit" : "Selamat datang kembali"}</h2>
          <p class="auth-description">
            ${isRegister ? "Daftar untuk mulai mengelola keuanganmu." : "Masuk ke akun FinLit kamu"}
          </p>

          <div id="auth-message" class="alert alert-danger" hidden></div>

          <form id="${isRegister ? "register-form" : "login-form"}">
            ${isRegister ? `
              <div class="form-group">
                <label class="form-label" for="display-name">Nama lengkap</label>
                <input id="display-name" name="name" class="form-control"
                  maxlength="50" required autocomplete="name" placeholder="Contoh: Rani">
              </div>
            ` : ""}

            <div class="form-group">
              <label class="form-label" for="account-email">Alamat Email</label>
              <input id="account-email" name="email" type="email"
                class="form-control" maxlength="254" required
                autocomplete="email" placeholder="nama@email.com">
            </div>

            <div class="form-group">
              <label class="form-label" for="account-password">Kata Sandi</label>
              <input id="account-password" name="password" type="password"
                class="form-control" minlength="8" required
                autocomplete="${isRegister ? "new-password" : "current-password"}"
                placeholder="Minimal 8 karakter">
            </div>

            ${isRegister ? `
              <div class="form-group">
                <label class="form-label" for="confirm-password">Konfirmasi kata sandi</label>
                <input id="confirm-password" name="confirmPassword"
                  type="password" class="form-control" minlength="8"
                  required autocomplete="new-password">
              </div>
            ` : ""}

            <button class="btn btn-primary btn-full btn-lg auth-submit" type="submit">
              ${isRegister ? "Buat Akun" : "Masuk ke Akun"}
            </button>
          </form>

          <p class="auth-footer-link">
            ${isRegister ? "Sudah punya akun?" : "Belum punya akun?"}
            <a href="#${isRegister ? "login" : "register"}">
              ${isRegister ? "Masuk" : "Daftar gratis"}
            </a>
          </p>
        </div>
      </section>
    </main>`;
  }

  function statCard(label, value, type, sub) {
    return `<div class="stat-card stat-${type}">
      <span class="overline">${label}</span>
      <span class="stat-value">${money(value)}</span>
      <span class="stat-sub">${sub}</span>
    </div>`;
  }

  function home() {
    const sum = totals();

    const recent = [...state.transactions]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 5);

    shell("Beranda", "home", `
      <header class="hero">
        <div class="container">
          <div class="overline-gold mb-1">Beranda</div>
          <h1>Halo, ${escapeHtml(state.profile.name)}</h1>
          <p class="mb-3">Ringkasan keuanganmu.</p>
          <div class="stat-grid">
            ${statCard("Total Pemasukan", sum.income, "income", "Seluruh catatan")}
            ${statCard("Total Pengeluaran", sum.expense, "expense", "Seluruh catatan")}
            ${statCard("Saldo Bersih", sum.income - sum.expense, "balance", "Pemasukan dikurangi pengeluaran")}
          </div>
        </div>
      </header>

      <main class="container page-content">
        <div class="section-title">Fitur</div>

        <div class="feature-grid mb-3">
          ${[
            ["transactions", "Transaksi", "Catat pemasukan dan pengeluaran"],
            ["goals", "Target Tabungan", "Pantau tujuan keuangan"],
            ["reports", "Laporan", "Lihat ringkasan bulanan"],
            ["articles", "Artikel", "Baca edukasi keuangan"],
            ["quiz", "Kuis", "Uji pengetahuan keuangan"]
          ].map(([id, title, desc], i) => `
            <a href="#${id}" class="feature-card">
              <div class="fc-num">0${i + 1}</div>
              <div class="fc-title">${title}</div>
              <div class="fc-desc">${desc}</div>
            </a>
          `).join("")}
        </div>

        <div class="flex-between mb-1">
          <div class="section-title">Transaksi terbaru</div>
          <a href="#transactions" class="btn btn-ghost btn-sm">Lihat semua</a>
        </div>

        <div class="card">
          ${recent.length
            ? transactionRows(recent)
            : '<div class="empty-state">Belum ada transaksi. Tambahkan catatan pertamamu.</div>'}
        </div>
      </main>
    `);
  }

  function transactionRows(items) {
    return `<div class="transaction-list">
      ${items.map(item => `
        <div class="transaction-row">

          <div class="font-bold">${escapeHtml(item.description)}</div>

          <div class="transaction-meta">
            <span>${shortDate(item.date)}</span>
            <span>·</span>
            <span>${escapeHtml(item.category)}</span>
            <span class="badge ${item.type === "INCOME" ? "badge-income" : "badge-expense"}">
              ${item.type === "INCOME" ? "Pemasukan" : "Pengeluaran"}
            </span>
          </div>

          <div class="transaction-amount ${item.type === "INCOME" ? "income-text" : "expense-text"}">
            ${item.type === "INCOME" ? "+" : "−"} ${money(item.amount)}
          </div>

          <button class="btn btn-danger btn-sm row-delete"
            data-action="delete-transaction"
            data-id="${escapeHtml(item.id)}"
            aria-label="Hapus ${escapeHtml(item.description)}">
            Hapus
          </button>

        </div>
      `).join("")}
    </div>`;
  }

  function transactionsPage() {
    const sum = totals();

    shell("Transaksi", "transactions", `
      <header class="hero">
        <div class="container">
          <div class="demo-header">
            <div>
              <div class="overline-gold mb-1">Transaksi</div>
              <h2>Pencatatan Keuangan</h2>
              <p>Catat pemasukan dan pengeluaranmu.</p>
            </div>
          </div>

          <div class="stat-grid">
            ${statCard("Pemasukan", sum.income, "income", "Seluruh catatan")}
            ${statCard("Pengeluaran", sum.expense, "expense", "Seluruh catatan")}
            ${statCard("Saldo Bersih", sum.income - sum.expense, "balance", "Pemasukan dikurangi pengeluaran")}
          </div>
        </div>
      </header>

      <main class="container page-content">

        <section class="card mb-3">
          <div class="card-body">
            <div class="section-title">Tambah transaksi</div>

            <form id="transaction-form" class="demo-form">

              <div>
                <label class="form-label" for="tx-type">Jenis</label>
                <select id="tx-type" name="type" class="form-control">
                  <option value="EXPENSE">Pengeluaran</option>
                  <option value="INCOME">Pemasukan</option>
                </select>
              </div>

              <div>
                <label class="form-label" for="tx-category">Kategori</label>
                <select id="tx-category" name="category" class="form-control">
                  ${categories.EXPENSE.map(value => `<option>${value}</option>`).join("")}
                </select>
              </div>

              <div class="wide">
                <label class="form-label" for="tx-description">Deskripsi</label>
                <input id="tx-description" name="description" class="form-control"
                  maxlength="100" required placeholder="Contoh: Makan siang">
              </div>

              <div>
                <label class="form-label" for="tx-amount">Jumlah (Rp)</label>
                <input id="tx-amount" name="amount" class="form-control"
                  type="number" min="1" step="1" required>
              </div>

              <div>
                <label class="form-label" for="tx-date">Tanggal</label>
                <input id="tx-date" name="date" class="form-control"
                  type="date" value="${today}" required>
              </div>

              <div class="wide">
                <label class="form-label" for="tx-notes">Catatan (opsional)</label>
                <input id="tx-notes" name="notes" class="form-control" maxlength="200">
              </div>

              <div class="wide">
                <button class="btn btn-primary" type="submit">Simpan Transaksi</button>
              </div>

            </form>
          </div>
        </section>

        <section class="card">
          <div class="card-body">
            <div class="flex-between">
              <div class="section-title">Riwayat transaksi</div>

              <select id="tx-filter" class="form-control filter-select" aria-label="Filter jenis">
                <option value="">Semua jenis</option>
                <option value="INCOME">Pemasukan</option>
                <option value="EXPENSE">Pengeluaran</option>
              </select>
            </div>
          </div>

          <div id="transaction-list">
            ${state.transactions.length
              ? transactionRows([...state.transactions].sort((a, b) => b.date.localeCompare(a.date)))
              : '<div class="empty-state">Belum ada transaksi.</div>'}
          </div>
        </section>

      </main>
    `);
  }

  function goalsPage() {
    shell("Target Tabungan", "goals", `
      <header class="hero">
        <div class="container">
          <div class="overline-gold mb-1">Tabungan</div>
          <h2>Target Tabungan</h2>
          <p>Pantau progres tujuan keuanganmu.</p>
        </div>
      </header>

      <main class="container page-content">

        <section class="card mb-3">
          <div class="card-body">
            <div class="section-title">Buat target baru</div>

            <form id="goal-form" class="demo-form">

              <div class="wide">
                <label class="form-label" for="goal-name">Nama target</label>
                <input id="goal-name" name="name" class="form-control"
                  maxlength="80" required placeholder="Contoh: Dana darurat">
              </div>

              <div>
                <label class="form-label" for="goal-target">Jumlah target (Rp)</label>
                <input id="goal-target" name="target" type="number"
                  min="1" class="form-control" required>
              </div>

              <div>
                <label class="form-label" for="goal-current">Tabungan saat ini (Rp)</label>
                <input id="goal-current" name="current" type="number"
                  min="0" value="0" class="form-control">
              </div>

              <div>
                <label class="form-label" for="goal-deadline">Target tanggal</label>
                <input id="goal-deadline" name="deadline" type="date"
                  min="${today}" class="form-control" required>
              </div>

              <div class="wide">
                <button class="btn btn-primary" type="submit">Simpan Target</button>
              </div>

            </form>
          </div>
        </section>

        <section class="grid-2">
          ${state.goals.length
            ? state.goals.map(goal => goalCard(goal)).join("")
            : '<div class="card empty-state">Belum ada target tabungan. Buat target pertamamu di atas.</div>'}
        </section>

      </main>
    `);
  }

  function goalCard(goal) {
    const progress = Math.min(
      100,
      Math.round(Number(goal.current) / Number(goal.target) * 100) || 0
    );

    const remaining = Math.max(0, Number(goal.target) - Number(goal.current));

    const days = Math.max(
      1,
      Math.ceil(
        (new Date(`${goal.deadline}T00:00:00`) - new Date(`${today}T00:00:00`)) / 86400000
      )
    );

    const monthly = Math.ceil(remaining / (days / 30));

    return `<article class="card">

      <header style="padding:1rem 1.5rem;background:var(--dark-2);border-radius:var(--radius) var(--radius) 0 0">
        <h3 style="color:var(--text-on-dark);font-size:1rem">${escapeHtml(goal.name)}</h3>
        <p class="text-sm">${shortDate(goal.deadline)}</p>
      </header>

      <div class="card-body">

        <div class="flex-between text-sm mb-1">
          <span class="text-muted">Terkumpul</span>
          <strong>${money(goal.current)}</strong>
        </div>

        <div class="flex-between text-sm mb-2">
          <span class="text-muted">Target</span>
          <strong>${money(goal.target)}</strong>
        </div>

        <div class="goal-progress">
          <span style="width:${progress}%"></span>
        </div>

        <div class="text-xs text-muted mt-1 mb-2">
          ${progress}% tercapai · rekomendasi sekitar ${money(monthly)}/bulan
        </div>

        <form class="goal-update-form" data-id="${escapeHtml(goal.id)}">

          <label class="form-label" for="goal-update-${escapeHtml(goal.id)}">
            Perbarui tabungan (Rp)
          </label>

          <div class="button-row">

            <input id="goal-update-${escapeHtml(goal.id)}"
              name="current" type="number" min="0"
              value="${Number(goal.current)}" class="form-control" required>

            <button class="btn btn-sage btn-sm" type="submit">Simpan</button>

            <button class="btn btn-danger btn-sm" type="button"
              data-action="delete-goal" data-id="${escapeHtml(goal.id)}">
              Hapus
            </button>

          </div>

        </form>

      </div>

    </article>`;
  }

  // LAPORAN KEUANGAN — BAGIAN YANG SUDAH DIPERBAIKI

  function reportsPage() {
    const selected = new URLSearchParams(
      location.hash.split("?")[1] || ""
    ).get("month");

    const monthValue = /^\d{4}-(0[1-9]|1[0-2])$/.test(selected || "")
      ? selected
      : today.slice(0, 7);

    const monthlyItems = state.transactions.filter(
      item => item.date?.slice(0, 7) === monthValue
    );

    const sum = totals(monthlyItems);

    const [year, month] = monthValue.split("-").map(Number);

    const months = Array.from({ length: 6 }, (_, index) => {

      const date = new Date(
        year,
        month - 1 - (5 - index),
        1,
        12
      );

      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

      const group = state.transactions.filter(
        item => item.date?.slice(0, 7) === key
      );

      return {
        key,
        label: new Intl.DateTimeFormat("id-ID", {
          month: "short"
        }).format(date),
        ...totals(group)
      };

    });

    const max = Math.max(
      1,
      ...months.flatMap(item => [item.income, item.expense])
    );

    shell("Laporan", "reports", `

      <main class="container page-content">

        <header class="demo-header">

          <div class="page-header">
            <h2>Laporan Keuangan</h2>
            <p>Ringkasan transaksi keuanganmu.</p>
          </div>

          <label class="form-label">
            Bulan
            <input id="report-month" type="month"
              class="form-control"
              value="${escapeHtml(monthValue)}">
          </label>

        </header>

        <div class="stat-grid mb-3">
          ${statCard("Pemasukan", sum.income, "income", "Bulan dipilih")}
          ${statCard("Pengeluaran", sum.expense, "expense", "Bulan dipilih")}
          ${statCard("Saldo", sum.income - sum.expense, "balance", "Bulan dipilih")}
        </div>

        <section class="card mb-3">
          <div class="card-body">

            <h3 class="mb-2">Pemasukan vs pengeluaran — 6 bulan</h3>

            <div class="report-bars">

              ${months.map(month => `

                <div class="report-month">

                  <div class="bar-pair">

                    <span class="bar"
                      title="Pemasukan ${money(month.income)}"
                      style="height:${Math.max(
                        month.income ? 3 : 0,
                        Math.round(month.income / max * 135)
                      )}px">
                    </span>

                    <span class="bar expense"
                      title="Pengeluaran ${money(month.expense)}"
                      style="height:${Math.max(
                        month.expense ? 3 : 0,
                        Math.round(month.expense / max * 135)
                      )}px">
                    </span>

                  </div>

                  <span>${month.label}</span>

                </div>

              `).join("")}

            </div>

            <div class="text-xs text-muted mt-2">
              Hijau: pemasukan · Merah: pengeluaran
            </div>

          </div>
        </section>

        <section class="card">

          <div class="card-body">
            <h3>Detail transaksi bulan ini</h3>
          </div>

          ${monthlyItems.length
            ? transactionRows([...monthlyItems].sort((a, b) => b.date.localeCompare(a.date)))
            : '<div class="empty-state">Belum ada transaksi pada bulan ini.</div>'}

        </section>

      </main>

    `);
  }

  function articlesPage() {
    shell("Artikel", "articles", `

      <main class="container page-content">

        <header class="page-header">
          <h2>Artikel Edukasi</h2>
          <p>Tingkatkan literasi keuanganmu.</p>
        </header>

        <section class="grid-2">

          ${articles.map(article => `

            <article class="card article-card">

              <div class="card-body">

                <span class="badge badge-cat">${escapeHtml(article.category)}</span>

                <h3>${escapeHtml(article.title)}</h3>

                <p class="text-sm">${escapeHtml(article.summary)}</p>

                <details class="mt-2">

                  <summary class="btn btn-secondary btn-sm">
                    Baca selengkapnya
                  </summary>

                  <p class="mt-2">${escapeHtml(article.body)}</p>

                </details>

              </div>

            </article>

          `).join("")}

        </section>

      </main>

    `);
  }

  function quizPage() {
    const question = questions[quizIndex];

    if (!question) {

      shell("Hasil Kuis", "quiz", `

        <main class="container page-content">

          <section class="card" style="max-width:42rem;margin:auto">

            <div class="card-body text-center">

              <div class="overline-gold mb-1">Kuis selesai</div>

              <h2>Skor kamu ${quizScore} dari ${questions.length}</h2>

              <p class="my-2">
                ${quizScore === questions.length
                  ? "Hebat! Semua jawaban benar."
                  : "Terus belajar dan coba lagi, ya."}
              </p>

              <div class="button-row" style="justify-content:center">

                <button class="btn btn-primary" data-action="quiz-restart">
                  Ulangi Kuis
                </button>

                <a class="btn btn-secondary" href="#home">
                  Kembali ke beranda
                </a>

              </div>

            </div>

          </section>

        </main>

      `);

      return;
    }

    shell("Kuis Literasi", "quiz", `

      <main class="container page-content">

        <section style="max-width:42rem;margin:auto">

          <div class="flex-between mb-1">

            <span class="text-sm text-muted">
              Soal ${quizIndex + 1} dari ${questions.length}
            </span>

            <span class="text-sm text-muted">
              ${Math.round(quizIndex / questions.length * 100)}%
            </span>

          </div>

          <div class="progress-wrap mb-3">
            <div class="progress-bar"
              style="width:${quizIndex / questions.length * 100}%">
            </div>
          </div>

          <article class="card">

            <div class="card-body">

              <span class="badge badge-user mb-2">
                ${escapeHtml(question.topic)}
              </span>

              <h3 class="mb-2">${escapeHtml(question.question)}</h3>

              ${question.options.map((option, index) => `

                <button class="quiz-option"
                  data-action="quiz-answer"
                  data-index="${index}"
                  ${quizChoice !== null ? "disabled" : ""}>

                  <span class="opt-key">
                    ${String.fromCharCode(65 + index)}
                  </span>

                  <span>${escapeHtml(option)}</span>

                </button>

              `).join("")}

              ${quizChoice !== null ? `

                <div class="alert ${quizChoice === question.answer
                  ? "alert-success"
                  : "alert-danger"} mt-2">

                  <strong>${quizChoice === question.answer
                    ? "Benar!"
                    : "Belum tepat."}</strong>

                  ${escapeHtml(question.explanation)}

                </div>

                <button class="btn btn-primary mt-2" data-action="quiz-next">

                  ${quizIndex === questions.length - 1
                    ? "Lihat Hasil"
                    : "Soal Berikutnya"}

                </button>

              ` : ""}

            </div>

          </article>

        </section>

      </main>

    `);
  }

  function profilePage() {
    shell("Profil", "profile", `

      <main class="container page-content">

        <section style="max-width:38rem;margin:auto">

          <header class="page-header">
            <div class="overline-gold mb-1">Profil</div>
            <h2>${escapeHtml(state.profile.name)}</h2>
          </header>

          <div class="card mb-3">

            <div class="card-body">

              <h3 class="mb-2">Ubah nama tampilan</h3>

              <form id="profile-form">

                <div class="form-group">

                  <label class="form-label" for="profile-name">
                    Nama
                  </label>

                  <input id="profile-name"
                    name="name"
                    class="form-control"
                    maxlength="50"
                    value="${escapeHtml(state.profile.name)}"
                    required>

                </div>

                <button class="btn btn-primary" type="submit">
                  Simpan Nama
                </button>

              </form>

            </div>

          </div>

          <div class="card">

            <div class="card-body">

              <h3 class="mb-1">Data Akun</h3>

              <p class="text-sm mb-2">
                ${state.transactions.length} transaksi · ${state.goals.length} target tabungan
              </p>

              <div class="button-row">

                <button class="btn btn-danger" data-action="clear-data">
                  Hapus transaksi dan target
                </button>

                <button class="btn btn-danger" data-action="delete-account">
                  Hapus akun &amp; semua data
                </button>

                <button class="btn btn-secondary" data-action="logout">
                  Keluar
                </button>

              </div>

              <p class="text-xs text-muted mt-2">
                Keluar dari akun FinLit.
              </p>

            </div>

          </div>

        </section>

      </main>

    `);
  }

  function render() {
    if (!state.profile) {
      return welcome();
    }

    if (route() === "login" || route() === "register") {
      navigate("home");
      return;
    }

    const pages = {
      home,
      transactions: transactionsPage,
      goals: goalsPage,
      reports: reportsPage,
      articles: articlesPage,
      quiz: quizPage,
      profile: profilePage
    };

    (pages[route()] || home)();
  }

  async function handleSubmit(event) {
    const form = event.target;

    if (!(form instanceof HTMLFormElement)) return;

    event.preventDefault();

    if (busy) return;

    const data = new FormData(form);

    const auth =
      form.id === "register-form" ||
      form.id === "login-form";

    const button = form.querySelector('button[type="submit"]');

    busy = true;

    if (button) button.disabled = true;

    try {

      requireBackend();

      if (auth) {

        const email = String(data.get("email") || "")
          .trim()
          .toLowerCase();

        const password = String(data.get("password") || "");

        if (form.id === "register-form") {

          const name = String(data.get("name") || "").trim();

          if (!name || !email || password.length < 8) {
            return setAuthError(
              "Isi semua data dan gunakan kata sandi minimal 8 karakter."
            );
          }

          if (password !== String(data.get("confirmPassword") || "")) {
            return setAuthError("Konfirmasi kata sandi tidak sama.");
          }

          const result = checked(

            await db.auth.signUp({
              email,
              password,
              options: {
                data: { name },
                emailRedirectTo: location.origin + location.pathname
              }
            })

          );

          if (!result.session) {

            showToast("Periksa email untuk konfirmasi akun, lalu masuk.");

            setAuthError("Periksa email untuk konfirmasi akun, lalu masuk.");

            return;

          }

          await loadAccount(result.user);

        } else {

          const result = checked(

            await db.auth.signInWithPassword({
              email,
              password
            })

          );

          await loadAccount(result.user);

        }

        navigate("home");
        render();

        return;
      }

      if (!state.userId) {
        throw new Error("Silakan masuk kembali.");
      }

      const uid = state.userId;

      if (form.id === "profile-form") {

        const name = String(data.get("name") || "").trim();

        if (!name) return;

        const row = checked(

          await db.from("profiles")
            .update({ name })
            .eq("id", uid)
            .select("name")
            .single()

        );

        state.profile.name = row.name;

        render();

        showToast("Nama berhasil diperbarui.");

      } else if (form.id === "transaction-form") {

        const amount = Number(data.get("amount"));

        if (!Number.isSafeInteger(amount) || amount <= 0) {
          return showToast("Masukkan jumlah transaksi yang valid.", true);
        }

        const row = checked(

          await db.from("transactions")
            .insert({
              user_id: uid,
              type: String(data.get("type")),
              category: String(data.get("category")),
              description: String(data.get("description")).trim(),
              amount,
              date: String(data.get("date")),
              notes: String(data.get("notes") || "").trim()
            })
            .select("*")
            .single()

        );

        state.transactions.push(row);

        render();

        showToast("Transaksi berhasil disimpan.");

      } else if (form.id === "goal-form") {

        const target = Number(data.get("target"));
        const current = Number(data.get("current")) || 0;

        if (
          !Number.isSafeInteger(target) ||
          !Number.isSafeInteger(current) ||
          target <= 0 ||
          current < 0
        ) {
          return showToast("Masukkan jumlah target yang valid.", true);
        }

        const row = checked(

          await db.from("saving_goals")
            .insert({
              user_id: uid,
              name: String(data.get("name")).trim(),
              target,
              current: Math.min(current, target),
              deadline: String(data.get("deadline"))
            })
            .select("*")
            .single()

        );

        state.goals.push(row);

        render();

        showToast("Target tabungan tersimpan.");

      } else if (form.classList.contains("goal-update-form")) {

        const goal = state.goals.find(
          item => item.id === form.dataset.id
        );

        const current = Number(data.get("current"));

        if (!goal || !Number.isSafeInteger(current) || current < 0) {

          return showToast("Jumlah tabungan tidak valid.", true);

        }

        const row = checked(

          await db.from("saving_goals")
            .update({ current })
            .eq("id", goal.id)
            .eq("user_id", uid)
            .select("*")
            .single()

        );

        state.goals = state.goals.map(
          item => item.id === row.id ? row : item
        );

        render();

        showToast("Progres target diperbarui.");

      }

    } catch (error) {

      displayError(error, auth);

    } finally {

      busy = false;

      if (button?.isConnected) {
        button.disabled = false;
      }

    }
  }

  function setAuthError(message) {

    const element = document.getElementById("auth-message");

    if (element) {
      element.textContent = message;
      element.hidden = false;
    }

    return false;
  }

  function handleChange(event) {

    if (event.target.id === "tx-type") {

      const select = document.getElementById("tx-category");

      if (select) {

        select.innerHTML = categories[event.target.value]
          .map(value => `<option>${escapeHtml(value)}</option>`)
          .join("");

      }

    }

    if (event.target.id === "tx-filter") {

      const items = state.transactions
        .filter(item =>
          !event.target.value || item.type === event.target.value
        )
        .sort((a, b) => b.date.localeCompare(a.date));

      const list = document.getElementById("transaction-list");

      if (list) {

        list.innerHTML = items.length
          ? transactionRows(items)
          : '<div class="empty-state">Tidak ada transaksi untuk filter ini.</div>';

      }

    }

    if (event.target.id === "report-month") {

      const month = event.target.value;

      if (month) {

        navigate(`reports?month=${encodeURIComponent(month)}`);

      }

    }

  }

  async function handleClick(event) {

    const button = event.target.closest("[data-action]");

    if (!button || busy) return;

    const id = button.dataset.id;
    const action = button.dataset.action;

    if (action === "quiz-answer") {

      if (quizChoice !== null) return;

      quizChoice = Number(button.dataset.index);

      if (quizChoice === questions[quizIndex].answer) {
        quizScore += 1;
      }

      quizPage();

      return;

    }

    if (action === "quiz-next") {

      quizIndex += 1;
      quizChoice = null;

      quizPage();

      return;

    }

    if (action === "quiz-restart") {

      quizIndex = 0;
      quizScore = 0;
      quizChoice = null;

      quizPage();

      return;

    }

    busy = true;
    button.disabled = true;

    try {

      requireBackend();

      if (!state.userId) {
        throw new Error("Silakan masuk kembali.");
      }

      const uid = state.userId;

      switch (action) {

        case "logout":

          checked(await db.auth.signOut({ scope: "local" }));

          resetAccount();

          navigate("home");
          render();

          break;

        case "delete-transaction":

          checked(

            await db.from("transactions")
              .delete()
              .eq("id", id)
              .eq("user_id", uid)
              .select("id")
              .single()

          );

          state.transactions = state.transactions.filter(
            item => item.id !== id
          );

          render();

          showToast("Transaksi dihapus.");

          break;

        case "delete-goal":

          checked(

            await db.from("saving_goals")
              .delete()
              .eq("id", id)
              .eq("user_id", uid)
              .select("id")
              .single()

          );

          state.goals = state.goals.filter(
            item => item.id !== id
          );

          render();

          showToast("Target dihapus.");

          break;

        case "clear-data":

          if (!confirm("Hapus semua transaksi dan target tabungan?")) {
            break;
          }

          checked(await db.rpc("finlit_clear_data"));

          state.transactions = [];
          state.goals = [];

          render();

          showToast("Transaksi dan target tabungan berhasil dihapus.");

          break;

        case "delete-account":

          if (!confirm(
            "Hapus akun beserta semua transaksi dan target tabungannya? Tindakan ini tidak dapat dibatalkan."
          )) {
            break;
          }

          checked(await db.rpc("finlit_delete_account"));

          resetAccount();

          try {

            await db.auth.signOut({ scope: "local" });

          } catch (error) {

            console.error(error);

          }

          navigate("home");

          render();

          showToast("Akun dan semua datanya berhasil dihapus.");

          break;

      }

    } catch (error) {

      displayError(error);

    } finally {

      busy = false;

      if (button.isConnected) {
        button.disabled = false;
      }

    }

  }

  document.addEventListener("submit", handleSubmit);
  document.addEventListener("change", handleChange);
  document.addEventListener("click", handleClick);
  window.addEventListener("hashchange", render);

  async function initialize() {

    busy = true;

    try {

      await syncSession();

      if (
        location.hash.includes("access_token=") ||
        location.hash.includes("error=")
      ) {
        navigate("home");
      }

      render();

    } catch (error) {

      resetAccount();

      render();

      displayError(error, true);

    } finally {

      busy = false;

    }

    if (db) {

      db.auth.onAuthStateChange((event, session) => {

        if (event !== "SIGNED_OUT" && event !== "SIGNED_IN") {
          return;
        }

        const update = async () => {

          if (busy) {

            setTimeout(update, 150);

            return;

          }

          if ((session?.user?.id || null) === state.userId) {
            return;
          }

          busy = true;

          resetAccount();
          render();

          try {

            await syncSession();

            render();

          } catch (error) {

            resetAccount();
            render();
            displayError(error, true);

          } finally {

            busy = false;

          }

        };

        setTimeout(update, 0);

      });

    }

  }

  initialize();

})();
