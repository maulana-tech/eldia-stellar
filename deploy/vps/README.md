# Menjalankan API Eldia di VPS

Panduan ini untuk memasang `apps/api` (relayer dan API baca) dan, kalau dipakai, `apps/kyc` (cek
identitas lewat Didit) di satu VPS. Tiga aplikasi web (app, landing, docs) sudah di Vercel dan tidak
perlu dipasang di sini.

Kenapa VPS, bukan Vercel: API harus terus berjalan. Ia memegang satu nomor urut transaksi relayer,
menjalankan penjadwal standing order dan pembaca event tiap enam jam, dan menyimpan datanya di file
SQLite yang harus tetap ada setelah restart.

```
browser ── https ──▶ eldia-money.vercel.app, app di /app  (Vercel)
   │
   └──── https ──▶ api.<domain>  ──▶ Caddy ──▶ 127.0.0.1:3001  eldia-api   (VPS)
                                                    │
Didit ── https ──▶ kyc.<domain>/kyc/webhook ──▶ 127.0.0.1:3003  eldia-kyc   (VPS, pilihan)
```

File di folder ini:

| File                | Ke mana di VPS               | Isinya                                   |
| ------------------- | ---------------------------- | ---------------------------------------- |
| `eldia-api.service` | `/etc/systemd/system/`       | menjalankan API, hidup lagi kalau mati   |
| `eldia-kyc.service` | `/etc/systemd/system/`       | sama, untuk layanan identitas            |
| `Caddyfile`         | `/etc/caddy/Caddyfile`       | HTTPS otomatis, meneruskan ke port lokal |
| `api.env.example`   | `/etc/eldia/api.env` (diisi) | env API, tanpa nilai rahasia             |
| `kyc.env.example`   | `/etc/eldia/kyc.env` (diisi) | env layanan identitas                    |
| `deploy.sh`         | dijalankan dari repo         | tarik `main`, pasang ulang, restart, cek |

## 0. Yang perlu ada dulu

- VPS Ubuntu 22.04 atau 24.04 (Debian 12 juga bisa). 1 vCPU dan 1 GB RAM cukup.
- Port 22, 80 dan 443 terbuka di firewall penyedia VPS.
- Dua nama yang menunjuk ke IP VPS (record `A`): `api.<domain>` dan, kalau KYC dipasang,
  `kyc.<domain>`. Belum punya domain? Pakai `api.<ip>.sslip.io` dan `kyc.<ip>.sslip.io`, misalnya
  `api.203.0.113.7.sslip.io`. Tidak perlu daftar apa pun, dan Caddy tetap bisa memasang HTTPS.

HTTPS wajib, bukan pilihan: app di Vercel memakai HTTPS, dan browser menolak memanggil API lewat HTTP
biasa.

Semua perintah di bawah dijalankan sebagai root (`sudo -i`).

## 1. Pasang Git, Bun dan Caddy

```sh
apt update && apt install -y git curl unzip sqlite3 debian-keyring debian-archive-keyring apt-transport-https

# Bun, ke /usr/local/bin/bun supaya service bisa memakainya
curl -fsSL https://bun.sh/install | BUN_INSTALL=/usr/local bash
bun --version

# Caddy, dari repositori resminya
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
apt update && apt install -y caddy
```

## 2. Pengguna, kode dan folder data

API berjalan sebagai pengguna `eldia` tanpa login. Kodenya di `/opt/eldia` (hanya dibaca saat
berjalan), datanya di `/var/lib/eldia`.

```sh
useradd --system --home-dir /var/lib/eldia --create-home --shell /usr/sbin/nologin eldia
git clone https://github.com/maulana-tech/eldia-stellar.git /opt/eldia
chown -R eldia:eldia /opt/eldia
cd /opt/eldia && sudo -u eldia bun install --frozen-lockfile
```

## 3. Env

```sh
mkdir -p /etc/eldia
cp /opt/eldia/deploy/vps/api.env.example /etc/eldia/api.env
cp /opt/eldia/deploy/vps/kyc.env.example /etc/eldia/kyc.env   # hanya kalau KYC dipasang
chown root:eldia /etc/eldia/*.env && chmod 640 /etc/eldia/*.env
```

Lalu isi `/etc/eldia/api.env` (`nano /etc/eldia/api.env`):

- **`CARD_SECRET` dan `SCHEDULE_SECRET`**: masing-masing `openssl rand -hex 32`. API menolak jalan
  tanpa keduanya. Simpan baik-baik di luar VPS: `CARD_SECRET` menurunkan nomor setiap kartu, jadi
  kalau diganti, semua nomor kartu ikut berganti, dan tanpa `SCHEDULE_SECRET` yang sama
  `schedules.db` tidak bisa dibuka.
- **`RELAYER_SECRET`**: kunci testnet yang membayar biaya transaksi. Buat dan isi saldonya:

  ```sh
  cd /opt/eldia/apps/api
  sudo -u eldia bun -e 'import { Keypair } from "@stellar/stellar-sdk"; const k = Keypair.random(); console.log(k.publicKey()); console.log(k.secret())'
  curl "https://friendbot.stellar.org?addr=<baris pertama, G...>"
  ```

  Baris kedua (`S...`) adalah `RELAYER_SECRET`. Baris pertama (`G...`) adalah alamat publiknya:
  kirim ke Lana supaya saldo XLM-nya bisa dipantau.

  **`RELAYER_SECRET` tidak boleh diganti setelah API dipakai.** Alamat setiap akun dihitung dari
  kunci relayer (relayer yang men-deploy akun, dengan salt dari kunci pemilik). Kalau kuncinya
  diganti, pemilik yang login lagi mendapat alamat lain, yaitu akun baru yang kosong, dan akun
  lamanya tidak ditemukan lagi. Kalau saldo XLM-nya habis, isi lagi lewat friendbot, jangan ganti
  kuncinya.

- **`VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`**: pasangan yang sudah dipakai, dari Lana. Pasangan baru
  (`cd /opt/eldia/apps/api && sudo -u eldia bunx web-push generate-vapid-keys`) hanya kalau yang lama
  hilang, karena pasangan baru berarti langganan notifikasi lama tidak berlaku lagi.
- **`GAIAN_API_KEY` / `GAIAN_API_SECRET`**: dari Lana. Kosong berarti "Pay a QR code" mati. Cara
  menyalakan dan mengeceknya: [`GAIAN.md`](GAIAN.md).
- **`KYC_URL`**: biarkan `http://127.0.0.1:3003` kalau KYC dipasang, kosongkan kalau tidak.
- **`CORS_ORIGIN`**: sudah berisi `https://eldia-money.vercel.app`, domain tempat app dibuka (di
  `/app`). Ganti kalau domainnya pindah.

Nilai rahasia (kunci Gaian, VAPID, Didit) dikirim lewat jalur pribadi, jangan lewat chat grup atau
issue GitHub, dan jangan pernah di-commit.

Untuk KYC, isi `/etc/eldia/kyc.env` dengan tiga nilai `DIDIT_*` dari dashboard Didit.

## 4. Jalankan service

```sh
cp /opt/eldia/deploy/vps/eldia-api.service /etc/systemd/system/
cp /opt/eldia/deploy/vps/eldia-kyc.service /etc/systemd/system/   # hanya kalau KYC dipasang
systemctl daemon-reload
systemctl enable --now eldia-api
systemctl enable --now eldia-kyc                                  # hanya kalau KYC dipasang

systemctl status eldia-api --no-pager
curl -s http://127.0.0.1:3001/config
```

`/config` harus menjawab JSON. Kalau tidak, lihat lognya: `journalctl -u eldia-api -n 50 --no-pager`.

## 5. HTTPS dengan Caddy

```sh
cp /opt/eldia/deploy/vps/Caddyfile /etc/caddy/Caddyfile
nano /etc/caddy/Caddyfile          # ganti example.com dengan domain (atau <ip>.sslip.io)
caddy validate --config /etc/caddy/Caddyfile
systemctl reload caddy

curl -s https://api.<domain>/config
```

`Caddyfile` punya dua blok, `api.example.com` dan `kyc.example.com`. Ganti `api.example.com` dengan
`api.<domain>`. Kalau KYC dipasang, ganti juga `kyc.example.com` dengan `kyc.<domain>`. Kalau KYC
tidak dipasang, hapus seluruh blok `kyc.example.com { ... }`: kalau dibiarkan, Caddy terus mencoba
mengambil sertifikat untuk domain yang tidak ada.

Caddy mengambil sertifikat sendiri pada permintaan pertama. Kalau gagal, hampir selalu karena DNS
belum menunjuk ke VPS atau port 80/443 tertutup: `journalctl -u caddy -n 50 --no-pager`.

Untuk KYC, hanya `/kyc/webhook` yang dibuka ke publik. Jalur lain dipanggil API lewat `127.0.0.1`,
jadi `curl -s -o /dev/null -w "%{http_code}\n" https://kyc.<domain>/` memang menjawab `404`.

## 6. Sambungkan ke yang lain

1. **Vercel**: beri tahu Lana alamat `https://api.<domain>`. Alamat itu diisi sebagai
   `NEXT_PUBLIC_ELDIA_API_URL` di proyek `eldia-app`, lalu app di-deploy ulang (nilainya ditanam saat
   build, jadi tanpa deploy ulang tidak berubah).
2. **Didit** (kalau KYC dipasang): di dashboard Didit, isi webhook dengan
   `https://kyc.<domain>/kyc/webhook`.
3. **Cek dari browser**: buka app, buat akun. Kalau konsol browser menulis error CORS, `CORS_ORIGIN`
   belum sama persis dengan alamat app (termasuk `https://`, tanpa `/` di akhir).

## 7. Update

Setiap ada perubahan di `main`:

```sh
sh /opt/eldia/deploy/vps/deploy.sh
```

Skrip ini menarik kode, memasang dependensi sesuai `bun.lock`, me-restart service, dan menunggu
sampai API menjawab. Kalau API tidak menjawab dalam 30 detik, skrip berhenti dan menampilkan log.

## 8. Cadangan

Semua data ada di `/var/lib/eldia` (`events.db`, `state.db`, `schedules.db`, `kyc.sqlite`). Yang
paling penting `schedules.db` (kunci standing order, terkunci dengan `SCHEDULE_SECRET`) dan
`state.db` (permintaan approval dan recovery yang belum selesai). `events.db` bisa dibangun ulang,
tetapi hanya sejauh RPC masih menyimpan event (7 hari).

Buat skrip cadangan, lalu jalankan sekali untuk mencobanya:

```sh
cat > /usr/local/bin/eldia-backup <<'EOF'
#!/bin/sh
set -eu
mkdir -p /root/backup
d=$(date +%F)
for f in events state schedules; do
  sqlite3 /var/lib/eldia/$f.db ".backup /root/backup/$f-$d.db"
done
if [ -f /var/lib/eldia/kyc.sqlite ]; then
  sqlite3 /var/lib/eldia/kyc.sqlite ".backup /root/backup/kyc-$d.sqlite"
fi
find /root/backup -type f -mtime +14 -delete
EOF
chmod 755 /usr/local/bin/eldia-backup
/usr/local/bin/eldia-backup && ls -la /root/backup
```

Jadwalkan setiap hari pukul 03:00 waktu server. Cadangan yang lebih tua dari 14 hari dihapus
skripnya sendiri.

```sh
echo '0 3 * * * root /usr/local/bin/eldia-backup' > /etc/cron.d/eldia-backup
```

`.backup` aman dijalankan saat API hidup. Salin file cadangan ke luar VPS, bersama `/etc/eldia/*.env`:
tanpa `SCHEDULE_SECRET` yang sama, `schedules.db` tidak bisa dibuka.

## Kalau ada yang salah

| Gejala                                    | Penyebab yang paling mungkin                                            |
| ----------------------------------------- | ----------------------------------------------------------------------- |
| `502` dari `https://api.<domain>`         | `eldia-api` mati: `journalctl -u eldia-api -n 50 --no-pager`            |
| API mati dengan `CARD_SECRET is required` | env belum diisi, atau `EnvironmentFile` tidak terbaca (hak akses)       |
| `attempt to write a readonly database`    | path database bukan di `/var/lib/eldia`, atau pemiliknya bukan `eldia`  |
| App terbuka tapi tidak bisa membuat akun  | `NEXT_PUBLIC_ELDIA_API_URL` belum diisi, atau app belum di-deploy ulang |
| Error CORS di konsol browser              | `CORS_ORIGIN` tidak sama persis dengan alamat app                       |
| Pembayaran gagal karena biaya             | saldo XLM relayer habis: isi lagi lewat friendbot                       |
| Semua akun terbaca "unchecked"            | `KYC_URL` kosong atau `eldia-kyc` mati                                  |
