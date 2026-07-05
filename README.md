# Dynamic Schema Generator for Squarespace

> **Automatically inject structured data (JSON-LD) into your Squarespace pages** — Organization, LocalBusiness, WebSite, BlogPosting, BreadcrumbList, AboutPage, ContactPage, Service, and TeamPage schemas.

[![Version](https://img.shields.io/badge/version-1.1-blue.svg)](https://github.com/markrecabo/squarespace-dynamic-schema-generator/releases)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Squarespace](https://img.shields.io/badge/Squarespace-7.0%20%7C%207.1-black.svg)](https://squarespace.com)

---

## 🚀 Features

| Schema Type | Description |
|-------------|-------------|
| **Organization / LocalBusiness** | Business identity, logo, contact info, address, social links |
| **WebSite** | Site name + search action (Google sitelinks searchbox) |
| **BlogPosting** | Auto-detected on blog posts with title, date, author, image, publisher |
| **BreadcrumbList** | Hierarchical breadcrumbs on every page |
| **AboutPage** | Auto-detected on About/Team/Mission pages |
| **ContactPage** | Auto-detected on Contact/Support pages |
| **Service / ItemList** | Services you offer (single or list) |
| **TeamPage / ItemList** | Team members with name, title, photo, social links |

### ✨ Highlights
- **Zero dependencies** — No jQuery, no external libraries (~29KB minified)
- **Smart auto-detection** — Detects page type from URL, title keywords, or body classes
- **Built-in validator** — Run `SchemaValidator.validate()` in console for instant schema audit
- **Squarespace 7.0 & 7.1 compatible** — Brine, Bedford, and all 7.1 templates
- **Mercury/AJAX ready** — Handles Squarespace's SPA navigation automatically
- **Config builder included** — Interactive `instructions.html` generates your config snippet
- **Caching & performance** — LocalStorage caching for blog API calls (5 min TTL)
- **Overwrites Squarespace's native schemas** — Replaces basic Article/WebSite with enriched versions

---

## 📦 Installation

### 1. Upload the script
Go to **Website → Website Tools → Custom Files** → **Add File** → upload `schema-generator.min.js`

Copy the generated URL (looks like `https://static1.squarespace.com/static/.../schema-generator.min.js`)

### 2. Add config + script to Footer Code Injection
Go to **Settings → Developer Tools → Code Injection → Footer** and paste:

```html
<script>
window.SchemaConfig = {
  organization: {
    name: 'Your Business Name',
    logo: 'https://yoursite.com/logo.png',
    phone: '555-000-0000',
    email: 'hello@yoursite.com',
    address: {
      street: '123 Main St',
      city: 'Anytown',
      state: 'CA',
      zip: '90210',
      country: 'US'
    },
    social: [
      'https://twitter.com/yourhandle',
      'https://linkedin.com/company/yourhandle'
    ]
  },
  blogSlug: '/blog/',           // Optional: helps find your blog faster
  services: [
    { name: 'Web Design', description: 'Custom Squarespace websites.' },
    { name: 'SEO', description: 'Search engine optimization.' }
  ],
  team: [
    { name: 'Jane Doe', jobTitle: 'CEO' }
  ]
};
</script>

<script src="PASTE_YOUR_CUSTOM_FILE_URL_HERE"></script>
```

> ⚠️ **Code Injection requires a Business or Commerce plan** (not available on Personal).

### 3. Verify it works
Open DevTools console (F12) — you should see:
```
[📦 SQS Schema Generator] Plugin loaded v1.1
[⚙️ SQS Schema Generator] Config loaded. Site: https://yoursite.com
```

Run the built-in validator:
```js
SchemaValidator.validate()
```

Expected output:
```
[🧪 SQS Schema Generator] Validation
  [✅ OK] LocalBusiness schema found
  [✅ OK] WebSite schema found
  [✅ OK] BreadcrumbList schema found
  [✅ OK] BlogPosting schema found (on blog posts)
```

Final verification: Test your URL in [Google Rich Results Test](https://search.google.com/test/rich-results) or [Schema Markup Validator](https://validator.schema.org/).

---

## ⚙️ Configuration Reference

| Option | Type | Required | Description |
|--------|------|----------|-------------|
| `organization.name` | string | **Yes** | Business name |
| `organization.logo` | URL | No | Logo image URL |
| `organization.phone` | string | No | Phone number |
| `organization.email` | string | No | Email address |
| `organization.address` | object | No | Street, city, state, zip, country |
| `organization.social` | array | No | Array of social profile URLs |
| `enableOrganization` | boolean | No | Default `true` |
| `enableLocalBusiness` | boolean | No | Default `true` (uses LocalBusiness if address/phone/email present) |
| `enableWebSite` | boolean | No | Default `true` |
| `enableArticle` | boolean | No | Default `true` (BlogPosting on blog posts) |
| `enableBreadcrumb` | boolean | No | Default `true` |
| `enableAboutSchema` | boolean | No | Default `true` (AboutPage on detected pages) |
| `enableContactSchema` | boolean | No | Default `true` (ContactPage on detected pages) |
| `enableServiceSchema` | boolean | No | Default `true` (Service/ItemList if `services` array provided) |
| `enableTeamSchema` | boolean | No | Default `true` (TeamPage/ItemList if `team` array provided) |
| `blogSlug` | string | No | Blog path (e.g. `/blog/`) — speeds up detection |
| `searchUrl` | string | No | Search URL pattern (default `/search?q=`) |
| `siteUrl` | string | No | Override site URL (default: `window.location.origin`) |
| `language` | string | No | Default `en` |
| `disableOnPaths` | array | No | Paths to skip (default `['/password', '/404']`) |
| `pageTypes` | object | No | Manual page-type overrides (see below) |
| `autoDetectPages` | boolean | No | Default `true` — auto-detect About/Contact/Service/Team pages |
| `services` | array | No | `[{ name, description }]` for Service schema |
| `team` | array | No | `[{ name, jobTitle, description, image, url, sameAs, email, telephone }]` for TeamPage |

### Manual Page Type Overrides (`pageTypes`)

```js
pageTypes: {
  '/our-story/': { schema: 'AboutPage' },
  '/contact-us/': { schema: 'ContactPage' },
  '/services/web-design/': { schema: 'Service', serviceIndex: 0 },
  '/services/seo/': { schema: 'Service', serviceIndex: 1 },
  '/our-team/': { schema: 'TeamPage' }
}
```

### Team Member Fields

```js
team: [
  {
    name: 'Jane Doe',
    jobTitle: 'CEO',
    description: 'Founder & visionary.',
    image: 'https://yoursite.com/jane.jpg',
    url: 'https://yoursite.com/team/jane',
    sameAs: ['https://linkedin.com/in/janedoe'],
    email: 'jane@yoursite.com',
    telephone: '555-000-0001'
  }
]
```

---

## 🛠 Config Builder (No-Code)

Open `instructions.html` in your browser — it includes an **interactive config builder** that generates your exact Footer Code Injection snippet in real time. Fill in your details, click **Copy to Clipboard**, paste into Squarespace. Done.

---

## 🔍 How It Works

1. **Loads config** from `window.SchemaConfig` (merges with defaults)
2. **Detects page type**:
   - Blog post → `BlogPosting` + `BreadcrumbList`
   - Homepage → `Organization/LocalBusiness` + `WebSite` + `BreadcrumbList`
   - About/Team/Mission page (auto or manual) → `AboutPage` / `TeamPage`
   - Contact/Support page → `ContactPage`
   - Service page → `Service` / `ItemList`
3. **Fetches blog data** via Squarespace JSON API (`?format=json-pretty`) with caching
4. **Builds schema objects** (JSON-LD)
5. **Injects `<script type="application/ld+json">` tags** into `<head>` with unique IDs
6. **Overwrites** Squarespace's native `Article` → `BlogPosting`, `WebSite` → enriched version
7. **Re-runs** on Mercury/AJAX navigation, `popstate`, and `Squarespace.afterLoad`

---

## 🖼 Screenshots

| Schema Injected | Console Validator |
|-----------------|-------------------|
| ![Schema Injected](schema-injected.png) | ![Console Validation](console-validation.png) |

---

## 📄 License

MIT License — Free to use, modify, and distribute. Attribution appreciated but not required.

---

## 🙋‍♂️ Author & Support

**Mark Jason Recabo** — Front-end Developer specializing in custom Squarespace & WordPress websites.

- 💼 **LinkedIn:** [https://www.linkedin.com/in/markjason-recabo/](https://www.linkedin.com/in/markjason-recabo/)
- 💌 **Email:** markseoguy@gmail.com
- ☕ **Support this project:** [paypal.me/markpluginsquarespac](https://paypal.me/markpluginsquarespac)

> If this plugin saves you time or helps your clients' SEO, consider a coffee ☕ — it keeps the updates coming!

---

## 📚 Related Plugins by Mark Recabo

- 📋 [Table of Contents for Squarespace](https://github.com/markrecabo/squarespace-table-of-contents) — Auto-generates linked TOC from h2/h3 headings
- 🔄 [Related Posts Slider for Squarespace](https://github.com/markrecabo/squarespace-related-posts-slider) — Touch-enabled slider with category filtering & theme-adaptive colors

---

*Built with ❤️ for the Squarespace community*