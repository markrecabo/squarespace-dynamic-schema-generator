(function () {
  'use strict'

  var VERSION = '1.1'

  console.log('[📦 SQS Schema Generator] Plugin loaded v' + VERSION)

  var config = {
    organization: {
      name: '', logo: '', phone: '', email: '',
      address: { street: '', city: '', state: '', zip: '', country: '' },
      social: []
    },
    enableOrganization: true,
    enableLocalBusiness: true,
    enableWebSite: true,
    enableArticle: true,
    enableBreadcrumb: true,
    enableAboutSchema: true,
    enableContactSchema: true,
    enableServiceSchema: true,
    enableTeamSchema: true,
    blogSlug: '',
    searchUrl: '/search?q=',
    siteUrl: '',
    language: 'en',
    disableOnPaths: ['/password', '/404'],
    pageTypes: {},
    autoDetectPages: true,
    services: [],
    team: []
  }

  let siteRoot = ''

  function loadConfig() {
    config = {
      organization: { name: '', logo: '', phone: '', email: '', address: { street: '', city: '', state: '', zip: '', country: '' }, social: [] },
      enableOrganization: true, enableLocalBusiness: true, enableWebSite: true, enableArticle: true,
      enableBreadcrumb: true, enableAboutSchema: true, enableContactSchema: true,
      enableServiceSchema: true, enableTeamSchema: true,
      blogSlug: '', searchUrl: '/search?q=', siteUrl: '', language: 'en',
      disableOnPaths: ['/password', '/404'], pageTypes: {}, autoDetectPages: true,
      services: [], team: []
    }

    if (window.SchemaConfig && typeof window.SchemaConfig === 'object') {
      for (let key in window.SchemaConfig) {
        if (!window.SchemaConfig.hasOwnProperty(key)) continue
        const val = window.SchemaConfig[key]

        if (key === 'organization' && typeof val === 'object') {
          for (let orgKey in val) {
            if (val.hasOwnProperty(orgKey)) {
              if (orgKey === 'address' && typeof val[orgKey] === 'object') {
                for (let addrKey in val[orgKey]) {
                  if (val[orgKey].hasOwnProperty(addrKey)) {
                    config.organization.address[addrKey] = val[orgKey][addrKey]
                  }
                }
              } else {
                config.organization[orgKey] = val[orgKey]
              }
            }
          }
        } else {
          config[key] = val
        }
      }
    }

    if (!config.siteUrl) {
      config.siteUrl = window.location.origin
    }

    siteRoot = config.siteUrl.replace(/\/+$/, '') + '/'

    console.log('[⚙️ SQS Schema Generator] Config loaded. Site:', config.siteUrl)
  }

  loadConfig()

  const SCHEMA_IDS = {
    organization: 'sqs-org-schema',
    website: 'sqs-website-schema',
    blogposting: 'sqs-blogposting-schema',
    breadcrumb: 'sqs-breadcrumb-schema',
    about: 'sqs-about-schema',
    contact: 'sqs-contact-schema',
    service: 'sqs-service-schema',
    team: 'sqs-team-schema'
  }

  const IMAGE_EXTS = /\.(jpg|jpeg|png|gif|webp|avif|svg)$/i

  const KEYWORD_MAP = {
    AboutPage: [/about/i, /our story/i, /who we are/i, /meet the team/i, /our mission/i],
    ContactPage: [/contact/i, /get in touch/i, /support/i, /find us/i, /reach us/i],
    Service: [/service/i, /what we do/i, /offerings/i, /solutions/i, /our expertise/i, /areas of practice/i, /service areas/i, /practices areas/i, /areas we serve/i, /locations/i, /coverage area/i, /our locations/i, /region/i, /our practice/i, /practice areas/i],
    TeamPage: [/team/i, /our people/i, /our staff/i, /meet the team/i, /who we are/i, /attorney/i, /attorneys/i, /lawyer/i, /lawyers/i, /staff/i, /leadership/i, /professionals/i]
  }

  let runGen = 0
  let runTimer = null
  let initialLoadDone = false
  let fetchAbortController = null

  function getFetchSignal() {
    return fetchAbortController ? fetchAbortController.signal : null
  }

  function getPagePath() {
    return window.location.pathname
  }

  function normalizePath(p) {
    return p.replace(/\/+$/, '') || '/'
  }

  function isDisabledPath() {
    const path = getPagePath()
    for (let i = 0; i < config.disableOnPaths.length; i++) {
      if (path.indexOf(config.disableOnPaths[i]) === 0) return true
    }
    return false
  }

  function isHomepage() {
    return document.body.classList.contains('homepage')
  }

  function isBlogPost() {
    if (document.querySelector('#itemPagination')) return true
    if (document.querySelector('.entry') && document.querySelector('.entry-title')) return true
    if (document.querySelector('.blog-item-title') || document.querySelector('.blog-item-wrapper')) return true
    return false
  }

  function extractPostFromDOM() {
    const titleEl = document.querySelector('.entry-title, .blog-item-title, h1')
    if (!titleEl) return null
    return { title: titleEl.textContent.trim() }
  }

  function hasBlogClass() {
    for (let i = 0; i < document.body.classList.length; i++) {
      if (document.body.classList[i].indexOf('collection-type-blog') === 0) return true
    }
    return false
  }

  function isValidImageUrl(url) {
    if (!url || typeof url !== 'string') return false
    const path = url.split('?')[0]
    if (IMAGE_EXTS.test(path)) return true
    const filename = path.split('/').pop() || ''
    return filename.indexOf('.') === -1
  }

  function stripHtml(str) {
    return str.replace(/<[^>]+>/g, '').trim()
  }

  function cleanTitle(str) {
    return str.split(/\s*[|\-–—]\s*/)[0].trim()
  }

  function cacheGet(key) {
    try {
      const item = JSON.parse(localStorage.getItem('sqs-schema-cache-' + key))
      if (item && item.expiry > Date.now()) return item.data
    } catch (e) {}
    return null
  }

  function cacheSet(key, data, ttlMinutes) {
    try {
      const item = { data: data, expiry: Date.now() + (ttlMinutes || 5) * 60 * 1000 }
      localStorage.setItem('sqs-schema-cache-' + key, JSON.stringify(item))
    } catch (e) {}
  }

  function findCurrentPost(data) {
    const currentPath = normalizePath(getPagePath())
    if (!data || !data.items) return null
    for (let i = 0; i < data.items.length; i++) {
      const itemPath = normalizePath(data.items[i].fullUrl)
      if (itemPath === currentPath) return data.items[i]
      if (currentPath.indexOf(itemPath + '-') === 0 || currentPath.indexOf(itemPath + '/') === 0) return data.items[i]
    }
    return null
  }

  async function getBlogPostData(blogBaseUrl) {
    const cacheKey = 'blog-' + blogBaseUrl
    const cached = cacheGet(cacheKey)
    if (cached) return findCurrentPost(cached)

    const base = config.siteUrl.replace(/\/+$/, '')
    const prefix = blogBaseUrl.replace(/^\/?/, '/')
    const apiUrl = base + prefix + '?format=json-pretty'

    try {
      const response = await fetch(apiUrl, { signal: getFetchSignal() })
      if (!response.ok) return null
      const data = await response.json()
      cacheSet(cacheKey, data, 1)
      return findCurrentPost(data)
    } catch (e) {
      return null
    }
  }

  function getBlogBaseUrl() {
    if (config.blogSlug) {
      return config.blogSlug.replace(/^\/?/, '/').replace(/\/?$/, '/')
    }
    const path = getPagePath()
    const parts = path.split('/').filter(Boolean)
    if (parts.length <= 1) return '/' + (parts[0] || '') + '/'
    parts.pop()
    return '/' + parts.join('/') + '/'
  }

  async function findBlogPost() {
    const baseUrl = getBlogBaseUrl()
    if (!baseUrl) return null

    let post = await getBlogPostData(baseUrl)
    if (post) return post

    // Categorized blog: the JSON API lives at the blog root, not at the
    // category subpath. Retry by stripping one more segment.
    const path = getPagePath()
    const parts = path.split('/').filter(Boolean)
    if (parts.length > 2) {
      parts.pop()
      parts.pop()
      const altUrl = '/' + parts.join('/') + '/'
      if (altUrl !== baseUrl) {
        post = await getBlogPostData(altUrl)
        if (post) {
          if (!config.blogSlug) {
            console.warn(
              '[SQS Schema Generator] Auto-detected blog base "' + baseUrl +
              '" returned no matching post. Using "' + altUrl +
              '" instead. Consider setting config.blogSlug to avoid ambiguity.'
            )
          }
          return post
        }
      }
    }

    return null
  }

  async function getPageTitle(path, fetchAttempted) {
    const cacheKey = 'page-' + path
    if (!fetchAttempted) {
      const cached = cacheGet(cacheKey)
      if (cached) return cached
    }

    const url = config.siteUrl.replace(/\/+$/, '') + path + '?format=json-pretty'
    try {
      const response = await fetch(url, { signal: getFetchSignal() })
      if (!response.ok) return null
      const data = await response.json()
      const title = data.title || null
      if (title) cacheSet(cacheKey, title, 30)
      return title
    } catch (e) {
      return null
    }
  }

  function detectPageType(title) {
    if (!title) return null
    const lower = title.toLowerCase()
    for (const type in KEYWORD_MAP) {
      if (KEYWORD_MAP.hasOwnProperty(type)) {
        for (let i = 0; i < KEYWORD_MAP[type].length; i++) {
          if (KEYWORD_MAP[type][i].test(lower)) return type
        }
      }
    }
    return null
  }

  function detectPageTypeFromUrl(path) {
    const segment = path.split('/').filter(Boolean).pop() || ''
    const lower = segment.toLowerCase()
    if (/^(about|about-us|team|mission)$/.test(lower)) return 'AboutPage'
    if (/^(contact|contact-us|support|help)$/.test(lower)) return 'ContactPage'
    if (/^(service|services|locations|areas|regions|coverage|practice-areas)$/.test(lower)) return 'Service'
    if (/^(team|our-team|staff|attorneys|lawyers|leadership|professionals)$/.test(lower)) return 'TeamPage'
    return null
  }

  function urlToName(path) {
    const segment = path.split('/').filter(Boolean).pop() || ''
    return segment.replace(/-/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase() })
  }

  function buildOrganizationSchema() {
    if (!config.enableOrganization) return null
    const org = config.organization
    if (!org.name) return null

    let type = 'Organization'
    const hasLocalData = org.phone || org.email || (org.address && org.address.street)
    if (config.enableLocalBusiness && hasLocalData) {
      type = 'LocalBusiness'
    }

    const schema = {
      '@context': 'https://schema.org',
      '@type': type,
      '@id': siteRoot + '#organization',
      name: org.name,
      url: siteRoot
    }

    if (org.logo) {
      schema.logo = { '@type': 'ImageObject', url: org.logo }
    }

    if (org.social && org.social.length > 0) {
      schema.sameAs = org.social
    }

    if (org.phone || org.email) {
      schema.telephone = org.phone || undefined
      schema.email = org.email || undefined
      schema.contactPoint = {
        '@type': 'ContactPoint',
        contactType: 'customer service'
      }
      if (org.phone) schema.contactPoint.telephone = org.phone
      if (org.email) schema.contactPoint.email = org.email
    }

    if (org.address && org.address.street) {
      const addr = {
        '@type': 'PostalAddress',
        streetAddress: org.address.street,
        addressLocality: org.address.city || undefined,
        addressRegion: org.address.state || undefined,
        postalCode: org.address.zip || undefined,
        addressCountry: org.address.country || undefined
      }
      let hasField = false
      for (const k in addr) {
        if (addr.hasOwnProperty(k) && k !== '@type' && addr[k]) {
          hasField = true
          break
        }
      }
      if (hasField) schema.address = addr
    }

    return schema
  }

  function buildWebSiteSchema() {
    if (!config.enableWebSite) return null
    const name = config.organization.name || cleanTitle(document.title)

    const targetUrl = siteRoot.replace(/\/+$/, '') +
      config.searchUrl.replace(/^\/?/, '/') +
      '{search_term_string}'

    return {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      '@id': siteRoot + '#website',
      name: name,
      url: siteRoot,
      potentialAction: {
        '@type': 'SearchAction',
        target: { '@type': 'EntryPoint', urlTemplate: targetUrl },
        'query-input': 'required name=search_term_string'
      }
    }
  }

  function toISOStringSafe(dateStr) {
    if (!dateStr) return undefined
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return undefined
    return d.toISOString()
  }

  function buildBlogPostingSchema(post) {
    if (!config.enableArticle || !post) return null

    const headline = post.title ? post.title.slice(0, 110) : undefined

    const datePublished = toISOStringSafe(post.publishOn)
    const dateModified = toISOStringSafe(post.updatedOn) || toISOStringSafe(post.publishOn)

    const schema = {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: headline,
      url: siteRoot.replace(/\/+$/, '') + getPagePath(),
      datePublished: datePublished,
      dateModified: dateModified,
      inLanguage: config.language || 'en'
    }

    if (!schema.datePublished) delete schema.datePublished
    if (!schema.dateModified) delete schema.dateModified

    if (post.excerpt) {
      schema.description = stripHtml(post.excerpt)
    }

    if (post.author && post.author.displayName) {
      schema.author = {
        '@type': 'Person',
        name: post.author.displayName
      }
    }

    if (config.enableOrganization && config.organization.name) {
      schema.publisher = { '@id': siteRoot + '#organization' }
    } else {
      schema.publisher = {
        '@type': 'Organization',
        name: config.organization.name || cleanTitle(document.title)
      }
    }

    if (post.assetUrl && isValidImageUrl(post.assetUrl)) {
      schema.image = [post.assetUrl]
    }

    return schema
  }

  function buildBreadcrumbListSchema(postTitle) {
    if (!config.enableBreadcrumb || isHomepage()) return null

    const path = getPagePath()
    const segments = path.split('/').filter(Boolean)
    const items = []
    let accumulated = ''

    items.push({
      '@type': 'ListItem',
      position: 1,
      name: 'Home',
      item: siteRoot
    })

    for (let i = 0; i < segments.length; i++) {
      accumulated += '/' + segments[i]
      let name
      if (i === segments.length - 1 && postTitle) {
        name = postTitle
      } else {
        name = segments[i]
          .replace(/-/g, ' ')
          .replace(/\b\w/g, function (c) { return c.toUpperCase() })
      }

      items.push({
        '@type': 'ListItem',
        position: i + 2,
        name: name,
        item: config.siteUrl.replace(/\/+$/, '') + accumulated
      })
    }

    return {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: items
    }
  }

  function buildAboutPageSchema(title) {
    if (!config.enableAboutSchema) return null

    const schema = {
      '@context': 'https://schema.org',
      '@type': 'AboutPage',
      name: title || urlToName(getPagePath()),
      url: siteRoot.replace(/\/+$/, '') + getPagePath()
    }

    if (config.enableOrganization && config.organization.name) {
      schema.mainEntity = { '@id': siteRoot + '#organization' }
    } else {
      schema.mainEntity = {
        '@type': 'Organization',
        name: config.organization.name || cleanTitle(document.title)
      }
    }

    return schema
  }

  function buildContactPageSchema(title) {
    if (!config.enableContactSchema) return null

    const schema = {
      '@context': 'https://schema.org',
      '@type': 'ContactPage',
      name: title || urlToName(getPagePath()),
      url: siteRoot.replace(/\/+$/, '') + getPagePath()
    }

    if (config.enableOrganization && config.organization.name) {
      schema.mainEntity = { '@id': siteRoot + '#organization' }
    } else {
      schema.mainEntity = {
        '@type': 'Organization',
        name: config.organization.name || cleanTitle(document.title)
      }
    }

    return schema
  }

  function buildProviderRef() {
    if (config.enableOrganization && config.organization.name) {
      return { '@id': siteRoot + '#organization' }
    }
    return {
      '@type': 'Organization',
      name: config.organization.name || cleanTitle(document.title)
    }
  }

  function buildServiceSchema(serviceIndex) {
    if (!config.enableServiceSchema) return null
    if (!config.services || config.services.length === 0) return null

    if (serviceIndex !== undefined && serviceIndex >= 0 && serviceIndex < config.services.length) {
      const svc = config.services[serviceIndex]
      if (!svc || !svc.name) return null
      return {
        '@context': 'https://schema.org',
        '@type': 'Service',
        name: svc.name,
        description: svc.description || undefined,
        provider: buildProviderRef()
      }
    }

    const provider = buildProviderRef()

    const list = []
    for (let i = 0; i < config.services.length; i++) {
      const s = config.services[i]
      if (s && s.name) {
        list.push({
          '@type': 'ListItem',
          position: i + 1,
          item: {
            '@type': 'Service',
            name: s.name,
            description: s.description || undefined,
            provider: provider
          }
        })
      }
    }

    if (list.length === 0) return null

    if (list.length === 1) {
      return {
        '@context': 'https://schema.org',
        '@type': 'Service',
        name: list[0].item.name,
        description: list[0].item.description,
        provider: provider
      }
    }

    return {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      itemListElement: list
    }
  }

  function buildTeamPageSchema() {
    if (!config.enableTeamSchema || !config.team || config.team.length === 0) return null

    const items = []
    for (let i = 0; i < config.team.length; i++) {
      const member = config.team[i]
      if (!member || !member.name) continue
      items.push({
        '@type': 'ListItem',
        position: i + 1,
        item: {
          '@type': 'Person',
          name: member.name,
          jobTitle: member.jobTitle || undefined,
          description: member.description || undefined,
          image: member.image && isValidImageUrl(member.image) ? member.image : undefined,
          url: member.url || undefined,
          sameAs: member.sameAs || undefined,
          email: member.email || undefined,
          telephone: member.telephone || undefined
        }
      })
    }

    if (items.length === 0) return null

    return {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      itemListElement: items
    }
  }

  function getExistingTypes() {
    const types = {}
    const scripts = document.querySelectorAll('script[type="application/ld+json"]')
    const ourIds = {}
    for (const idKey in SCHEMA_IDS) {
      if (SCHEMA_IDS.hasOwnProperty(idKey)) ourIds[SCHEMA_IDS[idKey]] = true
    }

    for (let i = 0; i < scripts.length; i++) {
      if (scripts[i].id && ourIds[scripts[i].id]) continue
      try {
        const content = JSON.parse(scripts[i].textContent)
        if (content['@type']) types[content['@type']] = true
      } catch (e) {}
    }
    return types
  }

  function clearSchemas() {
    for (const id in SCHEMA_IDS) {
      if (SCHEMA_IDS.hasOwnProperty(id)) {
        const el = document.getElementById(SCHEMA_IDS[id])
        if (el) el.parentNode.removeChild(el)
      }
    }
  }

  function findArticleScript() {
    const scripts = document.querySelectorAll('script[type="application/ld+json"]')
    for (let i = 0; i < scripts.length; i++) {
      try {
        const content = JSON.parse(scripts[i].textContent)
        if (content['@type'] === 'Article' && content['@context'] && content['@context'].indexOf('schema.org') !== -1) {
          return scripts[i]
        }
      } catch (e) {}
    }
    return null
  }

  function observeLateArticle(schema, id, key) {
    let observer = null
    observer = new MutationObserver(function (mutations) {
      for (let m = 0; m < mutations.length; m++) {
        for (let n = 0; n < mutations[m].addedNodes.length; n++) {
          const node = mutations[m].addedNodes[n]
          if (node.tagName !== 'SCRIPT' || node.getAttribute('type') !== 'application/ld+json') continue
          try {
            const content = JSON.parse(node.textContent)
            if (content['@type'] === 'Article' && content['@context'] && content['@context'].indexOf('schema.org') !== -1) {
              node.parentNode.removeChild(node)
              console.log('[🗑️ SQS Schema Generator] Removed late-arriving Article script')
              observer.disconnect()
              return
            }
          } catch (e) {}
        }
      }
    })
    observer.observe(document.head, { childList: true })
    setTimeout(function () { observer.disconnect() }, 10000)
  }

  function findWebSiteScript() {
    const scripts = document.querySelectorAll('script[type="application/ld+json"]')
    for (let i = 0; i < scripts.length; i++) {
      if (scripts[i].id === SCHEMA_IDS.website) continue
      try {
        const content = JSON.parse(scripts[i].textContent)
        if (content['@type'] === 'WebSite') return scripts[i]
      } catch (e) {}
    }
    return null
  }

  function injectSchemas(schemaMap) {
    const existing = getExistingTypes()
    const fragment = document.createDocumentFragment()
    let overwroteAny = false

    for (const key in schemaMap) {
      if (!schemaMap.hasOwnProperty(key)) continue
      const schema = schemaMap[key]
      const id = SCHEMA_IDS[key]
      if (!schema || !id) continue

      if (key === 'website') {
        const wsScript = findWebSiteScript()
        if (wsScript) {
          wsScript.id = id
          wsScript.setAttribute('data-sqs-schema', key)
          wsScript.textContent = JSON.stringify(schema)
          overwroteAny = true
          console.log('[🔄 SQS Schema Generator] Overwrote existing WebSite with enriched version')
          continue
        }
      }

      if (key === 'blogposting') {
        const articleScript = findArticleScript()
        if (articleScript) {
          articleScript.id = id
          articleScript.setAttribute('data-sqs-schema', key)
          articleScript.textContent = JSON.stringify(schema)
          overwroteAny = true
          console.log('[🔄 SQS Schema Generator] Overwrote existing Article with BlogPosting')
          continue
        }
        observeLateArticle(schema, id, key)
      }

      if (existing[schema['@type']]) continue

      const script = document.createElement('script')
      script.type = 'application/ld+json'
      script.id = id
      script.setAttribute('data-sqs-schema', key)
      script.textContent = JSON.stringify(schema)
      fragment.appendChild(script)
    }

    if (fragment.childNodes.length > 0) {
      const injected = []
      for (let i = 0; i < fragment.childNodes.length; i++) {
        injected.push(fragment.childNodes[i].getAttribute('data-sqs-schema'))
      }
      document.head.appendChild(fragment)
      console.log('[📥 SQS Schema Generator] Injected schemas:', injected.join(', '))
    } else if (overwroteAny) {
      console.log('[🔄 SQS Schema Generator] All schemas overwritten in place')
    } else {
      console.log('[⏭️ SQS Schema Generator] No schemas to inject')
    }
  }

  function validate() {
    const check = {}
    if (config.enableOrganization) {
      const org = config.organization
      const hasLocal = org.phone || org.email || (org.address && org.address.street)
      if (config.enableLocalBusiness && hasLocal) {
        check.LocalBusiness = true
      } else {
        check.Organization = true
      }
    }
    if (config.enableWebSite) check.WebSite = true
    if (config.enableArticle) check.BlogPosting = true
    if (config.enableAboutSchema) check.AboutPage = true
    if (config.enableContactSchema) check.ContactPage = true
    if (config.enableServiceSchema && config.services && config.services.length > 0) {
      check.Service = true
    }
    if (config.enableTeamSchema && config.team && config.team.length > 0) {
      check.ItemList = true
    }
    if (config.enableBreadcrumb) check.BreadcrumbList = true

    const injected = document.querySelectorAll('script[type="application/ld+json"]')

    console.log('%c[🧪 SQS Schema Generator] Validation', 'font-weight:bold;font-size:14px;')

    for (const type in check) {
      if (!check.hasOwnProperty(type)) continue
      if (!check[type]) {
        console.log('%c  [⏭️ SKIP] ' + type + ' (disabled in config)', 'color:gray;')
        continue
      }
      let found = false
      for (let i = 0; i < injected.length; i++) {
        try {
          const content = JSON.parse(injected[i].textContent)
          if (content['@type'] === type) {
            found = true
            break
          }
        } catch (e) {}
      }
      if (found) {
        console.log('%c  [✅ OK] ' + type + ' schema found', 'color:green;font-weight:bold;')
      } else {
        console.log('%c  [❌ MISS] ' + type + ' schema NOT found', 'color:red;font-weight:bold;')
      }
    }
  }

  function getPageType() {
    const path = getPagePath()
    if (config.pageTypes && config.pageTypes[path]) {
      return config.pageTypes[path].schema
    }
    return null
  }

  function getPageServiceIndex() {
    const path = getPagePath()
    if (config.pageTypes && config.pageTypes[path] && config.pageTypes[path].serviceIndex !== undefined) {
      return config.pageTypes[path].serviceIndex
    }
    return undefined
  }

  async function handleRegularPage() {
    const path = getPagePath()
    let type = getPageType()
    let pageTitle = null
    let titleFetched = false

    if (!type && config.autoDetectPages !== false) {
      pageTitle = await getPageTitle(path, false)
      titleFetched = true
      type = detectPageType(pageTitle)
    }

    if (!type) {
      type = detectPageTypeFromUrl(path)
    }

    if (!type) return null

    if ((type === 'AboutPage' || type === 'ContactPage') && !pageTitle && !titleFetched) {
      pageTitle = await getPageTitle(path, false)
    }

    if (type === 'AboutPage') return { about: buildAboutPageSchema(pageTitle) }
    if (type === 'ContactPage') return { contact: buildContactPageSchema(pageTitle) }
    if (type === 'TeamPage') {
      if (!config.team || config.team.length === 0) {
        console.warn(
          '[SQS Schema Generator] Page detected as TeamPage type but config.team is empty. ' +
          'Add team members to your SchemaConfig or disable enableTeamSchema.'
        )
        return null
      }
      return { team: buildTeamPageSchema() }
    }
    if (type === 'Service') {
      if (!config.services || config.services.length === 0) {
        console.warn(
          '[SQS Schema Generator] Page detected as Service type but config.services is empty. ' +
          'Add services to your SchemaConfig or disable enableServiceSchema.'
        )
        return null
      }
      return { service: buildServiceSchema(getPageServiceIndex()) }
    }

    return null
  }

  async function run() {
    loadConfig()

    if (fetchAbortController) fetchAbortController.abort()
    fetchAbortController = new AbortController()

    if (isDisabledPath()) {
      console.log('[⏭️ SQS Schema Generator] Skipped (disabled path):', getPagePath())
      return
    }

    const myGen = ++runGen

    console.log('[🏃 SQS Schema Generator] Running on:', getPagePath())

    clearSchemas()

    const schemas = {
      organization: buildOrganizationSchema(),
      website: buildWebSiteSchema()
    }

    let post = null
    const isBlog = hasBlogClass()
    const isSinglePost = isBlogPost()
    console.log('[🔍 SQS Schema Generator] Detection — hasBlogClass:', isBlog, 'isBlogPost:', isSinglePost)

    if (isSinglePost) {
      post = await findBlogPost()
      if (runGen !== myGen) return
      if (!post) post = extractPostFromDOM()
      schemas.blogposting = buildBlogPostingSchema(post)
    }
    if (!schemas.blogposting && !isHomepage()) {
      if (runGen !== myGen) return
      const pageSchemas = await handleRegularPage()
      if (pageSchemas) {
        for (const k in pageSchemas) {
          if (pageSchemas.hasOwnProperty(k)) schemas[k] = pageSchemas[k]
        }
      }
    }

    if (runGen !== myGen) return
    schemas.breadcrumb = buildBreadcrumbListSchema(post ? post.title : null)

    injectSchemas(schemas)
  }

  window.SchemaValidator = { validate: validate }

  function scheduleRun() {
    clearTimeout(runTimer)
    runTimer = setTimeout(run, 50)
  }

  function onReady() {
    if (initialLoadDone) return
    initialLoadDone = true
    console.log('[📅 SQS Schema Generator] Initial load — scheduling run')
    scheduleRun()
  }

  if (typeof Squarespace !== 'undefined' && Squarespace.afterLoad) {
    console.log('[🔄 SQS Schema Generator] Squarespace.afterLoad detected')
    Squarespace.afterLoad(function () {
      if (!initialLoadDone) return
      scheduleRun()
    })
  }

  window.addEventListener('mercury:load', function () {
    console.log('[🔄 SQS Schema Generator] mercury:load fired')
    scheduleRun()
  })
  window.addEventListener('popstate', function () {
    console.log('[🔄 SQS Schema Generator] popstate fired')
    scheduleRun()
  })

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onReady)
  } else {
    onReady()
  }

  // Fallback: ensure the plugin runs even if no Squarespace event fires
  setTimeout(function () {
    if (!initialLoadDone) {
      console.log('[⚡ SQS Schema Generator] Fallback — no event detected, running directly')
      onReady()
    }
  }, 2000)
})()
