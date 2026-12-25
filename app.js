const STORAGE_KEY = "sesi_guru_v1_halaman_terpisah_state";
const LEGACY_KEYS = [
  "sesi_guru_v1_multibab_tgl_ulangan_state",
  "sesi_guru_v1_multibab_state",
  "sesi_guru_v1_excel_siswa_state"
];
const PENDING_PUSH_KEY = "unnas_class_pending_push";
const DEVICE_ID_KEY = "unnas_class_device_id";
const SCHEMA_VERSION = 11;

const CLOUD_CONFIG = {
  endpointUrl: "https://script.google.com/macros/s/AKfycbxuL2f6okFFvvGJUSukloXLrLjYzEXmeBopgT2KwO2vJeZO7mkHvmEwVUwzBXNuQMh9/exec",
  token: "149145",
  slotId: "unnas_class_utama"
};

const SYNC_TIME_KEYS = {
  push: "unnas_class_last_push",
  pull: "unnas_class_last_pull"
};

function catatWaktuSync(tipe) {
  if (!SYNC_TIME_KEYS[tipe]) return;
  localStorage.setItem(SYNC_TIME_KEYS[tipe], new Date().toISOString());
  renderWaktuSync();
}

function formatJamSync(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function renderWaktuSync() {
  let el = document.getElementById("info-last-sync");
  if (!el && badgeSync?.parentElement) {
    el = document.createElement("span");
    el.id = "info-last-sync";
    el.className = "status-pill";
    badgeSync.parentElement.appendChild(el);
  }
  if (!el) return;
  const pushTxt = formatJamSync(localStorage.getItem(SYNC_TIME_KEYS.push));
  const pullTxt = formatJamSync(localStorage.getItem(SYNC_TIME_KEYS.pull));
  el.textContent = `Push: ${pushTxt} · Pull: ${pullTxt}`;
}

const dataAwal = {
  version: SCHEMA_VERSION,
  halamanAktif: "absensi",
  modeImpor: "siswa",
  updatedAt: "",
  updatedBy: "",
  konteks: {
    periode: "2026/2027 Ganjil",
    kelas: "8B",
    mapel: "Informatika",
    tanggal: "2026-12-24"
  },
  masterKonteks: {
    periode: ["2026/2027 Ganjil", "2026/2027 Genap"],
    kelas: ["7A", "8B"],
    mapel: ["Informatika", "IPA"]
  },
  kkm: 75,
  tugasMaster: [
    { id: "t1", judul: "Tugas Materi 1", tanggalTugas: "2026-12-21" },
    { id: "t2", judul: "Tugas Materi 2", tanggalTugas: "2026-12-22" }
  ],
  ulanganMaster: [
    { id: "u1", judul: "Ulangan Bab 1" }
  ],
  riwayatSesi: [],
  riwayatArsip: [],
  siswa: [
    { id: 1, no: "01", nama: "Aditya Pratama", status: "H", catatanAbsen: "", statusTugas: {}, nilaiUlangan: {}, tanggalUlangan: {}, riwayatRataUlangan: [] },
    { id: 2, no: "02", nama: "Aulia Rahma", status: "H", catatanAbsen: "", statusTugas: {}, nilaiUlangan: {}, tanggalUlangan: {}, riwayatRataUlangan: [] },
    { id: 3, no: "03", nama: "Bagas Saputra", status: "H", catatanAbsen: "", statusTugas: {}, nilaiUlangan: {}, tanggalUlangan: {}, riwayatRataUlangan: [] }
  ],
  dataKelas: {}
};

function salinDataAwal() {
  return JSON.parse(JSON.stringify(dataAwal));
}

function clamp0100(nilai) {
  return Math.max(0, Math.min(100, nilai));
}

function bersihkanDaftarUnik(daftar, fallback) {
  if (!Array.isArray(daftar)) return [...fallback];
  const unik = Array.from(new Set(daftar.map((x) => String(x ?? "").trim()).filter(Boolean)));
  return unik.length > 0 ? unik : [...fallback];
}

function getDeviceId() {
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = `dev_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

function buatKunciKelas(konteks = state?.konteks) {
  const kelas = String(konteks?.kelas || "default").trim();
  const mapel = String(konteks?.mapel || "default").trim();
  const periode = String(konteks?.periode || "default").trim();
  return `${periode}__${mapel}__${kelas}`;
}

function ambilSnapshotKelasDariState(s) {
  return {
    tugasMaster: JSON.parse(JSON.stringify(s.tugasMaster || [])),
    ulanganMaster: JSON.parse(JSON.stringify(s.ulanganMaster || [])),
    riwayatSesi: JSON.parse(JSON.stringify(s.riwayatSesi || [])),
    siswa: JSON.parse(JSON.stringify(s.siswa || []))
  };
}

function terapkanSnapshotKelasKeState(s, snap) {
  const dasar = salinDataAwal();
  s.tugasMaster = Array.isArray(snap?.tugasMaster) && snap.tugasMaster.length
    ? JSON.parse(JSON.stringify(snap.tugasMaster))
    : JSON.parse(JSON.stringify(dasar.tugasMaster));
  s.ulanganMaster = Array.isArray(snap?.ulanganMaster) && snap.ulanganMaster.length
    ? JSON.parse(JSON.stringify(snap.ulanganMaster))
    : JSON.parse(JSON.stringify(dasar.ulanganMaster));
  s.riwayatSesi = Array.isArray(snap?.riwayatSesi)
    ? JSON.parse(JSON.stringify(snap.riwayatSesi))
    : [];
  s.siswa = Array.isArray(snap?.siswa)
    ? JSON.parse(JSON.stringify(snap.siswa))
    : [];
}

function normalisasiDaftarSiswa(rawSiswa, ulanganMaster, fallbackSiswa) {
  if (!Array.isArray(rawSiswa)) return JSON.parse(JSON.stringify(fallbackSiswa));
  return rawSiswa.map((s, idx) => {
    const rawTugas = s.statusTugas && typeof s.statusTugas === "object" ? s.statusTugas : {};
    const statusTugas = {};
    Object.keys(rawTugas).forEach((k) => {
      const entry = rawTugas[k] || {};
      const status = ["belum", "selesai", "telat"].includes(entry.status) ? entry.status : "belum";
      statusTugas[k] = {
        status,
        tanggalSelesai: entry.tanggalSelesai ? String(entry.tanggalSelesai) : ""
      };
    });

    const rawUlangan = s.nilaiUlangan && typeof s.nilaiUlangan === "object" ? s.nilaiUlangan : {};
    const nilaiUlangan = {};
    Object.keys(rawUlangan).forEach((k) => {
      nilaiUlangan[k] = rawUlangan[k] === undefined || rawUlangan[k] === null ? "" : String(rawUlangan[k]);
    });
    if (Object.keys(nilaiUlangan).length === 0 && s.ulangan !== undefined && s.ulangan !== "") {
      nilaiUlangan[ulanganMaster[0].id] = String(s.ulangan);
    }

    const rawTglUlangan = s.tanggalUlangan && typeof s.tanggalUlangan === "object" ? s.tanggalUlangan : {};
    const tanggalUlangan = {};
    Object.keys(rawTglUlangan).forEach((k) => {
      tanggalUlangan[k] = rawTglUlangan[k] ? String(rawTglUlangan[k]) : "";
    });

    const riwayatRata = Array.isArray(s.riwayatRataUlangan)
      ? s.riwayatRataUlangan.map((n) => Number(n)).filter((n) => !Number.isNaN(n))
      : (Array.isArray(s.riwayatUlangan)
          ? s.riwayatUlangan.map((n) => Number(n)).filter((n) => !Number.isNaN(n))
          : []);

    return {
      id: s.id ?? idx + 1,
      no: String(s.no ?? String(idx + 1).padStart(2, "0")),
      nama: String(s.nama ?? `Siswa ${idx + 1}`),
      status: ["H", "S", "I", "A"].includes(s.status) ? s.status : "H",
      catatanAbsen: String(s.catatanAbsen ?? ""),
      statusTugas,
      nilaiUlangan,
      tanggalUlangan,
      riwayatRataUlangan: riwayatRata
    };
  });
}

function normalisasiState(parsed) {
  const dasar = salinDataAwal();
  if (!parsed || typeof parsed !== "object") return dasar;

  const halamanValid = ["absensi", "tugas", "ulangan", "impor", "capaian"];
  const halamanAktif = halamanValid.includes(parsed.halamanAktif) ? parsed.halamanAktif : dasar.halamanAktif;
  const modeImpor = ["siswa", "nilai-ulangan"].includes(parsed.modeImpor) ? parsed.modeImpor : dasar.modeImpor;

  const masterKonteks = {
    periode: bersihkanDaftarUnik(parsed.masterKonteks?.periode, dasar.masterKonteks.periode),
    kelas: bersihkanDaftarUnik(parsed.masterKonteks?.kelas, dasar.masterKonteks.kelas),
    mapel: bersihkanDaftarUnik(parsed.masterKonteks?.mapel, dasar.masterKonteks.mapel)
  };

  const konteksMerged = { ...dasar.konteks, ...(parsed.konteks || {}) };
  if (konteksMerged.periode && !masterKonteks.periode.includes(konteksMerged.periode)) {
    masterKonteks.periode.push(konteksMerged.periode);
  }
  if (konteksMerged.kelas && !masterKonteks.kelas.includes(konteksMerged.kelas)) {
    masterKonteks.kelas.push(konteksMerged.kelas);
  }
  if (konteksMerged.mapel && !masterKonteks.mapel.includes(konteksMerged.mapel)) {
    masterKonteks.mapel.push(konteksMerged.mapel);
  }

  const tugasMaster = Array.isArray(parsed.tugasMaster) && parsed.tugasMaster.length > 0
    ? parsed.tugasMaster.map((t, idx) => ({
        id: String(t.id ?? `t_${idx + 1}`),
        judul: String(t.judul ?? `Tugas ${idx + 1}`),
        tanggalTugas: String(t.tanggalTugas ?? konteksMerged.tanggal)
      }))
    : dasar.tugasMaster;

  const ulanganMaster = Array.isArray(parsed.ulanganMaster) && parsed.ulanganMaster.length > 0
    ? parsed.ulanganMaster.map((u, idx) => ({
        id: String(u.id ?? `u_${idx + 1}`),
        judul: String(u.judul ?? `Ulangan Bab ${idx + 1}`)
      }))
    : dasar.ulanganMaster;

  const siswaValid = normalisasiDaftarSiswa(parsed.siswa, ulanganMaster, dasar.siswa);
  const riwayatSesiValid = Array.isArray(parsed.riwayatSesi) ? parsed.riwayatSesi : [];

  const dataKelasMerged = {};
  if (parsed.dataKelas && typeof parsed.dataKelas === "object") {
    Object.keys(parsed.dataKelas).forEach((k) => {
      const snap = parsed.dataKelas[k] || {};
      const tMaster = Array.isArray(snap.tugasMaster) && snap.tugasMaster.length > 0
        ? snap.tugasMaster.map((t, idx) => ({
            id: String(t.id ?? `t_${idx + 1}`),
            judul: String(t.judul ?? `Tugas ${idx + 1}`),
            tanggalTugas: String(t.tanggalTugas ?? konteksMerged.tanggal)
          }))
        : JSON.parse(JSON.stringify(tugasMaster));
      const uMaster = Array.isArray(snap.ulanganMaster) && snap.ulanganMaster.length > 0
        ? snap.ulanganMaster.map((u, idx) => ({
            id: String(u.id ?? `u_${idx + 1}`),
            judul: String(u.judul ?? `Ulangan Bab ${idx + 1}`)
          }))
        : JSON.parse(JSON.stringify(ulanganMaster));
      dataKelasMerged[k] = {
        tugasMaster: tMaster,
        ulanganMaster: uMaster,
        riwayatSesi: Array.isArray(snap.riwayatSesi) ? snap.riwayatSesi : [],
        siswa: normalisasiDaftarSiswa(snap.siswa, uMaster, [])
      };
    });
  }

  const kunciAktif = `${konteksMerged.periode}__${konteksMerged.mapel}__${konteksMerged.kelas}`;
  if (!dataKelasMerged[kunciAktif]) {
    dataKelasMerged[kunciAktif] = {
      tugasMaster: JSON.parse(JSON.stringify(tugasMaster)),
      ulanganMaster: JSON.parse(JSON.stringify(ulanganMaster)),
      riwayatSesi: JSON.parse(JSON.stringify(riwayatSesiValid)),
      siswa: JSON.parse(JSON.stringify(siswaValid))
    };
  }

  const aktifSnap = dataKelasMerged[kunciAktif];

  return {
    version: SCHEMA_VERSION,
    halamanAktif,
    modeImpor,
    updatedAt: String(parsed.updatedAt ?? ""),
    updatedBy: String(parsed.updatedBy ?? ""),
    konteks: konteksMerged,
    masterKonteks,
    kkm: clamp0100(Number(parsed.kkm ?? dasar.kkm) || 0),
    tugasMaster: aktifSnap.tugasMaster,
    ulanganMaster: aktifSnap.ulanganMaster,
    riwayatSesi: aktifSnap.riwayatSesi,
    riwayatArsip: Array.isArray(parsed.riwayatArsip) ? parsed.riwayatArsip : [],
    siswa: aktifSnap.siswa,
    dataKelas: dataKelasMerged
  };
}

function muatState() {
  try {
    const utama = localStorage.getItem(STORAGE_KEY);
    if (utama) return normalisasiState(JSON.parse(utama));

    for (const keyLama of LEGACY_KEYS) {
      const rawLama = localStorage.getItem(keyLama);
      if (rawLama) {
        const migrasi = normalisasiState(JSON.parse(rawLama));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(migrasi));
        return migrasi;
      }
    }
    return salinDataAwal();
  } catch {
    return salinDataAwal();
  }
}

function tulisStateLokalSaja() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function isPendingPush() {
  return localStorage.getItem(PENDING_PUSH_KEY) === "1";
}

function setPendingPush(nilai) {
  localStorage.setItem(PENDING_PUSH_KEY, nilai ? "1" : "0");
  renderIndikatorCloud();
}

function simpanState() {
  state.updatedAt = new Date().toISOString();
  state.updatedBy = getDeviceId();
  if (!state.dataKelas || typeof state.dataKelas !== "object") {
    state.dataKelas = {};
  }
  state.dataKelas[buatKunciKelas(state.konteks)] = ambilSnapshotKelasDariState(state);
  tulisStateLokalSaja();
  setPendingPush(true);
}

let state = muatState();
const statusKode = ["H", "S", "I", "A"];

// Elemen DOM
const selectHalamanEl = document.getElementById("select-halaman");
const tabButtons = Array.from(document.querySelectorAll(".tab-btn"));
const pageSections = Array.from(document.querySelectorAll("[data-page-section]"));
const selectModeImporEl = document.getElementById("select-mode-impor");
const panelImporSiswaEl = document.getElementById("panel-impor-siswa");
const panelImporUlanganEl = document.getElementById("panel-impor-ulangan");

const badgeKoneksi = document.getElementById("badge-koneksi");
const badgeSync = document.getElementById("badge-sync");

const periodeEl = document.getElementById("periode");
const kelasEl = document.getElementById("kelas");
const mapelEl = document.getElementById("mapel");
const tanggalEl = document.getElementById("tanggal");
const infoKonteksEl = document.getElementById("info-konteks");
const kkmInputEl = document.getElementById("kkm-input");

const btnToggleMasterKonteks = document.getElementById("btn-toggle-master-konteks");
const panelMasterKonteks = document.getElementById("panel-master-konteks");
const textareaMasterPeriode = document.getElementById("textarea-master-periode");
const textareaMasterKelas = document.getElementById("textarea-master-kelas");
const textareaMasterMapel = document.getElementById("textarea-master-mapel");
const inputPeriodeBaru = document.getElementById("input-periode-baru");
const checkboxBersihkanNilaiArsip = document.getElementById("checkbox-bersihkan-nilai-arsip");
const btnArsipkanGantiPeriode = document.getElementById("btn-arsipkan-ganti-periode");
const btnSimpanMasterKonteks = document.getElementById("btn-simpan-master-konteks");

const textareaExcelEl = document.getElementById("textarea-excel-siswa");
const selectModeSiswaEl = document.getElementById("select-mode-siswa");
const btnTerapkanSiswaEl = document.getElementById("btn-terapkan-siswa");
const btnImporCsvEl = document.getElementById("btn-impor-csv");
const inputFileCsvEl = document.getElementById("input-file-csv");
const btnUnduhTemplateCsvEl = document.getElementById("btn-unduh-template-csv");

const btnMasterTambahTugasEl = document.getElementById("btn-master-tambah-tugas");
const btnMasterTambahUlanganEl = document.getElementById("btn-master-tambah-ulangan");
const selectTargetUlanganEl = document.getElementById("select-target-ulangan");
const inputTglImporUlanganEl = document.getElementById("input-tgl-impor-ulangan");
const btnUnduhTemplateUlanganEl = document.getElementById("btn-unduh-template-ulangan");
const btnFileNilaiUlanganEl = document.getElementById("btn-file-nilai-ulangan");
const inputFileNilaiUlanganEl = document.getElementById("input-file-nilai-ulangan");
const textareaImporUlanganEl = document.getElementById("textarea-impor-ulangan");
const btnTerapkanNilaiUlanganEl = document.getElementById("btn-terapkan-nilai-ulangan");

const ringkasanEl = document.getElementById("ringkasan-absen");
const daftarAbsensiEl = document.getElementById("daftar-absensi");
const daftarTugasEl = document.getElementById("daftar-tugas");
const daftarUlanganEl = document.getElementById("daftar-ulangan");
const daftarCapaianEl = document.getElementById("daftar-capaian");

const infoRiwayatEl = document.getElementById("info-riwayat");
const statusSimpanEl = document.getElementById("status-simpan");
const btnSemuaHadir = document.getElementById("btn-semua-hadir");
const btnSimpanSesi = document.getElementById("btn-simpan-sesi");
const btnUndoSesi = document.getElementById("btn-undo-sesi");
const btnEksporCsv = document.getElementById("btn-ekspor-csv");
const btnEksporLengkapKelas = document.getElementById("btn-ekspor-lengkap-kelas");
const btnEksporLengkapSemua = document.getElementById("btn-ekspor-lengkap-semua");

// Ekspor Per Kelas (Per Bagian)
const btnEksporKelasAbsensi = document.getElementById("btn-ekspor-kelas-absensi");
const btnEksporKelasTugas = document.getElementById("btn-ekspor-kelas-tugas");
const btnEksporKelasUlangan = document.getElementById("btn-ekspor-kelas-ulangan");
const btnEksporKelasCapaian = document.getElementById("btn-ekspor-kelas-capaian");
const btnEksporKelasRekap = document.getElementById("btn-ekspor-kelas-rekap");

// Ekspor Semua Kelas (Per Bagian)
const btnEksporSemuaAbsensi = document.getElementById("btn-ekspor-semua-absensi");
const btnEksporSemuaTugas = document.getElementById("btn-ekspor-semua-tugas");
const btnEksporSemuaUlangan = document.getElementById("btn-ekspor-semua-ulangan");
const btnEksporSemuaCapaian = document.getElementById("btn-ekspor-semua-capaian");
const btnEksporSemuaRekap = document.getElementById("btn-ekspor-semua-rekap");
const btnEksporJson = document.getElementById("btn-ekspor-json");
const btnImporJson = document.getElementById("btn-impor-json");
const inputFileJson = document.getElementById("input-file-json");

const btnPushCloud = document.getElementById("btn-push-cloud");
const btnPullCloud = document.getElementById("btn-pull-cloud");

const btnDropdownAksi = document.getElementById("btn-dropdown-aksi");
const menuDropdownAksi = document.getElementById("menu-dropdown-aksi");
const btnBukaModalReset = document.getElementById("btn-buka-modal-reset");
const modalResetData = document.getElementById("modal-reset-data");
const btnBatalReset = document.getElementById("btn-batal-reset");
const btnKonfirmasiReset = document.getElementById("btn-konfirmasi-reset");

function renderIndikatorCloud() {
  const online = navigator.onLine;
  if (badgeKoneksi) {
    badgeKoneksi.className = `status-pill ${online ? "status-online" : "status-offline"}`;
    badgeKoneksi.innerHTML = `<span class="dot" aria-hidden="true"></span><span>${online ? "Online" : "Offline"}</span>`;
  }

  if (badgeSync) {
    if (isPendingPush()) {
      badgeSync.className = "status-pill status-pending";
      badgeSync.textContent = "Belum di-push";
      badgeSync.title = "Ada perubahan lokal yang belum dikirim ke Google Sheets";
    } else {
      badgeSync.className = "status-pill status-synced";
      badgeSync.textContent = "Tersinkron";
      badgeSync.title = "Data lokal selaras dengan sinkronisasi terakhir";
    }
  }
}

function isiSelect(selectEl, daftar, nilaiAktif) {
  if (!selectEl) return nilaiAktif || "";
  const bersih = bersihkanDaftarUnik(daftar, []);
  selectEl.innerHTML = "";
  bersih.forEach((item) => {
    const opt = document.createElement("option");
    opt.value = item;
    opt.textContent = item;
    selectEl.appendChild(opt);
  });
  if (nilaiAktif && bersih.includes(nilaiAktif)) {
    selectEl.value = nilaiAktif;
  } else if (bersih.length > 0) {
    selectEl.value = bersih[0];
  }
  return selectEl.value;
}

function renderOpsiKonteks() {
  state.konteks.periode = isiSelect(periodeEl, state.masterKonteks.periode, state.konteks.periode);
  state.konteks.kelas = isiSelect(kelasEl, state.masterKonteks.kelas, state.konteks.kelas);
  state.konteks.mapel = isiSelect(mapelEl, state.masterKonteks.mapel, state.konteks.mapel);
}

function setHalaman(halaman) {
  state.halamanAktif = halaman;
  tulisStateLokalSaja();
  if (selectHalamanEl) selectHalamanEl.value = halaman;
  tabButtons.forEach((btn) => btn.classList.toggle("aktif", btn.dataset.page === halaman));
  pageSections.forEach((sec) => sec.classList.toggle("hidden", sec.dataset.pageSection !== halaman));
}

function setModeImpor(mode) {
  state.modeImpor = mode;
  tulisStateLokalSaja();
  if (selectModeImporEl) selectModeImporEl.value = mode;
  panelImporSiswaEl?.classList.toggle("hidden", mode !== "siswa");
  panelImporUlanganEl?.classList.toggle("hidden", mode !== "nilai-ulangan");
}

function sinkronDropdownTargetUlangan() {
  if (!selectTargetUlanganEl) return;
  const prev = selectTargetUlanganEl.value;
  selectTargetUlanganEl.innerHTML = "";
  state.ulanganMaster.forEach((u) => {
    const opt = document.createElement("option");
    opt.value = u.id;
    opt.textContent = u.judul;
    selectTargetUlanganEl.appendChild(opt);
  });
  if (prev && state.ulanganMaster.some((u) => u.id === prev)) {
    selectTargetUlanganEl.value = prev;
  }
  if (inputTglImporUlanganEl && !inputTglImporUlanganEl.value) {
    inputTglImporUlanganEl.value = state.konteks.tanggal;
  }
}

function tambahKolomTugas() {
  const nomor = state.tugasMaster.length + 1;
  state.tugasMaster.push({
    id: `t_${Date.now()}_${nomor}`,
    judul: `Tugas Materi ${nomor}`,
    tanggalTugas: state.konteks.tanggal || new Date().toISOString().slice(0, 10)
  });
  simpanState();
  renderTugas();
  renderCapaian();
  statusSimpanEl.textContent = `Kolom tugas baru ditambahkan (${state.tugasMaster.length} tugas total).`;
}

function tambahKolomUlangan() {
  const nomor = state.ulanganMaster.length + 1;
  state.ulanganMaster.push({
    id: `u_${Date.now()}_${nomor}`,
    judul: `Ulangan Bab ${nomor}`
  });
  simpanState();
  sinkronDropdownTargetUlangan();
  renderUlangan();
  renderCapaian();
  statusSimpanEl.textContent = `Kolom ulangan baru ditambahkan (${state.ulanganMaster.length} ulangan total).`;
}

function sinkronJudulKolomDiLayar(tipe, kolomId, judulBaru) {
  const attr = tipe === "tugas" ? "data-judul-tugas-id" : "data-judul-ulangan-id";
  const targetContainer = tipe === "tugas" ? daftarTugasEl : daftarUlanganEl;
  targetContainer?.querySelectorAll(`[${attr}="${kolomId}"]`).forEach((input) => {
    if (document.activeElement !== input) input.value = judulBaru;
  });
  if (tipe === "ulangan" && selectTargetUlanganEl) {
    const opt = selectTargetUlanganEl.querySelector(`option[value="${kolomId}"]`);
    if (opt) opt.textContent = judulBaru;
  }
}

function deteksiTargetUlanganOtomatis(teks, namaFile = "") {
  const gabungan = `${namaFile} ${String(teks || "").split(/\r?\n/)[0] || ""}`.toLowerCase();
  const cocok = state.ulanganMaster.find((u) => {
    const judul = u.judul.trim().toLowerCase();
    return judul && gabungan.includes(judul);
  });
  if (cocok) return cocok.id;

  const matchBab = gabungan.match(/\bbab\s*(\d+)\b/);
  if (matchBab) {
    const byBab = state.ulanganMaster.find((u) => u.judul.toLowerCase().includes(`bab ${matchBab[1]}`));
    if (byBab) return byBab.id;
  }
  return selectTargetUlanganEl?.value || state.ulanganMaster[0]?.id || "";
}

function parseSkorKe0100(raw) {
  const s = String(raw ?? "").trim().replace(",", ".");
  if (!s) return null;

  const frac = s.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  if (frac) {
    const dpt = Number(frac[1]);
    const maks = Number(frac[2]);
    if (maks > 0 && !Number.isNaN(dpt)) return clamp0100(Number(((dpt / maks) * 100).toFixed(1)));
  }

  const n = Number(s.replace("%", ""));
  if (!Number.isNaN(n) && n >= 0 && n <= 100) return clamp0100(n);
  return null;
}

function parseNilaiUlanganForm(teks) {
  const barisList = String(teks || "").split(/\r?\n/).map((b) => b.trim()).filter(Boolean);
  const entri = [];

  barisList.forEach((baris, idx) => {
    let kolom = baris.includes("\t") ? baris.split("\t") : baris.split(",");
    kolom = kolom.map((k) => k.replace(/^["']|["']$/g, "").trim());
    if (kolom.length < 2) return;

    const c0 = kolom[0].toLowerCase();
    if (idx === 0 && (c0 === "no" || c0 === "nama" || c0 === "email" || c0 === "timestamp" || c0.includes("waktu"))) return;

    let kandidatNama = kolom[0];
    if (kolom.length >= 3 && (c0.includes("/") || c0.includes("-") || c0.includes(":"))) {
      kandidatNama = kolom[2] || kolom[1];
    }

    let nilaiAngka = null;
    for (let i = kolom.length - 1; i >= 1; i -= 1) {
      const skor = parseSkorKe0100(kolom[i]);
      if (skor !== null) {
        nilaiAngka = skor;
        break;
      }
    }
    if (nilaiAngka === null) return;

    const kunci = String(kandidatNama || "").trim();
    const isNo = /^\d+$/.test(kunci);
    entri.push({
      no: isNo ? kunci.padStart(2, "0") : "",
      nama: isNo ? "" : kunci.toLowerCase(),
      nilai: nilaiAngka
    });
  });

  return entri;
}

function terapkanNilaiUlanganDariForm(ulanganId, teks, tanggalDefault) {
  if (!ulanganId) return;
  const entri = parseNilaiUlanganForm(teks);
  if (entri.length === 0) {
    statusSimpanEl.textContent = "Tidak ada baris nilai valid yang ditemukan untuk diimpor.";
    return;
  }

  let cocokCount = 0;
  const tidakCocok = [];
  entri.forEach((item) => {
    const siswa = state.siswa.find((s) =>
      (item.nama && s.nama.trim().toLowerCase() === item.nama) ||
      (item.no && String(s.no).trim() === item.no)
    );
    if (!siswa) {
      tidakCocok.push(item.nama || item.no);
      return;
    }
    siswa.nilaiUlangan[ulanganId] = String(item.nilai);
    if (tanggalDefault) siswa.tanggalUlangan[ulanganId] = tanggalDefault;
    cocokCount += 1;
  });

  simpanState();
  renderUlangan();
  renderCapaian();
  const judulUlangan = state.ulanganMaster.find((u) => u.id === ulanganId)?.judul || "Ulangan";
  const infoLewat = tidakCocok.length > 0 ? ` (${tidakCocok.length} tidak cocok: ${tidakCocok.slice(0, 3).join(", ")})` : "";
  statusSimpanEl.textContent = `Impor ${judulUlangan}: ${cocokCount} nilai masuk (tgl ${tanggalDefault || "-"})${infoLewat}.`;
}

function hitungRataUlanganSiswa(siswa) {
  const angka = [];
  state.ulanganMaster.forEach((u) => {
    const raw = siswa.nilaiUlangan?.[u.id];
    if (raw !== undefined && raw !== "" && !Number.isNaN(Number(raw))) angka.push(clamp0100(Number(raw)));
  });
  if (angka.length === 0) return null;
  return Number((angka.reduce((a, b) => a + b, 0) / angka.length).toFixed(1));
}

function ringkasTugasSiswa(siswa) {
  let selesai = 0;
  let telat = 0;
  const kurangJudul = [];

  state.tugasMaster.forEach((tugas) => {
    const entry = siswa.statusTugas?.[tugas.id] || { status: "belum", tanggalSelesai: "" };
    if (entry.status === "selesai") selesai += 1;
    else if (entry.status === "telat") {
      selesai += 1;
      telat += 1;
    } else kurangJudul.push(tugas.judul);
  });

  return { total: state.tugasMaster.length, selesai, telat, kurangJudul };
}

function formatDeltaUlangan(rataSekarang, riwayat) {
  if (rataSekarang === null || !Array.isArray(riwayat) || riwayat.length === 0) {
    return { teks: "Belum ada pembanding", kelas: "delta-sama" };
  }
  const selisih = Number((rataSekarang - Number(riwayat[riwayat.length - 1])).toFixed(1));
  if (selisih > 0) return { teks: `Naik +${selisih}`, kelas: "delta-naik" };
  if (selisih < 0) return { teks: `Turun ${selisih}`, kelas: "delta-turun" };
  return { teks: "Tetap 0.0", kelas: "delta-sama" };
}

function evaluasiCapaianSiswa(siswa) {
  const kkm = Number(state.kkm) || 75;
  const tugasInfo = ringkasTugasSiswa(siswa);
  const rataUlangan = hitungRataUlanganSiswa(siswa);
  const rataStr = rataUlangan === null ? "-" : rataUlangan.toFixed(1);
  const delta = formatDeltaUlangan(rataUlangan, siswa.riwayatRataUlangan);

  let badgeKelas = "badge-kurang";
  let statusTeks = "Perlu Tindak Lanjut";
  let infoKkm = `Target KKM ${kkm}`;
  let selisihKkm = "";

  if (rataUlangan !== null) {
    const diff = Number((rataUlangan - kkm).toFixed(1));
    selisihKkm = diff >= 0 ? `+${diff}` : `${diff}`;
    if (diff >= 0 && tugasInfo.kurangJudul.length === 0) {
      badgeKelas = "badge-aman";
      statusTeks = "Tuntas / Aman";
      infoKkm = `Lebih +${diff} dari KKM`;
    } else if (diff >= -10) {
      badgeKelas = "badge-kurang";
      statusTeks = tugasInfo.kurangJudul.length > 0 ? "Kurang Tugas" : "Perlu Tambahan";
      infoKkm = diff >= 0 ? `Lebih +${diff} dari KKM` : `Kurang ${Math.abs(diff)} ke KKM`;
    } else {
      badgeKelas = "badge-kritis";
      statusTeks = "Prioritas Remed";
      infoKkm = `Kurang ${Math.abs(diff)} ke KKM`;
    }
  } else if (tugasInfo.kurangJudul.length === 0 && tugasInfo.total > 0) {
    badgeKelas = "badge-aman";
    statusTeks = "Tugas Lengkap";
  } else {
    statusTeks = "Ada Kekurangan";
  }

  const rincianUlangan = state.ulanganMaster
    .map((u) => {
      const val = siswa.nilaiUlangan?.[u.id];
      const tgl = siswa.tanggalUlangan?.[u.id];
      const skor = val === "" || val === undefined ? "-" : clamp0100(Number(val));
      const tglLabel = skor !== "-" && tgl ? ` (${tgl})` : "";
      return `${u.judul}: ${skor}${tglLabel}`;
    })
    .join(" | ");

  return { kkm, tugasInfo, rataStr, delta, badgeKelas, statusTeks, infoKkm, selisihKkm, rincianUlangan };
}

function parseDaftarSiswaExcel(teks) {
  const barisList = String(teks || "").split(/\r?\n/).map((b) => b.trim()).filter(Boolean);
  const hasil = [];
  barisList.forEach((baris, idx) => {
    let kolom = baris.includes("\t") ? baris.split("\t") : baris.split(",");
    kolom = kolom.map((k) => k.replace(/^["']|["']$/g, "").trim());
    const col0Lower = (kolom[0] || "").toLowerCase();
    const col1Lower = (kolom[1] || "").toLowerCase();
    if (idx === 0 && (col0Lower === "no" || col0Lower === "absen") && col1Lower.includes("nama")) return;

    let no = "";
    let nama = "";
    if (kolom.length >= 2 && /^\d+$/.test(kolom[0])) {
      no = kolom[0].padStart(2, "0");
      nama = kolom.slice(1).join(" ").trim();
    } else {
      no = String(idx + 1).padStart(2, "0");
      nama = kolom.join(" ").trim();
    }
    if (nama) hasil.push({ no, nama });
  });
  return hasil;
}

function terapkanDaftarSiswa(daftarBaru, mode) {
  if (!Array.isArray(daftarBaru) || daftarBaru.length === 0) {
    statusSimpanEl.textContent = "Daftar siswa kosong—tidak ada perubahan.";
    return;
  }
  const petaLamaNama = new Map(state.siswa.map((s) => [s.nama.trim().toLowerCase(), s]));
  const petaLamaNo = new Map(state.siswa.map((s) => [String(s.no).trim(), s]));
  let maxId = state.siswa.reduce((acc, s) => Math.max(acc, Number(s.id) || 0), 0);

  state.siswa = daftarBaru.map((item, idx) => {
    const cocok = mode === "gabung"
      ? (petaLamaNama.get(item.nama.toLowerCase()) || petaLamaNo.get(item.no))
      : null;
    if (cocok) return { ...cocok, no: item.no || String(idx + 1).padStart(2, "0"), nama: item.nama };
    maxId += 1;
    return {
      id: maxId,
      no: item.no || String(idx + 1).padStart(2, "0"),
      nama: item.nama,
      status: "H",
      catatanAbsen: "",
      statusTugas: {},
      nilaiUlangan: {},
      tanggalUlangan: {},
      riwayatRataUlangan: []
    };
  });

  simpanState();
  renderSemua();
  statusSimpanEl.textContent = `Daftar siswa diperbarui (${state.siswa.length} siswa, mode: ${mode}).`;
}

function escapeCsvCell(nilai) {
  const teks = String(nilai ?? "");
  const aman = /^[=+\-@]/.test(teks) ? `'${teks}` : teks;
  return `"${aman.replace(/"/g, '""')}"`;
}

function buatNamaFile(prefix, ext) {
  const amanKelas = String(state.konteks.kelas || "kelas").replace(/[^a-zA-Z0-9_-]/g, "");
  const amanMapel = String(state.konteks.mapel || "mapel").replace(/[^a-zA-Z0-9_-]/g, "");
  const tgl = state.konteks.tanggal || "rekap";
  return `${prefix}-${amanKelas}-${amanMapel}-${tgl}.${ext}`;
}

function unduhFile(konten, namaFile, mimeType) {
  const blob = new Blob([konten], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = namaFile;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sinkronFormKonteks() {
  renderOpsiKonteks();
  if (tanggalEl) tanggalEl.value = state.konteks.tanggal;
  if (kkmInputEl) kkmInputEl.value = state.kkm;
  if (textareaExcelEl) textareaExcelEl.value = state.siswa.map((s) => `${s.no}\t${s.nama}`).join("\n");
  sinkronDropdownTargetUlangan();
  setHalaman(state.halamanAktif);
  setModeImpor(state.modeImpor);
}

function renderKonteks() {
  if (!infoKonteksEl) return;
  infoKonteksEl.textContent =
    `Unna's Class • ${state.konteks.periode} | Kelas ${state.konteks.kelas} | ${state.konteks.mapel} | ${state.konteks.tanggal} | ${state.tugasMaster.length} Tugas | ${state.ulanganMaster.length} Ulangan | KKM ${state.kkm}`;
}

function renderRingkasanAbsen() {
  if (!ringkasanEl) return;
  const hitung = { H: 0, S: 0, I: 0, A: 0 };
  state.siswa.forEach((s) => { hitung[s.status] = (hitung[s.status] || 0) + 1; });
  ringkasanEl.textContent = `Hadir: ${hitung.H} | Sakit: ${hitung.S} | Izin: ${hitung.I} | Alpha: ${hitung.A}`;
}

function renderAbsensi() {
  if (!daftarAbsensiEl) return;
  daftarAbsensiEl.innerHTML = "";
  state.siswa.forEach((siswa) => {
    const item = document.createElement("div");
    item.className = "siswa-item";

    const atas = document.createElement("div");
    atas.className = "siswa-baris-atas";
    const nama = document.createElement("span");
    nama.className = "siswa-nama";
    nama.textContent = `${siswa.no}. ${siswa.nama}`;

    const group = document.createElement("div");
    group.className = "status-group";
    statusKode.forEach((kode) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `status-btn ${siswa.status === kode ? "aktif" : ""}`;
      btn.textContent = kode;
      btn.addEventListener("click", () => {
        siswa.status = kode;
        simpanState();
        renderAbsensi();
        renderRingkasanAbsen();
      });
      group.appendChild(btn);
    });

    const catatan = document.createElement("input");
    catatan.type = "text";
    catatan.placeholder = "Catatan absen (mis. surat dokter / izin)";
    catatan.value = siswa.catatanAbsen || "";
    catatan.addEventListener("input", (e) => {
      siswa.catatanAbsen = e.target.value;
      simpanState();
    });

    atas.append(nama, group);
    item.append(atas, catatan);
    daftarAbsensiEl.appendChild(item);
  });
}

function renderTugas() {
  if (!daftarTugasEl) return;
  daftarTugasEl.innerHTML = "";
  state.siswa.forEach((siswa) => {
    const item = document.createElement("div");
    item.className = "siswa-item";
    const infoRingkas = ringkasTugasSiswa(siswa);

    const atas = document.createElement("div");
    atas.className = "siswa-baris-atas";
    const nama = document.createElement("span");
    nama.className = "siswa-nama";
    nama.textContent = `${siswa.no}. ${siswa.nama}`;

    const aksiKanan = document.createElement("div");
    aksiKanan.className = "siswa-aksi-kolom";
    const ringkasSpan = document.createElement("span");
    ringkasSpan.className = "ringkas-tugas-siswa";
    ringkasSpan.textContent = `Terpenuhi: ${infoRingkas.selesai}/${infoRingkas.total}`;
    const btnAddTugas = document.createElement("button");
    btnAddTugas.type = "button";
    btnAddTugas.className = "btn-mini";
    btnAddTugas.textContent = "+ Tugas";
    btnAddTugas.addEventListener("click", tambahKolomTugas);
    aksiKanan.append(ringkasSpan, btnAddTugas);
    atas.append(nama, aksiKanan);

    const gridTugas = document.createElement("div");
    gridTugas.className = "kolom-scroll-grid";

    state.tugasMaster.forEach((tugas) => {
      const entry = siswa.statusTugas?.[tugas.id] || { status: "belum", tanggalSelesai: "" };
      const box = document.createElement("div");
      box.className = "item-kolom-card";

      const judulRow = document.createElement("div");
      judulRow.className = "judul-edit-row";
      const inputJudulTugas = document.createElement("input");
      inputJudulTugas.type = "text";
      inputJudulTugas.className = "judul-edit-input";
      inputJudulTugas.dataset.judulTugasId = tugas.id;
      inputJudulTugas.value = tugas.judul;
      inputJudulTugas.addEventListener("input", (e) => {
        tugas.judul = e.target.value;
        simpanState();
        sinkronJudulKolomDiLayar("tugas", tugas.id, tugas.judul);
      });

      const btnHapusTugas = document.createElement("button");
      btnHapusTugas.type = "button";
      btnHapusTugas.className = "btn-hapus-kolom";
      btnHapusTugas.textContent = "×";
      btnHapusTugas.disabled = state.tugasMaster.length <= 1;
      btnHapusTugas.addEventListener("click", () => {
        if (!confirm(`Hapus kolom "${tugas.judul}" dari semua siswa?`)) return;
        state.tugasMaster = state.tugasMaster.filter((t) => t.id !== tugas.id);
        simpanState();
        renderTugas();
        renderCapaian();
      });
      judulRow.append(inputJudulTugas, btnHapusTugas);

      const kontrolRow = document.createElement("div");
      kontrolRow.className = "tugas-kontrol-row";
      const selectStatus = document.createElement("select");
      selectStatus.className = "tugas-select";
      [
        { value: "belum", label: "Belum" },
        { value: "selesai", label: "Selesai" },
        { value: "telat", label: "Telat" }
      ].forEach((opt) => {
        const option = document.createElement("option");
        option.value = opt.value;
        option.textContent = opt.label;
        if (entry.status === opt.value) option.selected = true;
        selectStatus.appendChild(option);
      });

      const tglInput = document.createElement("input");
      tglInput.type = "date";
      tglInput.className = "tugas-tgl-input";
      tglInput.value = entry.tanggalSelesai || "";
      tglInput.disabled = entry.status === "belum";

      const noteSpan = document.createElement("div");
      noteSpan.className = "tugas-status-note";
      function refreshNote() {
        const cur = siswa.statusTugas?.[tugas.id] || { status: "belum", tanggalSelesai: "" };
        if (cur.status === "belum") {
          noteSpan.className = "tugas-status-note tag-belum";
          noteSpan.textContent = "Belum — bisa ditandai kapan saja";
        } else if (cur.status === "telat") {
          noteSpan.className = "tugas-status-note tag-telat";
          noteSpan.textContent = `Telat (${cur.tanggalSelesai || "-"})`;
        } else {
          noteSpan.className = "tugas-status-note tag-selesai";
          noteSpan.textContent = `Selesai (${cur.tanggalSelesai || "-"})`;
        }
      }
      refreshNote();

      selectStatus.addEventListener("change", () => {
        const nilaiBaru = selectStatus.value;
        const tglDefault = state.konteks.tanggal || new Date().toISOString().slice(0, 10);
        const tglSelesai = nilaiBaru === "belum" ? "" : (tglInput.value || tglDefault);
        siswa.statusTugas[tugas.id] = { status: nilaiBaru, tanggalSelesai: tglSelesai };
        tglInput.disabled = nilaiBaru === "belum";
        tglInput.value = tglSelesai;
        simpanState();
        refreshNote();
        const r = ringkasTugasSiswa(siswa);
        ringkasSpan.textContent = `Terpenuhi: ${r.selesai}/${r.total}`;
        renderCapaian();
      });

      tglInput.addEventListener("change", () => {
        const curStatus = selectStatus.value === "belum" ? "selesai" : selectStatus.value;
        selectStatus.value = curStatus;
        siswa.statusTugas[tugas.id] = { status: curStatus, tanggalSelesai: tglInput.value };
        simpanState();
        refreshNote();
        renderCapaian();
      });

      kontrolRow.append(selectStatus, tglInput);
      box.append(judulRow, kontrolRow, noteSpan);
      gridTugas.appendChild(box);
    });

    item.append(atas, gridTugas);
    daftarTugasEl.appendChild(item);
  });
}

function renderUlangan() {
  if (!daftarUlanganEl) return;
  daftarUlanganEl.innerHTML = "";
  state.siswa.forEach((siswa) => {
    const item = document.createElement("div");
    item.className = "siswa-item";
    const rata = hitungRataUlanganSiswa(siswa);

    const atas = document.createElement("div");
    atas.className = "siswa-baris-atas";
    const nama = document.createElement("span");
    nama.className = "siswa-nama";
    nama.textContent = `${siswa.no}. ${siswa.nama}`;

    const aksiKanan = document.createElement("div");
    aksiKanan.className = "siswa-aksi-kolom";
    const rataSpan = document.createElement("span");
    rataSpan.className = "ringkas-tugas-siswa";
    rataSpan.textContent = `Rata Ulangan: ${rata === null ? "-" : rata}`;
    const btnAddUlangan = document.createElement("button");
    btnAddUlangan.type = "button";
    btnAddUlangan.className = "btn-mini";
    btnAddUlangan.textContent = "+ Ulangan";
    btnAddUlangan.addEventListener("click", tambahKolomUlangan);
    aksiKanan.append(rataSpan, btnAddUlangan);
    atas.append(nama, aksiKanan);

    const gridUlangan = document.createElement("div");
    gridUlangan.className = "kolom-scroll-grid";

    state.ulanganMaster.forEach((ulangan) => {
      const nilaiVal = siswa.nilaiUlangan?.[ulangan.id] ?? "";
      const tglVal = siswa.tanggalUlangan?.[ulangan.id] ?? "";

      const box = document.createElement("div");
      box.className = "item-kolom-card";

      const judulRow = document.createElement("div");
      judulRow.className = "judul-edit-row";
      const inputJudulUlangan = document.createElement("input");
      inputJudulUlangan.type = "text";
      inputJudulUlangan.className = "judul-edit-input";
      inputJudulUlangan.dataset.judulUlanganId = ulangan.id;
      inputJudulUlangan.value = ulangan.judul;
      inputJudulUlangan.addEventListener("input", (e) => {
        ulangan.judul = e.target.value;
        simpanState();
        sinkronJudulKolomDiLayar("ulangan", ulangan.id, ulangan.judul);
      });

      const btnHapusUlangan = document.createElement("button");
      btnHapusUlangan.type = "button";
      btnHapusUlangan.className = "btn-hapus-kolom";
      btnHapusUlangan.textContent = "×";
      btnHapusUlangan.disabled = state.ulanganMaster.length <= 1;
      btnHapusUlangan.addEventListener("click", () => {
        if (!confirm(`Hapus kolom "${ulangan.judul}" dari semua siswa?`)) return;
        state.ulanganMaster = state.ulanganMaster.filter((u) => u.id !== ulangan.id);
        simpanState();
        sinkronDropdownTargetUlangan();
        renderUlangan();
        renderCapaian();
      });
      judulRow.append(inputJudulUlangan, btnHapusUlangan);

      const nilaiRow = document.createElement("div");
      nilaiRow.className = "ulangan-nilai-row";
      const inputNilai = document.createElement("input");
      inputNilai.type = "number";
      inputNilai.min = "0";
      inputNilai.max = "100";
      inputNilai.placeholder = "Nilai";
      inputNilai.className = "ulangan-nilai-input";
      inputNilai.value = nilaiVal;

      const inputTglUlangan = document.createElement("input");
      inputTglUlangan.type = "date";
      inputTglUlangan.className = "tugas-tgl-input";
      inputTglUlangan.value = tglVal;

      const noteUlangan = document.createElement("div");
      noteUlangan.className = "tugas-status-note";
      function refreshNoteUlangan() {
        const curVal = siswa.nilaiUlangan?.[ulangan.id] ?? "";
        const curTgl = siswa.tanggalUlangan?.[ulangan.id] ?? "";
        if (curVal === "") {
          noteUlangan.className = "tugas-status-note tag-belum";
          noteUlangan.textContent = "Belum ada nilai (susulan / belum ikut)";
        } else {
          noteUlangan.className = "tugas-status-note tag-selesai";
          noteUlangan.textContent = `Selesai: ${curTgl || state.konteks.tanggal}`;
        }
      }
      refreshNoteUlangan();

      inputNilai.addEventListener("input", (e) => {
        const val = e.target.value;
        siswa.nilaiUlangan[ulangan.id] = val;
        if (val !== "" && !siswa.tanggalUlangan[ulangan.id]) {
          siswa.tanggalUlangan[ulangan.id] = state.konteks.tanggal;
          inputTglUlangan.value = siswa.tanggalUlangan[ulangan.id];
        }
        simpanState();
        refreshNoteUlangan();
        const rt = hitungRataUlanganSiswa(siswa);
        rataSpan.textContent = `Rata Ulangan: ${rt === null ? "-" : rt}`;
        renderCapaian();
      });

      inputNilai.addEventListener("blur", () => {
        const cur = siswa.nilaiUlangan[ulangan.id];
        if (cur === "") return;
        const clamped = clamp0100(Number(cur));
        if (!Number.isNaN(clamped)) {
          siswa.nilaiUlangan[ulangan.id] = String(clamped);
          inputNilai.value = siswa.nilaiUlangan[ulangan.id];
          simpanState();
          renderCapaian();
        }
      });

      inputTglUlangan.addEventListener("change", () => {
        siswa.tanggalUlangan[ulangan.id] = inputTglUlangan.value;
        simpanState();
        refreshNoteUlangan();
        renderCapaian();
      });

      nilaiRow.append(inputNilai, inputTglUlangan);
      box.append(judulRow, nilaiRow, noteUlangan);
      gridUlangan.appendChild(box);
    });

    item.append(atas, gridUlangan);
    daftarUlanganEl.appendChild(item);
  });
}

function renderCapaian() {
  if (!daftarCapaianEl) return;
  daftarCapaianEl.innerHTML = "";
  state.siswa.forEach((siswa) => {
    const { tugasInfo, rataStr, delta, badgeKelas, statusTeks, infoKkm, rincianUlangan } = evaluasiCapaianSiswa(siswa);
    const telatTeks = tugasInfo.telat > 0 ? ` (${tugasInfo.telat} telat)` : "";
    const riwayatTeks = siswa.riwayatRataUlangan.length > 0 ? siswa.riwayatRataUlangan.join(" -> ") : "belum ada";

    const blokKekurangan = tugasInfo.kurangJudul.length > 0
      ? `<div class="kekurangan-teks">Kekurangan tugas: <strong>${tugasInfo.kurangJudul.join(", ")}</strong></div>`
      : `<div class="kekurangan-nihil">Semua tugas sudah terpenuhi.</div>`;

    const item = document.createElement("div");
    item.className = "siswa-item";
    item.innerHTML = `
      <div class="siswa-baris-atas">
        <span class="siswa-nama">${siswa.no}. ${siswa.nama}</span>
        <span class="badge ${badgeKelas}">${statusTeks}</span>
      </div>
      <div class="capaian-meta">
        <span>Tugas: <strong>${tugasInfo.selesai}/${tugasInfo.total}</strong>${telatTeks}</span>
        <span>• Rata Ulangan: <strong>${rataStr}</strong></span>
        <span class="${delta.kelas}">${delta.teks}</span>
        <span>• ${infoKkm}</span>
      </div>
      <div class="rincian-ulangan-kecil">Ulangan: ${rincianUlangan || "-"}</div>
      ${blokKekurangan}
      <div class="riwayat-kecil">Riwayat Rata Ulangan: ${riwayatTeks}</div>
    `;
    daftarCapaianEl.appendChild(item);
  });
}

function renderFooterInfo() {
  if (!infoRiwayatEl) return;
  const jumlah = state.riwayatSesi.length;
  const arsipCount = state.riwayatArsip.length;
  infoRiwayatEl.textContent = `Pertemuan tersimpan: ${jumlah} • Arsip periode: ${arsipCount}`;
  if (btnUndoSesi) btnUndoSesi.disabled = jumlah === 0;
}

function renderSemua() {
  sinkronFormKonteks();
  renderKonteks();
  renderRingkasanAbsen();
  renderAbsensi();
  renderTugas();
  renderUlangan();
  renderCapaian();
  renderFooterInfo();
  renderIndikatorCloud();
  renderWaktuSync();
}

// Sinkronisasi Semi-Online (Google Sheets via Apps Script)
async function pushCloud() {
  if (!navigator.onLine) {
    statusSimpanEl.textContent = "Sedang offline—perubahan tetap aman di perangkat ini.";
    return;
  }
  try {
    state.updatedAt = new Date().toISOString();
    state.updatedBy = getDeviceId();
    state.dataKelas = state.dataKelas || {};
    state.dataKelas[buatKunciKelas(state.konteks)] = ambilSnapshotKelasDariState(state);

    const res = await fetch(CLOUD_CONFIG.endpointUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        token: CLOUD_CONFIG.token,
        slotId: CLOUD_CONFIG.slotId,
        updatedAt: state.updatedAt,
        deviceId: state.updatedBy,
        payloadJson: JSON.stringify(state)
      })
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || "Gagal simpan ke Sheets");
    tulisStateLokalSaja();
    setPendingPush(false);
    statusSimpanEl.textContent = `Tersinkron ke Google Sheets (${new Date(state.updatedAt).toLocaleTimeString("id-ID")}).`;
  } catch (err) {
    statusSimpanEl.textContent = `Gagal Push: ${err.message}`;
  }
}

async function pullCloud() {
  if (!navigator.onLine) {
    statusSimpanEl.textContent = "Sedang offline—tidak bisa mengambil data dari Sheets.";
    return;
  }
  try {
    const url = `${CLOUD_CONFIG.endpointUrl}?token=${encodeURIComponent(CLOUD_CONFIG.token)}&slot=${encodeURIComponent(CLOUD_CONFIG.slotId)}`;
    const res = await fetch(url);
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || "Gagal ambil dari Sheets");
    if (!data.payloadJson) {
      statusSimpanEl.textContent = "Belum ada data tersimpan di Google Sheets.";
      return;
    }

    const cloudTime = Date.parse(data.updatedAt || 0) || 0;
    const localTime = Date.parse(state.updatedAt || 0) || 0;
    if (localTime > cloudTime && isPendingPush()) {
      const lanjut = confirm("Data di perangkat ini lebih baru daripada di Google Sheets. Tetap timpa dengan data Sheets?");
      if (!lanjut) return;
    }

    const parsed = JSON.parse(data.payloadJson);
    state = normalisasiState(parsed);
    state.updatedAt = data.updatedAt || new Date().toISOString();
    tulisStateLokalSaja();
    setPendingPush(false);
    renderSemua();
    statusSimpanEl.textContent = `Data terbaru diambil dari Google Sheets (${data.deviceId || "perangkat lain"}).`;
  } catch (err) {
    statusSimpanEl.textContent = `Gagal Pull: ${err.message}`;
  }
}

// Dropdown Data & Aksi + Modal Reset
function tutupDropdownAksi() {
  menuDropdownAksi?.classList.add("hidden");
  btnDropdownAksi?.setAttribute("aria-expanded", "false");
}

function bukaModalReset() {
  tutupDropdownAksi();
  modalResetData?.classList.remove("hidden");
}

function tutupModalReset() {
  modalResetData?.classList.add("hidden");
}

btnDropdownAksi?.addEventListener("click", (e) => {
  e.stopPropagation();
  const akanBuka = menuDropdownAksi?.classList.contains("hidden");
  menuDropdownAksi?.classList.toggle("hidden", !akanBuka);
  btnDropdownAksi.setAttribute("aria-expanded", String(Boolean(akanBuka)));
});

[
  btnEksporCsv, btnEksporLengkapKelas, btnEksporLengkapSemua,
  btnEksporKelasAbsensi, btnEksporKelasTugas, btnEksporKelasUlangan, btnEksporKelasCapaian, btnEksporKelasRekap,
  btnEksporSemuaAbsensi, btnEksporSemuaTugas, btnEksporSemuaUlangan, btnEksporSemuaCapaian, btnEksporSemuaRekap,
  btnEksporJson, btnImporJson, btnPushCloud, btnPullCloud, btnUndoSesi
].forEach((btn) => {
  btn?.addEventListener("click", () => tutupDropdownAksi());
});

document.addEventListener("click", (e) => {
  if (!menuDropdownAksi?.classList.contains("hidden")) {
    const target = e.target;
    if (!menuDropdownAksi.contains(target) && !btnDropdownAksi?.contains(target)) {
      tutupDropdownAksi();
    }
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    tutupDropdownAksi();
    tutupModalReset();
  }
});

btnBukaModalReset?.addEventListener("click", bukaModalReset);
btnBatalReset?.addEventListener("click", tutupModalReset);

modalResetData?.addEventListener("click", (e) => {
  if (e.target === modalResetData) tutupModalReset();
});

btnKonfirmasiReset?.addEventListener("click", () => {
  localStorage.removeItem(STORAGE_KEY);
  state = salinDataAwal();
  tulisStateLokalSaja();
  setPendingPush(false);
  renderSemua();
  tutupModalReset();
  statusSimpanEl.textContent = "Data dikembalikan ke kondisi awal.";
});

btnPushCloud?.addEventListener("click", pushCloud);
btnPullCloud?.addEventListener("click", pullCloud);

// Navigasi Halaman
selectHalamanEl?.addEventListener("change", () => setHalaman(selectHalamanEl.value));
tabButtons.forEach((btn) => btn.addEventListener("click", () => setHalaman(btn.dataset.page)));
selectModeImporEl?.addEventListener("change", () => setModeImpor(selectModeImporEl.value));

// Kelola Master Periode / Kelas / Mapel
btnToggleMasterKonteks?.addEventListener("click", () => {
  panelMasterKonteks?.classList.toggle("hidden");
  if (textareaMasterPeriode) textareaMasterPeriode.value = state.masterKonteks.periode.join("\n");
  if (textareaMasterKelas) textareaMasterKelas.value = state.masterKonteks.kelas.join("\n");
  if (textareaMasterMapel) textareaMasterMapel.value = state.masterKonteks.mapel.join("\n");
});

btnSimpanMasterKonteks?.addEventListener("click", () => {
  const pecah = (teks) => Array.from(new Set(String(teks || "").split(/\r?\n/).map((b) => b.trim()).filter(Boolean)));
  const periodeBaru = pecah(textareaMasterPeriode?.value);
  const kelasBaru = pecah(textareaMasterKelas?.value);
  const mapelBaru = pecah(textareaMasterMapel?.value);

  if (!periodeBaru.length || !kelasBaru.length || !mapelBaru.length) {
    statusSimpanEl.textContent = "Periode, kelas, dan mapel minimal harus ada 1 pilihan.";
    return;
  }

  state.masterKonteks = { periode: periodeBaru, kelas: kelasBaru, mapel: mapelBaru };
  simpanState();
  renderOpsiKonteks();
  renderKonteks();
  panelMasterKonteks?.classList.add("hidden");
  statusSimpanEl.textContent = "Daftar Periode, Kelas, dan Mapel berhasil diperbarui.";
});

// Arsipkan & Ganti Periode
btnArsipkanGantiPeriode?.addEventListener("click", () => {
  const periodeLama = state.konteks.periode || "Periode-Lama";
  const periodeBaru = (inputPeriodeBaru?.value || "").trim();

  if (!periodeBaru) {
    statusSimpanEl.textContent = "Isi dulu Periode Tujuan (misalnya: 2027/2028 Ganjil).";
    inputPeriodeBaru?.focus();
    return;
  }
  if (periodeBaru === periodeLama) {
    statusSimpanEl.textContent = "Periode tujuan sama dengan periode aktif saat ini.";
    return;
  }
  if (!confirm(`Arsipkan "${periodeLama}" ke JSON lalu ganti periode aktif ke "${periodeBaru}"?`)) return;

  const slugLama = periodeLama.replace(/[^a-zA-Z0-9_-]+/g, "-");
  const snapshotArsip = JSON.parse(JSON.stringify(state));
  const namaArsip = `arsip-periode-${slugLama}-${state.konteks.tanggal || "backup"}.json`;

  unduhFile(
    JSON.stringify({
      archivedAt: new Date().toISOString(),
      archiveType: "periode",
      periodeDiarsipkan: periodeLama,
      jumlahSesi: state.riwayatSesi.length,
      snapshot: snapshotArsip
    }, null, 2),
    namaArsip,
    "application/json"
  );

  state.riwayatArsip.unshift({
    periode: periodeLama,
    tanggalArsip: new Date().toISOString().slice(0, 10),
    jumlahSesi: state.riwayatSesi.length,
    namaFile: namaArsip
  });

  if (!state.masterKonteks.periode.includes(periodeBaru)) {
    state.masterKonteks.periode.push(periodeBaru);
  }
  state.konteks.periode = periodeBaru;
  state.riwayatSesi = [];

  const kosongkanNilai = Boolean(checkboxBersihkanNilaiArsip?.checked);
  state.siswa = state.siswa.map((s) => ({
    ...s,
    status: "H",
    catatanAbsen: "",
    riwayatRataUlangan: [],
    statusTugas: kosongkanNilai ? {} : s.statusTugas,
    nilaiUlangan: kosongkanNilai ? {} : s.nilaiUlangan,
    tanggalUlangan: kosongkanNilai ? {} : s.tanggalUlangan
  }));

  simpanState();
  renderSemua();
  if (inputPeriodeBaru) inputPeriodeBaru.value = "";
  panelMasterKonteks?.classList.add("hidden");
  statusSimpanEl.textContent = `Periode "${periodeLama}" diarsipkan. Aktif sekarang: "${periodeBaru}".`;
});

// Master Kolom Tugas & Ulangan
btnMasterTambahTugasEl?.addEventListener("click", tambahKolomTugas);
btnMasterTambahUlanganEl?.addEventListener("click", tambahKolomUlangan);

// Template & Impor Nilai Ulangan
btnUnduhTemplateUlanganEl?.addEventListener("click", () => {
  const targetId = selectTargetUlanganEl?.value || state.ulanganMaster[0]?.id || "";
  const targetUlangan = state.ulanganMaster.find((u) => u.id === targetId);
  const slugJudul = (targetUlangan?.judul || "ulangan").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const header = ["No", "Nama", "Nilai"].map(escapeCsvCell).join(",");
  const barisSiswa = state.siswa.map((s) => [s.no, s.nama, s.nilaiUlangan?.[targetId] ?? ""].map(escapeCsvCell).join(","));
  const csvContent = "\uFEFF" + [header, ...barisSiswa].join("\r\n");
  const namaFile = buatNamaFile(`template-nilai-${slugJudul || "ulangan"}`, "csv");
  unduhFile(csvContent, namaFile, "text/csv;charset=utf-8;");
  statusSimpanEl.textContent = `Template nilai diunduh: ${namaFile}`;
});

btnFileNilaiUlanganEl?.addEventListener("click", () => {
  if (!inputFileNilaiUlanganEl) return;
  inputFileNilaiUlanganEl.value = "";
  inputFileNilaiUlanganEl.click();
});

inputFileNilaiUlanganEl?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const teks = await file.text();
  if (textareaImporUlanganEl) textareaImporUlanganEl.value = teks;
  const targetOtomatis = deteksiTargetUlanganOtomatis(teks, file.name);
  if (targetOtomatis && selectTargetUlanganEl) selectTargetUlanganEl.value = targetOtomatis;
  terapkanNilaiUlanganDariForm(selectTargetUlanganEl?.value, teks, inputTglImporUlanganEl?.value || state.konteks.tanggal);
});

btnTerapkanNilaiUlanganEl?.addEventListener("click", () => {
  terapkanNilaiUlanganDariForm(
    selectTargetUlanganEl?.value,
    textareaImporUlanganEl?.value,
    inputTglImporUlanganEl?.value || state.konteks.tanggal
  );
});

// Impor Daftar Siswa
btnTerapkanSiswaEl?.addEventListener("click", () => {
  terapkanDaftarSiswa(parseDaftarSiswaExcel(textareaExcelEl?.value), selectModeSiswaEl?.value || "gabung");
});

btnImporCsvEl?.addEventListener("click", () => {
  if (!inputFileCsvEl) return;
  inputFileCsvEl.value = "";
  inputFileCsvEl.click();
});

inputFileCsvEl?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const teks = await file.text();
  if (textareaExcelEl) textareaExcelEl.value = teks;
  terapkanDaftarSiswa(parseDaftarSiswaExcel(teks), selectModeSiswaEl?.value || "gabung");
});

btnUnduhTemplateCsvEl?.addEventListener("click", () => {
  const csv = "\uFEFFNo,Nama\n01,Aditya Pratama\n02,Aulia Rahma\n03,Bagas Saputra\n";
  unduhFile(csv, "template-siswa.csv", "text/csv;charset=utf-8;");
});

// Konteks & KKM
[periodeEl, kelasEl, mapelEl, tanggalEl].forEach((el) => {
  el?.addEventListener("change", () => {
    const kunciLama = buatKunciKelas(state.konteks);
    state.dataKelas = state.dataKelas || {};
    state.dataKelas[kunciLama] = ambilSnapshotKelasDariState(state);

    state.konteks.periode = periodeEl?.value ?? state.konteks.periode;
    state.konteks.kelas = kelasEl?.value ?? state.konteks.kelas;
    state.konteks.mapel = mapelEl?.value ?? state.konteks.mapel;
    state.konteks.tanggal = tanggalEl?.value ?? state.konteks.tanggal;

    const kunciBaru = buatKunciKelas(state.konteks);
    if (state.dataKelas[kunciBaru]) {
      terapkanSnapshotKelasKeState(state, state.dataKelas[kunciBaru]);
    } else {
      const dasar = salinDataAwal();
      terapkanSnapshotKelasKeState(state, {
        tugasMaster: dasar.tugasMaster,
        ulanganMaster: dasar.ulanganMaster,
        riwayatSesi: [],
        siswa: []
      });
      state.dataKelas[kunciBaru] = ambilSnapshotKelasDariState(state);
    }

    simpanState();
    renderSemua();
  });
});

kkmInputEl?.addEventListener("input", () => {
  state.kkm = clamp0100(Number(kkmInputEl.value) || 0);
  simpanState();
  renderKonteks();
  renderCapaian();
});

// Absensi & Sesi
btnSemuaHadir?.addEventListener("click", () => {
  state.siswa.forEach((s) => { s.status = "H"; });
  simpanState();
  renderAbsensi();
  renderRingkasanAbsen();
});

btnSimpanSesi?.addEventListener("click", () => {
  const snapshotSiswa = state.siswa.map((s) => {
    const rata = hitungRataUlanganSiswa(s);
    if (rata !== null) s.riwayatRataUlangan.push(rata);
    return {
      id: s.id,
      nama: s.nama,
      status: s.status,
      rataUlangan: rata,
      nilaiUlangan: JSON.parse(JSON.stringify(s.nilaiUlangan || {})),
      tanggalUlangan: JSON.parse(JSON.stringify(s.tanggalUlangan || {})),
      statusTugas: JSON.parse(JSON.stringify(s.statusTugas || {}))
    };
  });

  state.riwayatSesi.push({
    tanggal: state.konteks.tanggal,
    kelas: state.konteks.kelas,
    mapel: state.konteks.mapel,
    siswa: snapshotSiswa
  });

  simpanState();
  renderCapaian();
  renderFooterInfo();
  statusSimpanEl.textContent = `Sesi tanggal ${state.konteks.tanggal} berhasil dicatat ke riwayat.`;
});

btnUndoSesi?.addEventListener("click", () => {
  if (state.riwayatSesi.length === 0) return;
  const sesiTerakhir = state.riwayatSesi.pop();
  state.siswa.forEach((s) => {
    const itemSesi = sesiTerakhir.siswa.find((x) => x.id === s.id);
    if (itemSesi && itemSesi.rataUlangan !== null && Array.isArray(s.riwayatRataUlangan)) {
      s.riwayatRataUlangan.pop();
    }
  });
  simpanState();
  renderCapaian();
  renderFooterInfo();
  statusSimpanEl.textContent = `Riwayat sesi tanggal ${sesiTerakhir.tanggal} dibatalkan.`;
});

btnEksporCsv?.addEventListener("click", () => {
  const kolomTugas = state.tugasMaster.map((t) => t.judul);
  const kolomUlangan = state.ulanganMaster.flatMap((u) => [u.judul, `${u.judul} (Tanggal)`]);
  const header = [
    "Periode", "Kelas", "Mapel", "Tanggal Pertemuan", "No", "Nama", "Status Absen", "Catatan Absen",
    ...kolomTugas,
    "Tugas Terpenuhi", "Jumlah Telat", "Kekurangan Tugas",
    ...kolomUlangan,
    "Rata-Rata Ulangan", "Riwayat Rata Ulangan", "Delta Ulangan", "KKM", "Selisih KKM", "Status Capaian"
  ];

  const barisRows = state.siswa.map((siswa) => {
    const { tugasInfo, rataStr, delta, kkm, selisihKkm, statusTeks } = evaluasiCapaianSiswa(siswa);
    const nilaiTugasKolom = state.tugasMaster.map((tugas) => {
      const entry = siswa.statusTugas?.[tugas.id] || { status: "belum", tanggalSelesai: "" };
      if (entry.status === "selesai") return entry.tanggalSelesai ? `Selesai (${entry.tanggalSelesai})` : "Selesai";
      if (entry.status === "telat") return entry.tanggalSelesai ? `Telat (${entry.tanggalSelesai})` : "Telat";
      return "Belum";
    });
    const nilaiUlanganKolom = state.ulanganMaster.flatMap((u) => {
      const val = siswa.nilaiUlangan?.[u.id];
      const skor = val === "" || val === undefined ? "" : clamp0100(Number(val));
      const tgl = skor === "" ? "" : (siswa.tanggalUlangan?.[u.id] || "");
      return [skor, tgl];
    });

    return [
      state.konteks.periode, state.konteks.kelas, state.konteks.mapel, state.konteks.tanggal,
      siswa.no, siswa.nama, siswa.status, siswa.catatanAbsen || "",
      ...nilaiTugasKolom,
      `${tugasInfo.selesai}/${tugasInfo.total}`, tugasInfo.telat, tugasInfo.kurangJudul.join("; "),
      ...nilaiUlanganKolom,
      rataStr, siswa.riwayatRataUlangan.join(" -> "), delta.teks, kkm, selisihKkm, statusTeks
    ].map(escapeCsvCell).join(",");
  });

  const csvContent = "\uFEFF" + [header.map(escapeCsvCell).join(","), ...barisRows].join("\r\n");
  const namaFile = buatNamaFile("rekap-unnas-class", "csv");
  unduhFile(csvContent, namaFile, "text/csv;charset=utf-8;");
  statusSimpanEl.textContent = `Rekap CSV diekspor: ${namaFile}`;
});

btnEksporJson?.addEventListener("click", () => {
  const payload = { app: "Unna's Class", exportedAt: new Date().toISOString(), ...state };
  const namaFile = buatNamaFile("backup-unnas-class", "json");
  unduhFile(JSON.stringify(payload, null, 2), namaFile, "application/json");
  statusSimpanEl.textContent = `Backup JSON diekspor: ${namaFile}`;
});

btnImporJson?.addEventListener("click", () => {
  if (!inputFileJson) return;
  inputFileJson.value = "";
  inputFileJson.click();
});

inputFileJson?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const sumber = parsed?.archiveType === "periode" && parsed?.snapshot ? parsed.snapshot : parsed;
    if (!sumber || typeof sumber !== "object" || !Array.isArray(sumber.siswa)) {
      throw new Error("Format JSON tidak sesuai.");
    }
    if (!confirm(`Restore data dari "${file.name}"? Data aktif saat ini akan ditimpa.`)) return;
    state = normalisasiState(sumber);
    simpanState();
    renderSemua();
    statusSimpanEl.textContent = `Data berhasil diimpor dari ${file.name}.`;
  } catch (err) {
    statusSimpanEl.textContent = `Gagal impor JSON: ${err.message || "file tidak valid"}.`;
  }
});


// Ekspor Lengkap per Kelas (CSV Multi-Bagian: Ringkasan, Absensi, Tugas Harian, Ulangan, Capaian & Rekap)
function hitungRingkasanKelasSnapshot(konteks, snap, kkm) {
  const tugasMaster = snap.tugasMaster || [];
  const ulanganMaster = snap.ulanganMaster || [];
  const siswaList = snap.siswa || [];
  const kkmVal = Number(kkm) || 75;

  const absen = { H: 0, S: 0, I: 0, A: 0 };
  let totalTugasSelesai = 0;
  let totalTugasSlot = 0;
  let totalTugasTelat = 0;
  const rataSiswa = [];
  let tuntasCount = 0;
  let remedCount = 0;

  siswaList.forEach((s) => {
    absen[s.status] = (absen[s.status] || 0) + 1;

    const tugasInfo = ringkasTugasSiswaSnapshot(s, tugasMaster);
    totalTugasSelesai += tugasInfo.selesai;
    totalTugasSlot += tugasInfo.total;
    totalTugasTelat += tugasInfo.telat;

    const rata = hitungRataUlanganSnapshot(s, ulanganMaster);
    if (rata !== null) {
      rataSiswa.push(rata);
      if (rata >= kkmVal && tugasInfo.kurangJudul.length === 0) tuntasCount += 1;
      else if (rata < kkmVal - 10) remedCount += 1;
    }
  });

  const rataKelas = rataSiswa.length
    ? (rataSiswa.reduce((a, b) => a + b, 0) / rataSiswa.length).toFixed(1)
    : "-";

  return {
    jumlahSiswa: siswaList.length,
    jumlahSesi: (snap.riwayatSesi || []).length,
    absen,
    totalTugasSelesai,
    totalTugasSlot,
    totalTugasTelat,
    rataKelas,
    tuntasCount,
    remedCount,
    kkm: kkmVal
  };
}

function ringkasTugasSiswaSnapshot(siswa, tugasMaster) {
  let selesai = 0;
  let telat = 0;
  const kurangJudul = [];
  (tugasMaster || []).forEach((tugas) => {
    const entry = siswa.statusTugas?.[tugas.id] || { status: "belum", tanggalSelesai: "" };
    if (entry.status === "selesai") selesai += 1;
    else if (entry.status === "telat") {
      selesai += 1;
      telat += 1;
    } else {
      kurangJudul.push(tugas.judul);
    }
  });
  return { total: (tugasMaster || []).length, selesai, telat, kurangJudul };
}

function hitungRataUlanganSnapshot(siswa, ulanganMaster) {
  const angka = [];
  (ulanganMaster || []).forEach((u) => {
    const raw = siswa.nilaiUlangan?.[u.id];
    if (raw !== undefined && raw !== "" && !Number.isNaN(Number(raw))) {
      angka.push(clamp0100(Number(raw)));
    }
  });
  if (!angka.length) return null;
  return Number((angka.reduce((a, b) => a + b, 0) / angka.length).toFixed(1));
}

function evaluasiCapaianSnapshot(siswa, tugasMaster, ulanganMaster, kkm) {
  const kkmVal = Number(kkm) || 75;
  const tugasInfo = ringkasTugasSiswaSnapshot(siswa, tugasMaster);
  const rataUlangan = hitungRataUlanganSnapshot(siswa, ulanganMaster);
  const rataStr = rataUlangan === null ? "-" : rataUlangan.toFixed(1);
  const riwayat = Array.isArray(siswa.riwayatRataUlangan) ? siswa.riwayatRataUlangan : [];
  const delta = formatDeltaUlangan(rataUlangan, riwayat);

  let statusTeks = "Perlu Tindak Lanjut";
  let selisihKkm = "";
  if (rataUlangan !== null) {
    const diff = Number((rataUlangan - kkmVal).toFixed(1));
    selisihKkm = diff >= 0 ? `+${diff}` : `${diff}`;
    if (diff >= 0 && tugasInfo.kurangJudul.length === 0) statusTeks = "Tuntas / Aman";
    else if (diff >= -10) statusTeks = tugasInfo.kurangJudul.length > 0 ? "Kurang Tugas" : "Perlu Tambahan";
    else statusTeks = "Prioritas Remed";
  } else if (tugasInfo.kurangJudul.length === 0 && tugasInfo.total > 0) {
    statusTeks = "Tugas Lengkap";
  } else {
    statusTeks = "Ada Kekurangan";
  }

  return { tugasInfo, rataStr, delta, statusTeks, selisihKkm, kkmVal };
}

function buatCsvLengkapKelas(konteks, snap, kkm) {
  const tugasMaster = snap.tugasMaster || [];
  const ulanganMaster = snap.ulanganMaster || [];
  const siswaList = snap.siswa || [];
  const riwayatSesi = snap.riwayatSesi || [];
  const ringkas = hitungRingkasanKelasSnapshot(konteks, snap, kkm);

  const lines = [];
  const pushRow = (arr) => lines.push(arr.map(escapeCsvCell).join(","));

  // BAGIAN 1: REKAP & RINGKASAN KELAS
  pushRow(["BAGIAN", "REKAP & RINGKASAN KELAS"]);
  pushRow(["Periode", "Mapel", "Kelas", "Tanggal Acuan", "Jumlah Siswa", "KKM", "Rata-Rata Ulangan Kelas", "Tuntas/Aman", "Prioritas Remed", "Sesi Tersimpan", "Hadir", "Sakit", "Izin", "Alpha"]);
  pushRow([
    konteks.periode, konteks.mapel, konteks.kelas, konteks.tanggal || state.konteks.tanggal || "",
    ringkas.jumlahSiswa, ringkas.kkm, ringkas.rataKelas, ringkas.tuntasCount, ringkas.remedCount,
    ringkas.jumlahSesi, ringkas.absen.H, ringkas.absen.S, ringkas.absen.I, ringkas.absen.A
  ]);
  lines.push("");

  // BAGIAN 2: ABSENSI
  pushRow(["BAGIAN", "ABSENSI"]);
  pushRow(["Periode", "Mapel", "Kelas", "Tanggal", "No", "Nama", "Status Absen", "Catatan Absen"]);
  siswaList.forEach((s) => {
    pushRow([konteks.periode, konteks.mapel, konteks.kelas, konteks.tanggal || state.konteks.tanggal || "", s.no, s.nama, s.status || "H", s.catatanAbsen || ""]);
  });
  lines.push("");

  // BAGIAN 3: TUGAS HARIAN
  pushRow(["BAGIAN", "TUGAS HARIAN"]);
  pushRow([
    "Periode", "Mapel", "Kelas", "No", "Nama",
    ...tugasMaster.flatMap((t) => [`${t.judul} (Status)`, `${t.judul} (Tgl Selesai)`]),
    "Tugas Terpenuhi", "Jumlah Telat", "Kekurangan Tugas"
  ]);
  siswaList.forEach((s) => {
    const info = ringkasTugasSiswaSnapshot(s, tugasMaster);
    const cols = tugasMaster.flatMap((t) => {
      const entry = s.statusTugas?.[t.id] || { status: "belum", tanggalSelesai: "" };
      const label = entry.status === "selesai" ? "Selesai" : entry.status === "telat" ? "Telat" : "Belum";
      return [label, entry.tanggalSelesai || ""];
    });
    pushRow([konteks.periode, konteks.mapel, konteks.kelas, s.no, s.nama, ...cols, `${info.selesai}/${info.total}`, info.telat, info.kurangJudul.join("; ")]);
  });
  lines.push("");

  // BAGIAN 4: ULANGAN
  pushRow(["BAGIAN", "ULANGAN"]);
  pushRow([
    "Periode", "Mapel", "Kelas", "No", "Nama",
    ...ulanganMaster.flatMap((u) => [`${u.judul} (Nilai)`, `${u.judul} (Tanggal)`]),
    "Rata-Rata Ulangan", "Riwayat Rata Ulangan"
  ]);
  siswaList.forEach((s) => {
    const rata = hitungRataUlanganSnapshot(s, ulanganMaster);
    const cols = ulanganMaster.flatMap((u) => {
      const val = s.nilaiUlangan?.[u.id];
      const skor = val === "" || val === undefined ? "" : clamp0100(Number(val));
      const tgl = skor === "" ? "" : (s.tanggalUlangan?.[u.id] || "");
      return [skor, tgl];
    });
    const riwayat = Array.isArray(s.riwayatRataUlangan) ? s.riwayatRataUlangan.join(" -> ") : "";
    pushRow([konteks.periode, konteks.mapel, konteks.kelas, s.no, s.nama, ...cols, rata === null ? "-" : rata.toFixed(1), riwayat]);
  });
  lines.push("");

  // BAGIAN 5: CAPAIAN & REKAP GABUNGAN
  pushRow(["BAGIAN", "CAPAIAN & REKAP GABUNGAN"]);
  pushRow([
    "Periode", "Mapel", "Kelas", "No", "Nama", "Status Absen",
    "Tugas Terpenuhi", "Telat", "Kekurangan Tugas",
    "Rata-Rata Ulangan", "Delta Ulangan", "KKM", "Selisih KKM", "Status Capaian"
  ]);
  siswaList.forEach((s) => {
    const { tugasInfo, rataStr, delta, statusTeks, selisihKkm, kkmVal } = evaluasiCapaianSnapshot(s, tugasMaster, ulanganMaster, kkm);
    pushRow([
      konteks.periode, konteks.mapel, konteks.kelas, s.no, s.nama, s.status || "H",
      `${tugasInfo.selesai}/${tugasInfo.total}`, tugasInfo.telat, tugasInfo.kurangJudul.join("; "),
      rataStr, delta.teks, kkmVal, selisihKkm, statusTeks
    ]);
  });

  if (riwayatSesi.length > 0) {
    lines.push("");
    pushRow(["BAGIAN", "RIWAYAT PERTEMUAN / SESI"]);
    pushRow(["Tanggal Sesi", "Kelas", "Mapel", "Jumlah Siswa Tercatat"]);
    riwayatSesi.forEach((sesi) => {
      pushRow([sesi.tanggal || "", sesi.kelas || konteks.kelas, sesi.mapel || konteks.mapel, (sesi.siswa || []).length]);
    });
  }

  return "﻿" + lines.join("
");
}

function eksporLengkapKelasAktif() {
  state.dataKelas = state.dataKelas || {};
  const kunciAktif = buatKunciKelas(state.konteks);
  const snapAktif = ambilSnapshotKelasDariState(state);
  state.dataKelas[kunciAktif] = snapAktif;

  const csvContent = buatCsvLengkapKelas(state.konteks, snapAktif, state.kkm);
  const namaFile = buatNamaFile("lengkap-kelas", "csv");
  unduhFile(csvContent, namaFile, "text/csv;charset=utf-8;");
  if (statusSimpanEl) {
    statusSimpanEl.textContent = `Ekspor lengkap kelas ${state.konteks.kelas} berhasil: ${namaFile}`;
  }
}

function eksporLengkapSemuaKelas() {
  state.dataKelas = state.dataKelas || {};
  const kunciAktif = buatKunciKelas(state.konteks);
  state.dataKelas[kunciAktif] = ambilSnapshotKelasDariState(state);

  const keys = Object.keys(state.dataKelas);
  if (!keys.length) {
    if (statusSimpanEl) statusSimpanEl.textContent = "Belum ada data kelas untuk diekspor.";
    return;
  }

  const chunks = [];
  keys.forEach((kunci, idx) => {
    const [periode = state.konteks.periode, mapel = state.konteks.mapel, kelas = "Kelas"] = kunci.split("__");
    const snap = state.dataKelas[kunci] || {};
    const konteksItem = { ...state.konteks, periode, mapel, kelas };
    const rawCsv = buatCsvLengkapKelas(konteksItem, snap, state.kkm).replace(/^\uFEFF/, "");
    if (idx > 0) {
      chunks.push("========================================");
    }
    chunks.push(rawCsv);
  });

  const csvContent = "﻿" + chunks.join("

");
  const tgl = state.konteks.tanggal || "rekap";
  const namaFile = `lengkap-semua-kelas-${tgl}.csv`;
  unduhFile(csvContent, namaFile, "text/csv;charset=utf-8;");
  if (statusSimpanEl) {
    statusSimpanEl.textContent = `Ekspor lengkap semua kelas (${keys.length} kelas) berhasil: ${namaFile}`;
  }
}

btnEksporLengkapKelas?.addEventListener("click", eksporLengkapKelasAktif);
btnEksporLengkapSemua?.addEventListener("click", eksporLengkapSemuaKelas);


// Ekspor Terpisah per Bagian: cakupan ("kelas" | "semua"), bagian ("absensi" | "tugas" | "ulangan" | "capaian" | "rekap")
function ambilDaftarTargetEkspor(cakupan) {
  state.dataKelas = state.dataKelas || {};
  const kunciAktif = buatKunciKelas(state.konteks);
  const snapAktif = ambilSnapshotKelasDariState(state);
  state.dataKelas[kunciAktif] = snapAktif;

  if (cakupan === "kelas") {
    return [{
      kunci: kunciAktif,
      konteks: { ...state.konteks },
      snap: snapAktif
    }];
  }

  return Object.keys(state.dataKelas).map((kunci) => {
    const [periode = state.konteks.periode, mapel = state.konteks.mapel, kelas = "Kelas"] = kunci.split("__");
    return {
      kunci,
      konteks: { ...state.konteks, periode, mapel, kelas },
      snap: state.dataKelas[kunci] || {}
    };
  });
}

function bangunBarisBagian(bagian, konteks, snap, kkm) {
  const tugasMaster = snap.tugasMaster || [];
  const ulanganMaster = snap.ulanganMaster || [];
  const siswaList = snap.siswa || [];
  const tanggalAcuan = konteks.tanggal || state.konteks.tanggal || "";

  if (bagian === "absensi") {
    const header = ["Periode", "Mapel", "Kelas", "Tanggal", "No", "Nama", "Status Absen", "Catatan Absen"];
    const rows = siswaList.map((s) => [
      konteks.periode, konteks.mapel, konteks.kelas, tanggalAcuan,
      s.no, s.nama, s.status || "H", s.catatanAbsen || ""
    ]);
    return { header, rows };
  }

  if (bagian === "tugas") {
    const header = [
      "Periode", "Mapel", "Kelas", "No", "Nama",
      ...tugasMaster.flatMap((t) => [`${t.judul} (Status)`, `${t.judul} (Tgl Selesai)`]),
      "Tugas Terpenuhi", "Jumlah Telat", "Kekurangan Tugas"
    ];
    const rows = siswaList.map((s) => {
      const info = ringkasTugasSiswaSnapshot(s, tugasMaster);
      const cols = tugasMaster.flatMap((t) => {
        const entry = s.statusTugas?.[t.id] || { status: "belum", tanggalSelesai: "" };
        const label = entry.status === "selesai" ? "Selesai" : entry.status === "telat" ? "Telat" : "Belum";
        return [label, entry.tanggalSelesai || ""];
      });
      return [
        konteks.periode, konteks.mapel, konteks.kelas, s.no, s.nama,
        ...cols, `${info.selesai}/${info.total}`, info.telat, info.kurangJudul.join("; ")
      ];
    });
    return { header, rows };
  }

  if (bagian === "ulangan") {
    const header = [
      "Periode", "Mapel", "Kelas", "No", "Nama",
      ...ulanganMaster.flatMap((u) => [`${u.judul} (Nilai)`, `${u.judul} (Tanggal)`]),
      "Rata-Rata Ulangan", "Riwayat Rata Ulangan"
    ];
    const rows = siswaList.map((s) => {
      const rata = hitungRataUlanganSnapshot(s, ulanganMaster);
      const cols = ulanganMaster.flatMap((u) => {
        const val = s.nilaiUlangan?.[u.id];
        const skor = val === "" || val === undefined ? "" : clamp0100(Number(val));
        const tgl = skor === "" ? "" : (s.tanggalUlangan?.[u.id] || "");
        return [skor, tgl];
      });
      const riwayat = Array.isArray(s.riwayatRataUlangan) ? s.riwayatRataUlangan.join(" -> ") : "";
      return [
        konteks.periode, konteks.mapel, konteks.kelas, s.no, s.nama,
        ...cols, rata === null ? "-" : rata.toFixed(1), riwayat
      ];
    });
    return { header, rows };
  }

  if (bagian === "capaian") {
    const header = [
      "Periode", "Mapel", "Kelas", "No", "Nama", "Status Absen",
      "Tugas Terpenuhi", "Telat", "Kekurangan Tugas",
      "Rata-Rata Ulangan", "Delta Ulangan", "KKM", "Selisih KKM", "Status Capaian"
    ];
    const rows = siswaList.map((s) => {
      const { tugasInfo, rataStr, delta, statusTeks, selisihKkm, kkmVal } = evaluasiCapaianSnapshot(s, tugasMaster, ulanganMaster, kkm);
      return [
        konteks.periode, konteks.mapel, konteks.kelas, s.no, s.nama, s.status || "H",
        `${tugasInfo.selesai}/${tugasInfo.total}`, tugasInfo.telat, tugasInfo.kurangJudul.join("; "),
        rataStr, delta.teks, kkmVal, selisihKkm, statusTeks
      ];
    });
    return { header, rows };
  }

  // bagian === "rekap"
  const header = [
    "Periode", "Mapel", "Kelas", "Tanggal Acuan", "Jumlah Siswa", "KKM",
    "Rata-Rata Ulangan Kelas", "Tuntas/Aman", "Prioritas Remed",
    "Sesi Tersimpan", "Hadir", "Sakit", "Izin", "Alpha",
    "Total Tugas Terpenuhi", "Total Slot Tugas", "Total Tugas Telat"
  ];
  const ringkas = hitungRingkasanKelasSnapshot(konteks, snap, kkm);
  const rows = [[
    konteks.periode, konteks.mapel, konteks.kelas, tanggalAcuan,
    ringkas.jumlahSiswa, ringkas.kkm, ringkas.rataKelas, ringkas.tuntasCount, ringkas.remedCount,
    ringkas.jumlahSesi, ringkas.absen.H, ringkas.absen.S, ringkas.absen.I, ringkas.absen.A,
    ringkas.totalTugasSelesai, ringkas.totalTugasSlot, ringkas.totalTugasTelat
  ]];
  return { header, rows };
}

function eksporBagianCsv(cakupan, bagian) {
  const targets = ambilDaftarTargetEkspor(cakupan);
  if (!targets.length) {
    if (statusSimpanEl) statusSimpanEl.textContent = "Belum ada data untuk diekspor.";
    return;
  }

  const lines = [];
  const pushRow = (arr) => lines.push(arr.map(escapeCsvCell).join(","));

  if (cakupan === "kelas") {
    const { konteks, snap } = targets[0];
    const { header, rows } = bangunBarisBagian(bagian, konteks, snap, state.kkm);
    pushRow(header);
    rows.forEach(pushRow);
  } else {
    let headerAcuan = null;
    targets.forEach(({ konteks, snap }) => {
      const { header, rows } = bangunBarisBagian(bagian, konteks, snap, state.kkm);
      if (!headerAcuan) {
        headerAcuan = header;
        pushRow(headerAcuan);
      }
      rows.forEach(pushRow);
    });
  }

  const csvContent = "\uFEFF" + lines.join("\r\n");
  const tgl = state.konteks.tanggal || "rekap";
  const namaFile = cakupan === "kelas"
    ? buatNamaFile(`bagian-${bagian}`, "csv")
    : `semua-kelas-${bagian}-${tgl}.csv`;

  unduhFile(csvContent, namaFile, "text/csv;charset=utf-8;");
  if (statusSimpanEl) {
    const labelCakupan = cakupan === "kelas" ? `kelas ${state.konteks.kelas}` : `seluruh kelas (${targets.length})`;
    statusSimpanEl.textContent = `Ekspor ${bagian} ${labelCakupan} berhasil: ${namaFile}`;
  }
}

btnEksporKelasAbsensi?.addEventListener("click", () => eksporBagianCsv("kelas", "absensi"));
btnEksporKelasTugas?.addEventListener("click", () => eksporBagianCsv("kelas", "tugas"));
btnEksporKelasUlangan?.addEventListener("click", () => eksporBagianCsv("kelas", "ulangan"));
btnEksporKelasCapaian?.addEventListener("click", () => eksporBagianCsv("kelas", "capaian"));
btnEksporKelasRekap?.addEventListener("click", () => eksporBagianCsv("kelas", "rekap"));

btnEksporSemuaAbsensi?.addEventListener("click", () => eksporBagianCsv("semua", "absensi"));
btnEksporSemuaTugas?.addEventListener("click", () => eksporBagianCsv("semua", "tugas"));
btnEksporSemuaUlangan?.addEventListener("click", () => eksporBagianCsv("semua", "ulangan"));
btnEksporSemuaCapaian?.addEventListener("click", () => eksporBagianCsv("semua", "capaian"));
btnEksporSemuaRekap?.addEventListener("click", () => eksporBagianCsv("semua", "rekap"));

// Status Koneksi Browser
window.addEventListener("online", () => {
  renderIndikatorCloud();
  if (statusSimpanEl) statusSimpanEl.textContent = "Koneksi kembali online—siap Push/Pull ke Google Sheets.";
});

window.addEventListener("offline", () => {
  renderIndikatorCloud();
  if (statusSimpanEl) statusSimpanEl.textContent = "Mode offline aktif—perubahan tetap tersimpan di perangkat.";
});

// Inisialisasi
renderSemua();
renderWaktuSync();

const btnPush = document.getElementById("btn-push-cloud");
const btnPull = document.getElementById("btn-pull-cloud");

btnPush?.addEventListener("click", () => {
  setTimeout(() => catatWaktuSync("push"), 1200);
});
btnPull?.addEventListener("click", () => {
  setTimeout(() => catatWaktuSync("pull"), 1200);
});
