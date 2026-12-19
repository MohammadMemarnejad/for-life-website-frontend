# طرح مهاجرت به معماری ماژولار توسعه‌پذیر (REST API + MySQL)

این سند نقشهٔ کامل تغییر معماری پروژه «دَمی برای زیستن» از وضعیت فعلی (فایل‌محور JSON) به یک **معماری ماژولار، توسعه‌پذیر و مبتنی بر REST API با PHP 8.x (PDO) و دیتابیس MySQL** است؛ به‌گونه‌ای که بدون نیاز به سرور اختصاصی یا Node.js، کاملاً روی **هاست اشتراکی لینوکسی (cPanel / DirectAdmin)** اجرا شود و جداول آن از طریق **phpMyAdmin** قابل مدیریت و بکاپ‌گیری باشند.

> پیش‌نیاز: [01-current-architecture.md](./01-current-architecture.md)

---

## ۱. اهداف و اصول طراحی

1. **سازگاری کامل با هاست لینوکسی:** فقط نیازمند PHP 8.0+ (با افزونهٔ `pdo_mysql`) و MySQL/MariaDB (`InnoDB` + `utf8mb4`).
2. **سازگاری عقب‌رو در فاز اول (Zero-Breakage):** خروجی `GET /api/content.php` (یا `/api/v1/content`) ساختار قبلی JSON را حفظ می‌کند تا سایت فعلی و پنل ادمین بدون بازنویسی کامل بالا بیایند.
3. **تفکیک ماژول‌ها:** هر قابلیت (رویدادها، رزروها، پادکست‌ها، گالری، احراز هویت، آپلود) کنترلر، سرویس و مسیر مستقل خودش را دارد.
4. **آماده برای هم‌زمانی و تراکنش:** استفاده از `InnoDB` و `Transaction + SELECT ... FOR UPDATE` برای جلوگیری از ثبت رزرو بیش از ظرفیت.
5. **نگهداری سرویس‌های فعلی:** اطلاع‌رسانی به **ربات تلگرام و Google Sheets** (وب‌هوک Cloudflare Worker) به‌عنوان یک لایهٔ جانبی پس از ثبت موفق در MySQL حفظ می‌شود.

---

## ۲. ساختار پیشنهادی پوشه‌ها

```text
/api
├── .htaccess                     # هدایت درخواست‌های /api/v1/* به index.php و مسدودسازی دسترسی مستقیم به فایل‌های داخلی
├── index.php                     # Front Controller و Router مرکزی برای /api/v1/*
├── bootstrap.php                 # بارگذاری تنظیمات، هدرهای CORS/JSON، error handler، autoload
├── config.example.php            # نمونه تنظیمات بدون اطلاعات حساس (در گیت)
├── config.php                    # تنظیمات واقعی DB و کلیدها (در .gitignore، خارج از گیت)
├── core/
│   ├── Database.php              # Singleton اتصال PDO با Prepared Statements
│   ├── Request.php               # خواندن متد، مسیر، query، JSON body، headerها
│   ├── Response.php              # خروجی استاندارد JSON و کدهای وضعیت HTTP
│   ├── Auth.php                  # مدیریت توکن/نشست، password_verify، بررسی نقش
│   ├── RateLimiter.php           # کنترل نرخ تلاش لاگین/فرم رزرو در MySQL
│   ├── Validator.php             # اعتبارسنجی ورودی‌ها
│   └── Notifier.php              # ارسال غیربحرانی اعلان به تلگرام / Google Sheets
├── controllers/
│   ├── HealthController.php      # بررسی سلامت API و اتصال DB
│   ├── AuthController.php        # نصب اولیه، ورود/خروج ادمین و کاربر، me
│   ├── ContentController.php     # خروجی تجمیعی سازگار با ContentContext فعلی
│   ├── EventController.php       # مدیریت رویدادها و نمایش ظرفیت باقی‌مانده
│   ├── BookingController.php     # ثبت رزرو، پیگیری با کد رهگیری، مدیریت وضعیت
│   ├── PodcastController.php     # CRUD و انتشار اپیزودهای پادکست
│   ├── TrackController.php       # مدیریت ترک‌های موسیقی زمینه
│   ├── GalleryController.php     # مدیریت آلبوم‌ها و عکس‌ها
│   └── UploadController.php      # آپلود و حذف امن فایل‌های عکس و صوت
├── database/
│   ├── schema.sql                # اسکیمای کامل MySQL برای ایمپورت در phpMyAdmin
│   └── migrate_from_json.php     # اسکریپت انتقال یک‌بارمصرف از storage/content.json و auth.json
│
# endpointهای قدیمی برای سازگاری موقت (در فاز گذار):
├── auth.php                      # wrapper روی AuthController
├── content.php                   # wrapper روی ContentController
├── install.php                   # wrapper روی AuthController::install
└── upload.php                    # wrapper روی UploadController
```

> **نکته امنیتی:** دسترسی وب به پوشه‌های `/api/core`، `/api/controllers`، `/api/database` و فایل `config.php` باید از طریق `.htaccess` بسته شود (`Require all denied`).

---

## ۳. طراحی اسکیمای دیتابیس MySQL (`database/schema.sql`)

تمام جدول‌ها با موتور `InnoDB` و کدگذاری `utf8mb4_unicode_ci` ساخته می‌شوند تا از زبان فارسی، ایموجی، کلید خارجی و تراکنش‌ها پشتیبانی کامل داشته باشند.

```sql
SET NAMES utf8mb4;
SET time_zone = '+03:30';

-- 1. کاربران و مدیران
CREATE TABLE users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NULL UNIQUE,
  phone VARCHAR(30) NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'editor', 'member') NOT NULL DEFAULT 'member',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. نشست‌ها / توکن‌های فعال (قابل ابطال از phpMyAdmin یا خروج کاربر)
CREATE TABLE auth_tokens (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  last_used_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_auth_tokens_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_auth_tokens_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. محدودیت نرخ درخواست (جایگزین فایل برای ضد brute-force)
CREATE TABLE rate_limits (
  rate_key VARCHAR(128) PRIMARY KEY,
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  window_start DATETIME NOT NULL,
  blocked_until DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. تنظیمات و بلوک‌های محتوای عمومی (کلید-مقدار انعطاف‌پذیر)
CREATE TABLE site_settings (
  setting_key VARCHAR(100) PRIMARY KEY,
  value_json JSON NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. رویدادها / دورهمی‌ها
CREATE TABLE events (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(120) NULL UNIQUE,
  legacy_id VARCHAR(80) NULL UNIQUE,
  title VARCHAR(200) NOT NULL,
  subtitle VARCHAR(500) NULL,
  badge VARCHAR(100) NULL,
  event_date_label VARCHAR(120) NULL,
  event_time_label VARCHAR(120) NULL,
  starts_at DATETIME NULL,
  location VARCHAR(255) NULL,
  note TEXT NULL,
  capacity INT UNSIGNED NULL,            -- NULL یعنی ظرفیت نامحدود
  reserved_count INT UNSIGNED NOT NULL DEFAULT 0,
  price_toman INT UNSIGNED NOT NULL DEFAULT 0,
  status ENUM('draft', 'open', 'full', 'closed', 'archived') NOT NULL DEFAULT 'open',
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_events_status_sort (status, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. رزروها و ثبت‌نام‌ها
CREATE TABLE bookings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tracking_code VARCHAR(24) NOT NULL UNIQUE,
  event_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NULL,
  full_name VARCHAR(120) NOT NULL,
  contact VARCHAR(190) NOT NULL,
  guests_count SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  note TEXT NULL,
  status ENUM('pending', 'confirmed', 'cancelled', 'waitlisted') NOT NULL DEFAULT 'confirmed',
  source VARCHAR(30) NOT NULL DEFAULT 'website',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_bookings_event FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE RESTRICT,
  CONSTRAINT fk_bookings_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_bookings_event_status (event_id, status),
  INDEX idx_bookings_contact (contact)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. پادکست‌ها
CREATE TABLE podcasts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(140) NULL UNIQUE,
  episode_number INT UNSIGNED NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT NULL,
  audio_url VARCHAR(500) NOT NULL,
  cover_url VARCHAR(500) NULL,
  duration_seconds INT UNSIGNED NULL,
  published_at DATETIME NULL,
  is_published TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_podcasts_published (is_published, published_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. موسیقی‌های زمینه (جایگزین tracks در content.json)
CREATE TABLE tracks (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  artist VARCHAR(150) NULL,
  album VARCHAR(150) NULL,
  description TEXT NULL,
  audio_url VARCHAR(500) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. آلبوم‌ها و عکس‌های گالری
CREATE TABLE gallery_albums (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  legacy_id VARCHAR(80) NULL UNIQUE,
  title VARCHAR(200) NOT NULL,
  description TEXT NULL,
  cover_url VARCHAR(500) NULL,
  event_date_label VARCHAR(100) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE gallery_photos (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  album_id BIGINT UNSIGNED NOT NULL,
  image_url VARCHAR(500) NOT NULL,
  caption VARCHAR(300) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_gallery_photos_album FOREIGN KEY (album_id) REFERENCES gallery_albums(id) ON DELETE CASCADE,
  INDEX idx_gallery_photos_album (album_id, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. لاگ اعلان‌های خارجی (تلگرام / Google Sheets)
CREATE TABLE notification_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  channel ENUM('telegram', 'sheets', 'webhook') NOT NULL,
  related_type VARCHAR(40) NOT NULL,
  related_id BIGINT UNSIGNED NOT NULL,
  status ENUM('sent', 'failed') NOT NULL,
  http_code SMALLINT UNSIGNED NULL,
  error_message VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

> برای بخش‌های کوچک و کم‌تعداد مثل `storySlides`، `features`، `meetupSection` و `aboutContent` می‌توان ابتدا آن‌ها را در `site_settings` به‌صورت کلید-مقدار JSON نگه داشت و فقط در صورت نیاز به فیلتر/روابط پیچیده جدول مستقل ساخت. این کار سرعت مهاجرت را بالا می‌برد و انعطاف را حفظ می‌کند.

---

## ۴. قرارداد REST API (`/api/v1`)

تمام پاسخ‌ها فرمت یکدست دارند:

```json
// موفقیت
{ "ok": true, "data": { ... }, "meta": { ... } }

// خطا
{ "ok": false, "error": { "code": "EVENT_FULL", "message": "ظرفیت این رویداد تکمیل شده است" } }
```

### سلامت سیستم
| متد | مسیر | دسترسی | توضیح |
|---|---|---|---|
| `GET` | `/api/v1/health` | عمومی | بررسی وضعیت API و اتصال DB |

### احراز هویت (`/auth`)
| متد | مسیر | دسترسی | توضیح |
|---|---|---|---|
| `POST` | `/api/v1/auth/install` | عمومی (فقط قبل از ایجاد اولین ادمین) | ساخت حساب ادمین اولیه |
| `POST` | `/api/v1/auth/login` | عمومی (Rate Limited) | ورود ادمین/کاربر و صدور توکن |
| `POST` | `/api/v1/auth/register` | عمومی (Rate Limited) | ثبت‌نام کاربر عادی (اختیاری در فاز ۳) |
| `POST` | `/api/v1/auth/logout` | کاربر/ادمین | باطل کردن توکن فعلی در `auth_tokens` |
| `GET` | `/api/v1/auth/me` | کاربر/ادمین | دریافت اطلاعات و نقش کاربر واردشده |

### محتوای عمومی (سازگار با `ContentContext` فعلی)
| متد | مسیر | دسترسی | توضیح |
|---|---|---|---|
| `GET` | `/api/v1/content` | عمومی | برگرداندن همان ساختار ۹ کلیدی (`siteConfig`, `meetupSection`, `upcomingEvents`, ...) از MySQL |
| `PUT` | `/api/v1/admin/content` | ادمین | ذخیرهٔ تغییرات پنل CMS فعلی در جداول مربوطه |

### رویدادها (`/events`)
| متد | مسیر | دسترسی | توضیح |
|---|---|---|---|
| `GET` | `/api/v1/events` | عمومی | لیست رویدادهای فعال همراه با `remainingCapacity` |
| `GET` | `/api/v1/events/{id}` | عمومی | جزئیات یک رویداد |
| `POST` | `/api/v1/admin/events` | ادمین | ایجاد رویداد جدید |
| `PUT` | `/api/v1/admin/events/{id}` | ادمین | ویرایش رویداد و ظرفیت |
| `DELETE` | `/api/v1/admin/events/{id}` | ادمین | حذف یا آرشیو رویداد |

### رزروها (`/bookings`)
| متد | مسیر | دسترسی | توضیح |
|---|---|---|---|
| `POST` | `/api/v1/bookings` | عمومی (Rate Limited) | ثبت رزرو با تراکنش اتمیک، صدور `tracking_code` و ارسال اعلان تلگرام/شیتس |
| `GET` | `/api/v1/bookings/track/{code}` | عمومی | پیگیری وضعیت رزرو با کد رهگیری |
| `GET` | `/api/v1/admin/bookings` | ادمین | لیست رزروها با فیلتر `event_id`، `status` و جست‌وجو |
| `PATCH` | `/api/v1/admin/bookings/{id}` | ادمین | تغییر وضعیت (`confirmed`, `cancelled`, `waitlisted`) و به‌روزرسانی خودکار ظرفیت |
| `GET` | `/api/v1/admin/bookings/export` | ادمین | خروجی CSV برای اکسل |

### پادکست‌ها (`/podcasts`)
| متد | مسیر | دسترسی | توضیح |
|---|---|---|---|
| `GET` | `/api/v1/podcasts` | عمومی | لیست اپیزودهای منتشرشده (`is_published = 1`) |
| `GET` | `/api/v1/podcasts/{id}` | عمومی | جزئیات یک اپیزود |
| `POST` | `/api/v1/admin/podcasts` | ادمین | ایجاد اپیزود جدید |
| `PUT` | `/api/v1/admin/podcasts/{id}` | ادمین | ویرایش اپیزود |
| `DELETE` | `/api/v1/admin/podcasts/{id}` | ادمین | حذف اپیزود |

### آپلود و گالری
| متد | مسیر | دسترسی | توضیح |
|---|---|---|---|
| `POST` | `/api/v1/admin/uploads` | ادمین | آپلود عکس یا فایل صوتی (با بررسی MIME و محدودیت حجم) |
| `DELETE` | `/api/v1/admin/uploads` | ادمین | حذف امن فایل مدیریت‌شده |
| `GET` | `/api/v1/gallery` | عمومی | لیست آلبوم‌ها و عکس‌ها |
| `POST/PUT/DELETE` | `/api/v1/admin/gallery/...` | ادمین | مدیریت آلبوم‌ها و عکس‌ها |

---

## ۵. منطق کلیدی و امنیت

### ۵.۱ جلوگیری از ثبت بیش از ظرفیت (Race Condition)
ثبت رزرو در `BookingController` حتماً داخل یک تراکنش `PDO` انجام می‌شود:

1. `BEGIN`
2. `SELECT id, capacity, reserved_count, status FROM events WHERE id = ? FOR UPDATE`
3. بررسی اینکه `status = 'open'` باشد.
4. اگر `capacity IS NOT NULL` و `reserved_count + guests_count > capacity`: خطای `409 Conflict` (`EVENT_FULL`) و `ROLLBACK`.
5. درج رکورد در `bookings` با `tracking_code` یکتا (مثلاً `DM-8F3K2A`).
6. `UPDATE events SET reserved_count = reserved_count + ?, status = IF(capacity IS NOT NULL AND reserved_count + ? >= capacity, 'full', status) WHERE id = ?`
7. `COMMIT`
8. **پس از `COMMIT`:** فراخوانی `Notifier` برای ارسال اطلاعات به وب‌هوک تلگرام/Google Sheets؛ حتی اگر وب‌هوک خطا بدهد، رزرو کاربر از بین نمی‌رود و خطا در `notification_logs` ثبت می‌شود.

### ۵.۲ نکات امنیتی ضروری
- **Prepared Statements** برای تمام کوئری‌ها (ضد SQL Injection).
- ذخیرهٔ رمزها فقط با `password_hash($password, PASSWORD_DEFAULT)` و اعتبارسنجی با `password_verify`.
- ذخیرهٔ **هش SHA-256** توکن‌ها در `auth_tokens` (نه متن خام توکن).
- **Rate Limiting** روی `/auth/login` و `/bookings` در جدول `rate_limits`.
- قرار دادن `api/config.php` در `.gitignore` تا مشخصات دیتابیس هرگز وارد گیت نشود.
- برای فایل‌های صوتی پادکست (حجم بالا)، ترجیحاً از **لینک مستقیم روی هاست دانلود / Object Storage** استفاده شود تا پهنای باند و محدودیت آپلود PHP هاست اصلی درگیر نشود.

---

## ۶. برنامهٔ مهاجرت گام‌به‌گام (بدون قطعی سایت)

### فاز ۰ — آماده‌سازی (ریسک صفر)
- ساخت دیتابیس MySQL و کاربر DB از پنل هاست (cPanel / DirectAdmin).
- گرفتن بکاپ کامل از `storage/` و `uploads/`.
- ایمپورت `api/database/schema.sql` در phpMyAdmin.

### فاز ۱ — لایهٔ Core و مهاجرت محتوای فعلی
- افزودن `config.php`، `core/`، `index.php` و `controllers/ContentController.php` + `AuthController.php`.
- اجرای یک‌بارمصرف `migrate_from_json.php` برای انتقال داده‌های `storage/content.json` و ادمین `storage/auth.json` به MySQL.
- نگه داشتن `api/content.php`، `api/auth.php` و `api/upload.php` به‌عنوان wrapper تا فرانت‌اند فعلی دقیقاً مثل قبل کار کند.
- **معیار پایان:** سایت زنده و `/admin` با داده‌های خوانده‌شده از MySQL بدون خطا کار کنند.

### فاز ۲ — بخش پادکست‌ها
- پیاده‌سازی `PodcastController` و مسیرهای `/api/v1/podcasts` و `/api/v1/admin/podcasts`.
- ارتقای `AudioContext` برای پشتیبانی از انتخاب اپیزود دلخواه (به جای فقط اولین ترک).
- اضافه کردن صفحهٔ پادکست‌ها در سایت و تب مدیریت پادکست در `AdminApp.jsx`.

### فاز ۳ — پنل رزرو واقعی
- پیاده‌سازی `EventController` و `BookingController` با تراکنش اتمیک ظرفیت و `Notifier`.
- اتصال فرم `MeetupSection.jsx` به `POST /api/v1/bookings` و نمایش `tracking_code` به کاربر.
- افزودن صفحه/مودال پیگیری رزرو با کد رهگیری.
- افزودن تب «رزروها» در `AdminApp.jsx` (فیلتر، تغییر وضعیت، خروجی CSV).

### فاز ۴ — ارتقای فرانت‌اند و احراز هویت کاربر (اختیاری)
- جایگزینی `AuthContext` مبتنی بر `localStorage` با احراز هویت واقعی `/api/v1/auth/*` (اگر نیاز به پنل کاربری و تاریخچهٔ رزرو باشد).
- افزودن مسیریابی مبتنی بر URL (مثل `react-router-dom`) برای داشتن لینک مستقیم صفحات `/meetup`، `/podcasts` و `/gallery`.

---

## ۷. برنامهٔ بازگشت (Rollback)

تا پایان فاز ۱، فایل‌های `storage/content.json` و `storage/auth.json` پاک نمی‌شوند. در صورت بروز هر مشکل بحرانی روی هاست، صرفاً با برگرداندن فایل‌های قبلی `api/*.php` سایت در چند ثانیه به حالت فایل‌محور قبلی بازمی‌گردد.

---

## ۸. توسعه‌پذیری در آینده

پس از استقرار این معماری، افزودن هر قابلیت جدید یک الگوی ثابت و ساده دارد:
1. افزودن یک جدول جدید در MySQL
2. ساخت یک کنترلر در `api/controllers/`
3. ثبت مسیر آن در `api/index.php`
4. اضافه کردن کامپوننت/تب مربوطه در فرانت‌اند و `AdminApp.jsx`

قابلیت‌هایی که به‌راحتی روی این پایه سوار می‌شوند:
- **پرداخت آنلاین (زرین‌پال / آیدی‌پی):** افزودن جدول `payments` و `PaymentController`.
- **پنل کاربر و تاریخچهٔ رزروها:** اتصال `bookings.user_id` به سیستم احراز هویت واقعی.
- **وبلاگ / یادداشت‌ها:** افزودن جدول `posts` و `PostController`.
- **گزارش‌گیری و آمار:** کوئری‌های سادهٔ SQL روی `bookings`، `events` و `podcasts`.
