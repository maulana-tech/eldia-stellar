# Menyalakan "Pay a QR code" (Gaian)

Gaian membayar kode QR bank di negara lain dalam uang setempat, dan menerima USDC di Stellar sebagai
gantinya. Di Eldia ini ada di Cash out, tab "Pay a QR code". Panduan ini menyambung
[`README.md`](README.md) di folder yang sama: API sudah jalan di VPS, sekarang Gaian dinyalakan.

Kodenya: `apps/api/src/gaian.ts` (memanggil Gaian dan menyimpan state) dan
`apps/api/src/gaianRules.ts` (membaca jawaban Gaian dan memeriksa transaksinya). Layar di app:
`apps/app/components/withdraw/QrPay.tsx`.

## Yang terjadi saat seseorang membayar

1. App membaca QR (kamera atau tempel), API bertanya ke Gaian siapa penerimanya.
2. Orang itu menjalani cek identitas di halaman Gaian sendiri. Data pribadinya tidak lewat server
   kita.
3. API meminta harga ke Gaian. Harga berlaku 120 detik dan hanya sekali pakai.
4. App memindahkan USDC dari akun Eldia ke dompet Stellar milik orang itu sendiri. Ini perlu karena
   Gaian meminta memo teks, dan akun Eldia (akun kontrak) tidak bisa mengirim memo.
5. API membuat pesanan di Gaian dan **memeriksa transaksi dari Gaian sebelum dompet
   menandatanganinya**: harus tepat satu pembayaran USDC dari dompet itu, ke alamat setoran Gaian,
   sebesar harga yang diberikan, dengan memo pesanan, dan batas waktunya tidak lebih lama dari
   pesanan. Kalau tidak sama, API menolak, dan dompet tidak pernah diminta tanda tangan.
6. Dompet menandatangani, API mengirimnya ke jaringan dan meminta Gaian memverifikasi. Gaian lalu
   membayar toko.

Setiap langkah butuh bukti dari pemilik akun (tanda tangan atas `gaianDigest`), jadi orang lain yang
tahu alamat akun tidak bisa memesan atas namanya.

## 1. Kunci

Tiga nilai, dari Lana lewat jalur pribadi:

| Env                | Isi                                                                      |
| ------------------ | ------------------------------------------------------------------------ |
| `GAIAN_API_KEY`    | kunci API Gaian                                                          |
| `GAIAN_API_SECRET` | rahasia untuk menandatangani setiap permintaan (HMAC). Jangan dibagikan. |
| `GAIAN_API_URL`    | `https://sandbox.gaian.network`. Kosong juga berarti sandbox.            |

Kalau salah satu dari kunci atau rahasia kosong, fitur ini mati dan app menulis bahwa membayar QR
belum disiapkan di server ini. Tidak ada yang rusak.

**Tetap di sandbox.** Eldia berjalan di Stellar testnet dengan USDC testnet. Gaian produksi membayar
dengan uang sungguhan dan menerima USDC sungguhan di mainnet, jadi alamat produksi tidak dipakai
sampai Eldia sendiri pindah ke mainnet.

## 2. Pasang di VPS

```sh
nano /etc/eldia/api.env        # isi GAIAN_API_KEY dan GAIAN_API_SECRET, GAIAN_API_URL biarkan
systemctl restart eldia-api
```

Lalu cek dari mana saja:

```sh
curl -s https://api.<domain>/gaian
```

- `{"available":true,"sandbox":true,"rates":[...]}`: menyala. Daftar `rates` di sandbox sekarang
  kosong, itu dari Gaian, bukan salah pasang.
- `{"available":false,"reason":"Paying a QR code is not set up on this server."}`: kunci belum
  terbaca. Cek isi `/etc/eldia/api.env` dan bahwa service sudah di-restart.
- `{"available":false,"reason":"..."}` dengan alasan lain: Gaian menolak, alasannya tertulis di situ.

## 3. Tes yang membuktikan sambungannya

Tes ini menjalankan API kedua di port 3018 dengan kunci yang sama, membuat satu pengguna sandbox di
Gaian, dan tidak memindahkan uang:

```sh
cd /opt/eldia
sudo -u eldia sh -c 'set -a; . /etc/eldia/api.env; set +a; bun run --cwd apps/api live:gaian'
```

Hasil yang benar berakhir dengan `all as expected` (14 langkah `ok`). Yang dibuktikan: permintaan
bertanda tangan diterima Gaian, setiap rute menolak selain pemilik, QR contoh sandbox (VietQR)
terbaca, harga ditolak sebelum cek identitas, dan pesanan tidak bisa dibuat dari harga yang tidak
pernah diberikan.

## Yang belum bisa, dari sisi Gaian

Satu pembayaran utuh belum pernah terjadi, karena:

1. Harga hanya diberikan kepada pengguna yang cek identitasnya disetujui, dan di sandbox belum ada
   yang disetujui.
2. Sandbox saat ini tidak punya kurs untuk negara mana pun.
3. QR contoh dari sandbox hanya VietQR. QRIS (Indonesia) belum pernah terbaca.

Rinciannya dan langkah berikutnya: `docs/stellar/BLOCKERS.md`, bagian 4.

## Kalau ada yang salah

| Gejala                                                   | Penyebab yang paling mungkin                                                                                                                                            |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `available: false`, "not set up on this server"          | kunci kosong di `/etc/eldia/api.env`, atau API belum di-restart                                                                                                         |
| Gaian menolak tanda tangan                               | `GAIAN_API_SECRET` salah salin (spasi, tanda kutip), atau jam VPS melenceng: setiap permintaan membawa waktu. Cek `timedatectl`, harus `System clock synchronized: yes` |
| Harga ditolak "identity check"                           | orang itu belum lolos cek identitas Gaian. Di sandbox ini yang selalu terjadi sekarang                                                                                  |
| "Gaian only takes payments from a Stellar wallet" di app | pemilik memakai passkey: app menuntunnya menyambungkan dompet Stellar dulu                                                                                              |
| Pembayaran dari dompet gagal                             | dompet belum punya XLM untuk biaya atau belum "Allow USDC" (trustline). App punya tombol untuk keduanya                                                                 |
