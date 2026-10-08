# DİM Marker Qiymətləndirmə Portalı — Linux Quraşdırma və İstifadə Təlimatı

Bu layihə **Linux (Ubuntu 20.04/22.04/24.04 LTS, Debian, CentOS, RHEL)** əməliyyat sistemlərində fasiləsiz və yüksək məhsuldarlıqla işləmək üçün tam hazır vəziyyətə gətirilmişdir.

---

## 📌 QISA XÜLASƏ: HARDA NƏYİ DƏYİŞMƏK LAZIMDIR?

Linux-a köçürdükdən sonra dəyişməli olduğunuz **YEGONƏ FAYL**:
👉 **`.env` faylıdır**

`.env` faylını terminalda açın:
```bash
nano .env
```

Və aşağıdakı parametrləri serverinizə uyğun dəyişin:
```env
# Əgər MySQL-də root istifadəçisisinizsə:
DB_USER=root
# Linux MySQL root şifrənizi bura yazın:
DB_PASSWORD=Sizin_MySQL_Sifreniz

# Əgər portu dəyişmək istəyirsinizsə (standart 8080-dir):
PORT=8080
```

*(Faylı yadda saxlamaq üçün `CTRL + O`, çıxmaq üçün `CTRL + X` basın).*

---

## 🚀 ADDIM-ADDIM QURAŞDIRMA BƏLƏDÇİSİ (Ubuntu / Debian)

### 1-ci Addım: Lazımi Proqram Təminatının Quraşdırılması

Server terminalında aşağıdakı komandaları icra edərək **Node.js**, **NPM** və **MySQL Server** quraşdırın:

```bash
# Sistem paketlərini yeniləyin
sudo apt update && sudo apt upgrade -y

# Node.js və NPM quraşdırın (v20 və ya v22 LTS tövsiyə olunur)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# MySQL Server və Git (və ya fayl arxivatoru) quraşdırın
sudo apt install -y mysql-server unzip
```

Node.js versiyasını yoxlayın:
```bash
node -v   # v20.x.x və ya daha yuxarı olmalıdır
mysql --version
```

---

### 2-ci Addım: Layihə Qovluğuna Keçid və Asılılıqların Yazılması

Layihəni serverə köçürdükdən sonra (məsələn, `/var/www/app_linux` və ya istifadəçi qovluğuna):

```bash
cd /yol/app_linux

# Bütün tələb olunan kitabxanaları quraşdırın:
npm install
```

---

### 3-cü Addım: MySQL Bazasının və İstifadəçisinin Yaradılması

MySQL-ə daxil olun:
```bash
sudo mysql
```

Aşağıdakı SQL əmrlərini daxil edin (*`guclu_sifre_123` əvəzinə öz istədiyiniz şifrəni yazın*):

```sql
-- 1. Baza yaradın
CREATE DATABASE IF NOT EXISTS marker_trial DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 2. Yeni istifadəçi yaradın (və ya mövcud root şifrəsini təyin edin)
CREATE USER IF NOT EXISTS 'marker_user'@'localhost' IDENTIFIED BY 'guclu_sifre_123';

-- 3. İstifadəçiyə hüquq verin
GRANT ALL PRIVILEGES ON marker_trial.* TO 'marker_user'@'localhost';
FLUSH PRIVILEGES;

EXIT;
```

---

### 4-cü Addım: Hazır `database.sql` Faylının İdxalı (Import)

Layihənin içində gələn bütün cədvəlləri və 1438 müəllimin məlumatını bazaya yükləyin:

```bash
mysql -u marker_user -p marker_trial < database.sql
```
*(Sizdən şifrə istəyəcək, 3-cü addımda qoyduğunuz şifrəni daxil edin).*

> **QEYD:** Hətta bu addımı unutsanız belə, `app.js` ilk dəfə işə düşəndə bütün cədvəlləri və `markers.csv` faylından bütün müəllimləri avtomatik bazaya yükləyəcəkdir.

---

### 5-ci Addım: `.env` Faylının Doldurulması

```bash
cp .env.example .env
nano .env
```

Yuxarıda yaratdığınız məlumatları yazın:
```env
PORT=8080
HOST=0.0.0.0
DB_HOST=localhost
DB_PORT=3306
DB_USER=marker_user
DB_PASSWORD=guclu_sifre_123
DB_NAME=marker_trial
```

---

### 6-cı Addım: Şəbəkə Firewall-da Portun Açılması

Müəllimlərin başqa kompüterlərdən (yerli şəbəkə və ya internetlə) qoşula bilməsi üçün 8080 portunu açın:

```bash
sudo ufw allow 8080/tcp
sudo ufw status
```

---

### 7-ci Addım: Serverin İşə Salınması

#### Variant A: Sadə test üçün
```bash
npm start
```
Ekranda görünəcək:
```
encoder.xlsx-dən 100 etalon qeyd yükləndi.
Server 8080 portunda aktivdir: http://localhost:8080
Digər kompüterlərdən qoşulmaq üçün: http://<SERVER_IP>:8080
MySQL cədvəlləri hazırdır.
```

#### Variant B: Daimi və Fasiləsiz İstehsalat Rejimi (Tövsiyə olunur - PM2)
Serveri bağlasanız belə saytın sönməməsi və kompüter yenidən başladıqda avtomatik açılması üçün:

```bash
# PM2 quraşdırın
sudo npm install -g pm2

# Serveri arxa planda başladın
pm2 start app.js --name "marker-portal"

# Kompüter hər açılanda avtomatik başlaması üçün:
pm2 startup
pm2 save
```

Faydalı PM2 əmrləri:
* `pm2 status` — Serverin cari vəziyyətini görmək
* `pm2 logs marker-portal` — Canlı loqları və xətaları izləmək
* `pm2 restart marker-portal` — Serveri yenidən başlatmaq
* `pm2 stop marker-portal` — Serveri dayandırmaq

---

## 🌐 MÜƏLLİMLƏR VƏ ADMİN NECƏ QOŞULUR?

Serverin yerli və ya qlobal IP ünvanını öyrənmək üçün Linux-da:
```bash
hostname -I
# məsələn: 192.168.1.50
```

* **Müəllimlərin Girişi:**
  Brauzerdə açın: `http://192.168.1.50:8080`
  Müəllimlər öz FİN kodları ilə birbaşa sistemə daxil olurlar.

* **Admin Paneli:**
  Brauzerdə açın: `http://192.168.1.50:8080/admin/login`

  | Admin İstifadəçi Adı | Şifrə | Cavabdeh Olduğu Fənlər |
  | :--- | :--- | :--- |
  | `aydin.dim14` | `aydin14` | **Bütün Fənlər** (Super Admin) |
  | `orxan.dim15` | `orxan15` | Coğrafiya |
  | `sevda.dim17` | `sevda17` | Kimya, Biologiya |
  | `imameli.dim19` | `imameli19` | Riyaziyyat, Fizika |
  | `aysel.dim22` | `aysel22` | İngilis dili |
  | `goycek.dim27` | `goycek27` | Azərbaycan dili, Tarix |
  | `lala.dim29` | `lala29` | Rus dili |
  | `turkan.dim30` | `turkan30` | Rus dili |

  *Qeyd: Birdən çox fənnə baxan adminlər naviqasiyadakı kombo menyudan fənlər arasında keçid edə bilərlər.*

---

## 🛠 ŞƏKİLLƏRİN STRUKTURU

* `public/image_data/1/` — 1-ci Mərhələ üçün olan 50 ədəd yazı işi (hər müəllimə təsadüfi 5 dənə düşür).
* `public/image_data/2/` — 2-ci Mərhələ üçün olan 50 ədəd yazı işi (hər müəllimə təsadüfi 25 dənə düşür).
* `public/image_meyar/` — Meyar şəkilləri.
* `public/image_question/` — Sual mətni şəkilləri.
* `encoder.xlsx` — Etalon rəylər və qiymətlər faylı (Stage 1 Part 2 üçün).
