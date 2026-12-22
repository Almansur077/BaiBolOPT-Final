# BaiBolOPT

**A B2B wholesale platform: from catalog and checkout to stock, picking, payments and delivery.**
Multi-store, trilingual (Kazakh / Russian / English), with Telegram integration and analytics.

[**▶ Live demo**](https://almansur077.github.io/BaiBolOPT-Final/) · [Presentation](exam/BaiBolOPT.pptx) · [ER diagram](exam/ER.png) · [Database guide](exam/Database.html) · [SQL examples](exam/FindBuyer.sql)

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Laravel](https://img.shields.io/badge/Laravel-11-FF2D20?logo=laravel&logoColor=white)
![MariaDB](https://img.shields.io/badge/MariaDB-10.6-003545?logo=mariadb&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind-3-06B6D4?logo=tailwindcss&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-e2e-2EAD33?logo=playwright&logoColor=white)

| Қазақша | Русский | English |
|---|---|---|
| ![KK](docs/screenshots/catalog_kk.png) | ![RU](docs/screenshots/catalog_ru.png) | ![EN](docs/screenshots/catalog_en.png) |

> The live demo is a single self-contained HTML build with test data. No backend or sign-up needed. Switch the language in the bottom-right corner.

---

## The problem

When a wholesale customer calls about an order, the seller needs three answers fast: **who placed it, what they bought, and what is still due.** Small wholesale businesses usually keep this across chats, spreadsheets and notebooks. BaiBolOPT keeps it in one order record that links the buyer, items, stock and payments.

## Features

**For buyers**
- Catalog with search by name or SKU, categories, brands and wholesale prices
- Guest checkout or registered profile with order history
- Public invoice page for each order

**For the store team**
- **Orders:** statuses with full history, editing, returns, extra expenses, custom payment methods
- **Payments and debt:** order total, partial payments and remaining debt in one place
- **Warehouse:** stock receipts, adjustments, barcode scanning, reservations, inventory documents
- **Picking:** picking sessions assigned to staff, shipping labels
- **Team:** employees with roles, tasks, per-employee price access
- **Analytics:** sales reports, ABC analysis, dead-stock detection, AI analytics
- **Telegram:** order notifications, customer bots, auto-publishing products to channels
- **Documents:** invoices and the Kazakhstan Z-2 form exported to Excel and PDF
- **Localization:** KK / RU / EN interface, multi-currency and multi-country settings

## Architecture

```
React 18 + TypeScript (Vite, Tailwind)  ──REST + JWT──►  Laravel 11 API  ──►  MariaDB
        │                                                     │
        └── i18n layer (public/languages.js)                   └── Telegram Bot API · Gemini API
```

- **Multi-tenant by design:** almost every table has a `store_id`, so one installation serves many stores. You can see it in the [ER diagram](exam/ER.png): every relation converges on `stores`.
- **53 migrations, 30+ business tables:** orders, order items, payments, returns, inventory transactions and documents, products and variants, profiles, tasks, Telegram settings.
- **API:** JWT auth, a generic CRUD layer, RPC endpoints and dedicated functions (employee creation, Telegram publishing, a read-only store-data API for AI bots).
- **Tests:** Playwright end-to-end tests (`npm run test:e2e`).

![ER diagram](exam/ER.png)

## Run locally

Requirements: PHP 8.2+, Composer, MariaDB 10.6+ (or MySQL), Node 18+ (only to rebuild the frontend).

```bash
composer install
cp .env.example .env            # set DB_DATABASE, DB_USERNAME, DB_PASSWORD
php artisan key:generate
php artisan jwt:secret
php artisan migrate
php artisan db:seed --class=OwnerSeeder   # test store + owner account
php artisan storage:link
php artisan serve               # http://127.0.0.1:8000
```

The frontend is already built into `public/`. To work on it, run `npm install && npm run dev`.
The test owner credentials are in `database/seeders/OwnerSeeder.php`; change them after the first sign-in.
⚠️ `DemoDataSeeder` deletes existing products and categories. Use it only on an empty test database.

More docs: [deployment](DEPLOYMENT.md) · [languages](LANGUAGES.md) · [backend (RU)](docs/README_RU.md) · [user guide (RU)](docs/USER_GUIDE.md)

## Author

**Almansur Baidildanov**, Information Systems student at KBTU (Almaty) · [GitHub](https://github.com/Almansur077)
Built as the final project for *Basics of Information Systems*.
