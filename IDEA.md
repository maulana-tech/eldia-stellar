# Ide produk untuk Stellar Hacks: Full Orbit

Status: rancangan. Nama produk belum ditentukan, dan semua nama fitur di bawah masih nama kerja.
Keputusan nama dan wording ada di Lana.

## Inti produk

**Uang dalam USDC, dan setiap kartu punya aturannya sendiri.**

Satu mesin untuk banyak pengguna: kartu yang aturan belanjanya (siapa, berapa, di mana, sampai
kapan) ditegakkan oleh contract di Stellar, bukan oleh aplikasi. Kita membangun dua contract dan
tiga aplikasi. Sisanya memakai yang sudah ada di Stellar.

Ini proyek baru, dibangun dari nol di repo terpisah. Tidak ada kode Eldia yang dibawa.

## Arsitektur

```
PENGGUNA         Pemilik akun     Pemegang kartu      Merchant       Agent AI
                  (passkey)       (anak, karyawan)    (UMKM)        (apps/agent)
                      │                 │                │               │
                      ▼                 ▼                ▼               │ x402
APLIKASI KITA    ┌──────── apps/web ────────┐  ──▶  apps/api            │
(off-chain)      │ dompet, kartu, template, │       KYC mock, nomor      │
                 │ QR, halaman merchant     │       kartu, laporan       │
                 └────────────┬─────────────┘           │ baca event     │
                              │ tanda tangan            ▼                ▼
CONTRACT KITA    ┌───── card_account ───────┐ ──▶ merchant_registry   Facilitator
(Soroban)        │ signer turunan +         │     merchant, kategori,  x402
                 │ 8 jenis aturan           │ ◀── aset yang diterima    │
                 └──────┬───────────┬───────┘ ◀─────────────────────────┘
                        │ transfer  │ swap          (dicek aturan kartu)
                        ▼           ▼
DIPAKAI          SAC token     Soroswap /       Anchor, CCTP
(tidak dibangun)  USDC EURC XLM  Aquarius        [bonus]
```

Setiap pembayaran, dari manusia maupun agent, melewati `card_account`. Di situlah aturan kartu
ditegakkan, jadi transaksi yang melanggar ditolak di chain dan bukan hanya di aplikasi.

## Segmen pengguna

Setiap segmen hanya berbeda di aturan yang dipasang pada kartunya. Yang ditandai **(demo)** dipakai
di demo.

| Segmen                                 | Masalah nyata                                         | Kartu              | Aturan yang dipakai                                       |
| -------------------------------------- | ----------------------------------------------------- | ------------------ | --------------------------------------------------------- |
| Freelancer dan pekerja remote          | Dibayar USDC, susah dibelanjakan                      | Kartu pribadi      | Batas harian, freeze                                      |
| Orang tua dan anak                     | Uang saku habis untuk hal yang tidak diinginkan       | Kartu uang saku    | Jatah mingguan terisi ulang, kategori tertentu            |
| **Pekerja migran dan keluarga** (demo) | Kiriman tidak sampai ke kebutuhan yang dimaksud       | Kartu keluarga     | Hanya sekolah, apotek, toko pangan                        |
| Startup dan tim                        | Reimburse ribet, kartu perusahaan dipegang satu orang | Kartu karyawan     | Anggaran per orang, persetujuan atasan untuk jumlah besar |
| **Pemakai AI agent** (demo)            | Satu bug bisa menghabiskan anggaran                   | Kartu agent        | Jatah harian, layanan yang diizinkan, tombol stop         |
| Lembaga bantuan dan NGO                | Donor ingin tahu bantuannya dipakai untuk apa         | Kartu bantuan      | Kategori pangan dan obat, kedaluwarsa, laporan publik     |
| Pengguna langganan                     | Langganan lupa dibatalkan dan terus tertagih          | Kartu langganan    | Satu kartu per merchant, batas per bulan                  |
| Turis dan event                        | Bawa tunai atau kena biaya tukar                      | Kartu sekali pakai | Saldo tetap, kedaluwarsa setelah acara                    |
| **Merchant UMKM** (demo)               | Dana lama cair, susah melayani pembeli asing          | Halaman merchant   | Terima aset pilihan, tarik ke bank                        |

Segmen bantuan punya dasar di Stellar, yang pernah dipakai untuk penyaluran bantuan tunai bersama
UNHCR. Detailnya perlu dicek sebelum dikutip di pitch.

## Delapan jenis aturan kartu

Semuanya ada di `card_account` dan diperiksa setiap kali kartu menandatangani transaksi.

| Aturan                              | Cara kerjanya                                                           | Dipakai oleh                        |
| ----------------------------------- | ----------------------------------------------------------------------- | ----------------------------------- |
| Batas per transaksi dan per periode | Jumlah maksimal sekali bayar, per hari, per minggu, atau per bulan      | Semua                               |
| Jatah terisi ulang                  | Saldo kartu kembali ke jumlah tertentu setiap periode                   | Uang saku, karyawan, agent          |
| Daftar merchant atau kategori       | Kartu hanya bisa membayar merchant atau kategori di `merchant_registry` | Keluarga, bantuan, agent, langganan |
| Kedaluwarsa                         | Kartu berhenti bekerja setelah tanggal tertentu                         | Bantuan, turis, agent               |
| Freeze seketika                     | Pemilik membekukan kartu, transaksi berikutnya langsung ditolak         | Semua                               |
| Persetujuan pihak kedua             | Di atas jumlah tertentu, transaksi butuh tanda tangan pemilik           | Karyawan, keluarga                  |
| Saldo terpisah per kartu            | Kartu punya kantong sendiri dan tidak bisa menyentuh saldo utama        | Turis, bantuan, langganan           |
| Laporan yang bisa dibagikan         | Link hanya baca untuk donor, atasan, atau akuntan (lewat `apps/api`)    | Karyawan, bantuan, pajak            |

## Fitur dan letaknya

- **Inti**: wajib ada, menopang skor Working product.
- **Pembeda**: menaikkan skor Innovation.
- **Bonus**: hanya kalau semua yang lain sudah solid.

### Akun

| Fitur                    | Keterangan                                 | Tingkat | Letak                                           |
| ------------------------ | ------------------------------------------ | ------- | ----------------------------------------------- |
| Daftar dan login passkey | Sidik jari atau Face ID, tanpa seed phrase | Inti    | `apps/web` + `card_account` (Smart Account Kit) |
| Verifikasi identitas     | Di-mock dan ditandai jelas di README       | Inti    | `apps/api`                                      |
| Pemulihan akun           | Perangkat kedua sebagai signer cadangan    | Pembeda | `card_account`                                  |

### Dompet

| Fitur                  | Keterangan                            | Tingkat | Letak                    |
| ---------------------- | ------------------------------------- | ------- | ------------------------ |
| Deposit, kirim, terima | USDC, EURC, XLM                       | Inti    | SAC token                |
| Swap                   | Tukar antar aset dari smart account   | Inti    | Soroswap / Aquarius      |
| Saldo dan riwayat      | Semua aset dan transaksi, per kartu   | Inti    | Stellar RPC + `apps/api` |
| Link pembayaran        | Kirim ke klien, klien bayar USDC      | Pembeda | `apps/web` + `apps/api`  |
| Tarik ke bank          | Untuk freelancer dan merchant         | Bonus   | Anchor SEP-24 / SEP-31   |
| Terima dari chain lain | USDC dari Base, Ethereum, dan lainnya | Bonus   | CCTP                     |

### Kartu

| Fitur                          | Keterangan                                                   | Tingkat | Letak                                |
| ------------------------------ | ------------------------------------------------------------ | ------- | ------------------------------------ |
| Template kartu                 | Uang saku, karyawan, agent, bantuan, langganan, sekali pakai | Inti    | `apps/web`                           |
| Kartu sebagai signer turunan   | Kartu bisa belanja tanpa passkey utama                       | Inti    | `card_account`                       |
| Batas dan freeze               | Batas per transaksi dan per periode, bekukan seketika        | Inti    | `card_account`                       |
| Daftar merchant atau kategori  | Kartu hanya untuk merchant tertentu                          | Inti    | `card_account` + `merchant_registry` |
| Jatah terisi ulang             | Saldo kartu kembali tiap periode                             | Pembeda | `card_account`                       |
| Kedaluwarsa dan saldo terpisah | Kartu sekali pakai, kartu bantuan                            | Pembeda | `card_account`                       |
| Persetujuan transaksi          | Pemilik menyetujui dari HP                                   | Pembeda | `card_account` + `apps/web`          |
| Nomor kartu                    | Turunan HMAC, simulasi, belum terhubung ke jaringan kartu    | Inti    | `apps/api`                           |

### Belanja

| Fitur                        | Keterangan                                          | Tingkat | Letak                       |
| ---------------------------- | --------------------------------------------------- | ------- | --------------------------- |
| Bayar lewat QR               | Scan, konfirmasi, selesai                           | Inti    | `apps/web` + `card_account` |
| Halaman merchant             | Buat QR tagihan, lihat pembayaran masuk secara live | Inti    | `apps/web` + `apps/api`     |
| Merchant terima aset pilihan | Pembeli bayar USDC, merchant terima EURC atau XLM   | Pembeda | `card_account` + Soroswap   |
| Struk on-chain               | Setiap pembayaran punya tx hash                     | Inti    | Stellar RPC                 |

### Agent

| Fitur                       | Keterangan                                 | Tingkat | Letak                           |
| --------------------------- | ------------------------------------------ | ------- | ------------------------------- |
| Kartu agent                 | Jatah, layanan yang diizinkan, tombol stop | Pembeda | `card_account`                  |
| Agent bayar API             | Agent membayar layanan berbayar sendiri    | Pembeda | `apps/agent` + facilitator x402 |
| Dashboard pengeluaran agent | Per agent, per layanan, per hari           | Pembeda | `apps/web` + `apps/api`         |
| Agent contoh siap pakai     | Bisa langsung dijalankan juri              | Pembeda | `apps/agent`                    |

### Laporan

| Fitur            | Keterangan                              | Tingkat | Letak      |
| ---------------- | --------------------------------------- | ------- | ---------- |
| Laporan publik   | Link hanya baca untuk donor atau atasan | Pembeda | `apps/api` |
| Ekspor transaksi | Untuk pajak atau akuntansi              | Bonus   | `apps/api` |

### Untuk juri

| Fitur                      | Keterangan                                         | Tingkat | Letak              |
| -------------------------- | -------------------------------------------------- | ------- | ------------------ |
| Demo satu perintah         | Deploy ke testnet, isi data, jalankan tiga persona | Inti    | `scripts/demo`     |
| Contract ID dan tx hash    | Termasuk transaksi yang sengaja ditolak            | Inti    | README             |
| Tes per aturan             | Setiap aturan diuji menolak pelanggarnya           | Inti    | `contracts/*/test` |
| Daftar bagian yang di-mock | KYC, nomor kartu                                   | Inti    | README             |

## Yang dibangun

| Bagian                        | Isinya                                                                                                               |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `contracts/card_account`      | Smart account dengan signer turunan dan delapan jenis aturan. Jantung produk, dipakai kartu manusia dan kartu agent. |
| `contracts/merchant_registry` | Daftar merchant, kategorinya, dan aset yang ingin diterima                                                           |
| `apps/web`                    | Dompet, kartu dan template, scan QR, halaman merchant, dashboard agent                                               |
| `apps/api`                    | KYC mock, nomor kartu turunan, cache event, laporan publik. Sengaja tipis.                                           |
| `apps/agent`                  | Agent kecil yang membayar API lewat x402 dari kartunya sendiri                                                       |
| `scripts/demo`                | Satu perintah: deploy ke testnet, isi data, jalankan tiga persona, cetak tx hash                                     |

**Dipakai, bukan dibangun:** SAC untuk USDC, EURC, dan XLM. Soroswap atau Aquarius untuk swap.
Facilitator x402. Smart Account Kit untuk passkey. Stellar RPC untuk event. Untuk bonus: anchor
SEP-24 dan SEP-31, CCTP.

## Demo tiga persona

Setiap persona menunjukkan jenis aturan yang berbeda, dan setiap langkah meninggalkan tx hash yang
ditulis di README.

1. **Pekerja migran (kategori merchant).** Mengirim USDC dan menerbitkan kartu keluarga untuk
   ibunya. Ibu membayar di apotek lewat QR dan berhasil. Ibu mencoba membayar di toko elektronik dan
   **ditolak di chain** karena kategorinya tidak diizinkan.
2. **Startup dan agent (jatah dan freeze).** Agent diberi kartu dengan jatah 5 USDC per hari dan
   membayar API lewat x402. Agent mencoba belanja 20 USDC dan **ditolak di chain**, lalu pemilik
   membekukan kartunya dan transaksi berikutnya juga gagal.
3. **Merchant di Bali (konversi aset).** Merchant membuat QR tagihan, turis membayar dalam USDC, dan
   merchant menerima EURC. **Satu tx hash** untuk bayar dan tukar sekaligus.

## Hubungan dengan kriteria penilaian

| Kriteria        | Poin | Jawaban rancangan ini                                                                                                          |
| --------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------ |
| Working product | 30   | Hanya dua contract. Demo satu perintah tanpa akun pihak ketiga. Penolakan transaksi bisa dicoba sendiri oleh juri.             |
| Innovation      | 25   | Aturan belanja yang ditegakkan smart account, berlaku sama untuk manusia dan agent. Bayar dan tukar aset dalam satu transaksi. |
| Market fit      | 25   | Sembilan segmen dengan masalah nyata, tiga persona yang kontras di demo, posisi jujur terhadap QRIS.                           |
| Code quality    | 20   | Tes untuk setiap aturan, termasuk kasus yang harus ditolak. README menyebut semua bagian yang di-mock.                         |

## Cek teknis sebelum menulis kode

Hampir semuanya muncul karena smart account adalah alamat contract (`C...`), bukan akun biasa
(`G...`).

1. **Swap dari smart account.** Path payment dan DEX bawaan adalah operasi akun biasa. Kemungkinan
   swap harus lewat AMM Soroban.
2. **Format QR.** SEP-7 dirancang untuk transaksi akun biasa. Untuk smart account mungkin perlu
   format sendiri.
3. **Anchor ke alamat `C...`.** Anchor biasanya mengirim ke alamat `G...`. Dukungannya perlu dicek
   per anchor.
4. **x402 di testnet.** Facilitator untuk Stellar testnet dan versi SDK-nya, dari tab Resources
   lomba.
5. **Smart Account Kit.** Versi terbaru dan dukungan policy kustom di `__check_auth`.

Kalau salah satu tidak didukung, jalan keluarnya akun biasa kecil yang dikendalikan smart account
sebagai perantara. Itu menambah kerumitan, jadi lebih baik diketahui sejak awal.

## Risiko yang diakui terang-terangan

Brief lomba bilang juri lebih suka pekerjaan yang jujur daripada misteri yang rapi. Semua ini masuk
README.

| Risiko                                   | Cara menanganinya                                                                                                          |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| QRIS sudah murah dan ada di mana-mana    | Tidak mengklaim lebih murah untuk pembeli lokal. Posisinya merchant yang melayani pembeli internasional dan pemegang USDC. |
| Masalah ayam dan telur merchant          | Disebut sebagai rencana: bermitra dengan jaringan kartu atau penyedia QR                                                   |
| Kartu dan KYC disimulasikan              | Ditulis terang di README, bukan disembunyikan                                                                              |
| Izin layanan pembayaran                  | Jalur dunia nyata lewat mitra berizin, disebut sebagai rencana, bukan klaim                                                |
| Tema agent akan ramai                    | Sudutnya agent yang tidak bisa belanja melebihi izinnya, dan agent hanya satu dari sembilan segmen                         |
| Terlalu luas untuk Market fit            | Pitch dibuka dengan platformnya, lalu tiga persona. Segmen lain tampil sebagai template.                                   |
| Fitur 2026 belum diverifikasi di testnet | Lima cek teknis di atas dilakukan sebelum menulis kode                                                                     |

## Yang masih perlu diputuskan Lana

1. Nama produk: dua atau tiga pilihan akan disiapkan.
2. Tiga persona demo: pekerja migran, startup dengan agent, merchant di Bali. Setuju atau ditukar?
3. Lokasi repo: repo baru terpisah (disarankan, supaya semua commit jelas dibuat selama lomba).
4. Pembagian tugas tim untuk contract Rust, aplikasi, dan agent.
