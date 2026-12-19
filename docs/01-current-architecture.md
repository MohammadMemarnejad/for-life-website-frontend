# معماری و وضعیت فعلی پروژه «دَمی برای زیستن»

این سند تصویر دقیق و به‌روز از معماری، ساختار فایل‌ها، جریان داده و رفتار کلی پروژه در وضعیت فعلی (مبتنی بر فایل/JSON) را ثبت می‌کند تا مبنای طراحی و مستندات بعدی (مثل مهاجرت به MySQL، پنل رزرو و بخش پادکست‌ها) باشد.

---

## ۱. معرفی کلی و استک فنی

- **نام پروژه:** `dami-baray-zistan` (دَمی برای زیستن)
- **فرانت‌اند:** React 18 + Vite 5 + Tailwind CSS 3 + `lucide-react`
- **فونت و هویت بصری:** فونت فارسی `Modam` (ذخیره‌شده در `public/fonts/`) و پالت رنگی سفارشی (`cream`, `olive`, `navy`, `sand`) تعریف‌شده در `tailwind.config.js`
- **بک‌اند / CMS:** PHP خالص (بدون فریم‌ورک و بدون دیتابیس)، فایل‌محور
- **ذخیره‌سازی داده:** JSON در مسیر `storage/content.json` و اطلاعات ادمین در `storage/auth.json`
- **ذخیره‌سازی فایل‌ها:** پوشهٔ `uploads/` (تصاویر و فایل‌های صوتی آپلودشده از پنل ادمین)
- **دامنهٔ مقصد / محیط استقرار:** `https://damizistan.ir` (هاست اشتراکی لینوکس با استقرار از طریق FTP)

---

## ۲. ساختار پوشه‌ها

```text
.
├── api/                         # API سبک PHP (بک‌اند و CMS)
│   ├── .htaccess                # قوانین دسترسی سرور
│   ├── auth.php                 # بررسی وضعیت نصب/احراز هویت و ورود ادمین
│   ├── content.php              # خواندن عمومی محتوا و ذخیرهٔ محتوا توسط ادمین
│   ├── install.php              # ساخت رمز اولیهٔ پنل ادمین (یک‌بارمصرف)
│   ├── lib.php                  # توابع مشترک (sanitization، auth، آپلود، I/O)
│   ├── seed.json                # دادهٔ پایه/پیش‌فرض محتوای سایت
│   └── upload.php               # آپلود عکس/موزیک و حذف فایل‌های مدیریت‌شده
├── public/                      # دارایی‌های استاتیک (فونت، لوگو، گالری پیش‌فرض، music.mp3)
├── scripts/                     # اسکریپت‌های پایتون برای دیپلوی FTP و بررسی محیط زنده
│   ├── ftp_deploy*.py
│   ├── ftp_patch_sheet_url.py
│   ├── verify_live.py
│   └── verify_music_meta.py
├── src/
│   ├── main.jsx                 # نقطهٔ ورود و جداسازی مسیر سایت اصلی از /admin
│   ├── App.jsx                  # پوستهٔ اصلی سایت و مسیریابی state-based
│   ├── index.css                # استایل‌های سراسری و فونت‌ها
│   ├── admin/
│   │   └── AdminApp.jsx         # پنل مدیریت محتوا (CMS) — بارگذاری lazy
│   ├── components/
│   │   ├── about/AboutPage.jsx
│   │   ├── auth/AuthModal.jsx
│   │   ├── common/              # Navbar، Footer، MinimalMusicPlayer
│   │   ├── gallery/GalleryPage.jsx
│   │   └── home/                # Hero، StorySection، MeetupSection، GallerySlider
│   ├── context/
│   │   ├── AudioContext.jsx     # مدیریت پخش صوت سراسری
│   │   ├── AuthContext.jsx      # ورود نمایشی سمت کلاینت (localStorage)
│   │   └── ContentContext.jsx   # دریافت و ادغام محتوا از API با fallback محلی
│   ├── data/
│   │   ├── content.seed.json
│   │   └── mockData.js          # دادهٔ fallback فرانت‌اند در صورت نبود API
│   └── utils/
│       └── ambientPlayer.js
├── storage/                     # محل ذخیرهٔ content.json و auth.json روی سرور
├── docs/                        # مستندات پروژه
├── tailwind.config.js
└── vite.config.js
```

---

## ۳. جریان اجرا و مسیریابی

پروژه از `react-router` استفاده نمی‌کند و مسیریابی در دو لایه انجام می‌شود:

1. **تفکیک پنل ادمین از سایت اصلی در `src/main.jsx`:**
   - اگر مسیر مرورگر `/admin` یا زیرمسیر `/admin/...` باشد، فقط کامپوننت `AdminApp` به‌صورت `lazy` بارگذاری می‌شود.
   - در سایر مسیرها، اپلیکیشن داخل `ContentProvider` و `AuthProvider` رندر می‌شود.
2. **جابه‌جایی بین صفحات سایت اصلی در `src/App.jsx`:**
   - صفحات بر اساس state (`currentView`) نمایش داده می‌شوند:
     - `home`: شامل `Hero`، `StorySection`، `MeetupSection` و `GallerySlider`
     - `about`: صفحهٔ `AboutPage`
     - `meetup`: نمایش مستقل `MeetupSection`
     - `gallery`: صفحهٔ `GalleryPage` (با امکان باز کردن یک عکس انتخاب‌شده از اسلایدر)
   - در تمام صفحات، `Navbar`، `Footer`، `MinimalMusicPlayer` و `AuthModal` به‌صورت مشترک حضور دارند.

---

## ۴. مدیریت وضعیت (Contextها) در فرانت‌اند

### `ContentContext` (`src/context/ContentContext.jsx`)
- محتوای عمومی سایت را از `GET /api/content.php` می‌گیرد.
- در صورت نبود یا خطا در API، با داده‌های `src/data/mockData.js` ترکیب (`mergeContent`) می‌کند تا سایت بدون خطا رندر شود.
- `upcomingEvents` را به‌صورت نرمال‌سازی‌شده نگه می‌دارد و `upcomingEvent` را از ترکیب `meetupSection` با اولین رویداد آرایهٔ `upcomingEvents` می‌سازد.

### `AudioContext` (`src/context/AudioContext.jsx`)
- پخش‌کنندهٔ صوتی سراسری برای `MinimalMusicPlayer` فراهم می‌کند.
- منبع صدا را به ترتیب از `activeTrack.url` (اولین ترک دارای لینک در `tracks`)، سپس `siteConfig.musicUrl` و در نهایت `/music.mp3` می‌گیرد.
- امکان پخش/توقف، کنترل حجم صدا، mute و نمایش زمان را مدیریت می‌کند.
- اگر پخش فایل MP3 ناموفق باشد، یک fallback با **Web Audio API** دارد که نت‌های آرام سنتی‌طور تولید می‌کند (`isSynthesizerMode`).

### `AuthContext` (`src/context/AuthContext.jsx`)
- **توجه:** این بخش مربوط به کاربر عادی سایت است و **صرفاً سمت کلاینت** است.
- اطلاعات کاربر (`name`, `contact`, `registeredAt`) را در `localStorage` با کلید `damizistan_user` ذخیره می‌کند و به هیچ endpoint سمت سروری متصل نیست.

---

## ۵. بک‌اند PHP و قرارداد API

تمام endpointها در پوشهٔ `api/` قرار دارند و از `api/lib.php` (حدود ۶۶۰ خط) استفاده می‌کنند. خروجی همهٔ آن‌ها JSON است.

| Endpoint | متد | دسترسی | رفتار |
|---|---|---|---|
| `/api/install.php` | `POST` | عمومی (فقط قبل از نصب) | اگر `storage/auth.json` وجود نداشته باشد، رمز ادمین (۸ تا ۸۰ نویسه) را با `password_hash` ذخیره کرده، `token_secret` می‌سازد و توکن برمی‌گرداند. بررسی `same_origin()` دارد. |
| `/api/auth.php` | `GET` | عمومی | وضعیت `installed` و اعتبار توکن ارسالی (`authenticated`) را برمی‌گرداند. |
| `/api/auth.php` | `POST` | عمومی (با محدودیت تلاش) | بررسی `same_origin()`، کنترل نرخ تلاش ناموفق (`assert_login_allowed` / `record_login_failure`)، اعتبارسنجی رمز با `password_verify` و صدور توکن Bearer. |
| `/api/content.php` | `GET` | عمومی | کل محتوای عمومی سایت را از `load_public_content()` برمی‌گرداند. |
| `/api/content.php` | `PUT` / `POST` | نیازمند توکن ادمین | ورودی JSON را با `sanitize_content()` پاک‌سازی کرده و در `storage/content.json` ذخیره می‌کند. |
| `/api/upload.php` | `POST` | نیازمند توکن ادمین | دو حالت دارد: اگر `Content-Type` برابر `application/json` باشد، فایل مشخص‌شده با `url` را حذف می‌کند؛ در غیر این صورت فایل آپلودی را بسته به `kind` (`image` یا `audio`) ذخیره کرده و `url` برمی‌گرداند. |

---

## ۶. ساختار دادهٔ فعلی (`api/seed.json` / `storage/content.json`)

کل محتوای سایت در قالب یک شیء JSON با ۹ کلید اصلی نگهداری می‌شود:

- `siteConfig`: تنظیمات عمومی سایت (نام، لینک موسیقی، آدرس وب‌هوک `googleSheetScriptUrl` و…)
- `meetupSection`: تیتر، زیرتیتر و برچسب بخش دورهمی‌ها
- `upcomingEvents`: آرایهٔ رویدادهای پیش‌رو (`id`, `title`, `subtitle`, `badge`, `date`, `time`, `location`, `note`, `status`)
- `upcomingEvent`: رویداد شاخص/اول
- `features`: ویژگی‌ها یا رکن‌های اصلی معرفی‌شده در صفحهٔ اصلی
- `meetupAlbums`: آلبوم‌ها و عکس‌های گالری
- `aboutContent`: محتوای صفحهٔ دربارهٔ ما (فلسفه، ارزش‌ها، داستان کرمان، اعضای تیم)
- `tracks`: فهرست ترک‌های صوتی قابل پخش در پخش‌کننده
- `storySlides`: اسلایدهای داستانی صفحهٔ اصلی

---

## ۷. جریان ثبت‌نام رویداد (Meetup RSVP)

در `src/components/home/MeetupSection.jsx`:
1. کاربر نام و اطلاعات تماس را وارد می‌کند.
2. یک نسخهٔ پشتیبان به‌صورت محلی در `localStorage` با کلید `dami_registrations` ذخیره می‌شود.
3. درخواست `POST` با بدنهٔ JSON شامل `name`, `contact`, `note`, `event`, `date`, `timestamp` به آدرس `siteConfig.googleSheetScriptUrl` (یک وب‌هوک HTTPS روی Cloudflare Worker) ارسال می‌شود.
4. آن وب‌هوک اطلاعات را به **Google Sheets** و **ربات تلگرام** فوروارد می‌کند.

در وضعیت فعلی، هیچ رکورد ثبت‌نام یا رزروی در سرور اصلی سایت (PHP/storage) ذخیره نمی‌شود.

---

## ۸. محیط توسعه، بیلد و استقرار

- **اسکریپت‌های npm (`package.json`):**
  - `npm run dev`: اجرای Vite روی پورت `3000`
  - `npm run build`: بیلد تولیدی در پوشهٔ `dist/`
  - `npm run preview`: پیش‌نمایش بیلد
- **پراکسی توسعه (`vite.config.js`):** درخواست‌های `/api` و `/uploads` در حالت توسعه به `https://damizistan.ir` پراکسی می‌شوند.
- **استقرار روی هاست:** از طریق اسکریپت‌های پایتون FTP در پوشهٔ `scripts/` انجام می‌شود و اسکریپت‌های `verify_live.py` و `verify_music_meta.py` برای بررسی صحت نسخهٔ زنده وجود دارند.

---

## ۹. محدودیت‌های معماری فعلی

1. **نبود دیتابیس رابطه‌ای:** ذخیرهٔ کل داده در یک فایل JSON (`storage/content.json`) برای رزرو هم‌زمان، کنترل ظرفیت، جست‌وجو، فیلتر و تاریخچهٔ رکوردها مناسب نیست.
2. **نبود احراز هویت واقعی کاربران:** `AuthContext` فقط سمت کلاینت (`localStorage`) است و تنها ادمین احراز هویت واقعی سمت سرور دارد.
3. **نبود ذخیرهٔ رزرو روی سرور اصلی:** ثبت‌نام‌ها تنها از طریق وب‌هوک خارجی به Google Sheets و تلگرام می‌روند و در پنل ادمین سایت قابل مدیریت یا پیگیری نیستند.
4. **محدودیت پخش‌کننده برای پادکست:** `AudioContext` فعلاً فقط اولین ترک دارای `url` را پخش می‌کند و هنوز لیست اپیزود، صف پخش یا انتخاب اپیزود از رابط کاربری ندارد.
5. **نبود URL مستقل برای صفحات عمومی:** چون مسیریابی بر پایهٔ state است، صفحاتی مثل `/about`، `/gallery` یا `/meetup` لینک مستقیم (deep link) ندارند.
