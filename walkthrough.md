# Security Summary

**Reviewed Files**: 22
**Issues Resolved**: 8

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Cloud & ADB Backup Exposure | `app/src/main/AndroidManifest.xml` | 16 | Backup extraction was enabled, allowing ADB or cloud backup pulls of local PDFs and Room database files. | High | Fixed | Disabled `allowBackup` and `fullBackupContent`, and added strict `data_extraction_rules.xml` exclusions. |
| Cleartext Network Traffic | `app/src/main/AndroidManifest.xml` | 19 | Network configuration lacked an explicit cleartext HTTP block. | Medium | Fixed | Set `usesCleartextTraffic="false"` and enforced TLS-only system trust anchors via `network_security_config.xml`. |
| Screen Capture & Task Switcher Leak | `app/src/main/java/com/tekkaro/quireleaf/MainActivity.kt` | 22 | Sensitive scanned documents could appear in system screenshots, screen recordings, or recent-apps snapshots. | Medium | Fixed | Enabled `WindowManager.LayoutParams.FLAG_SECURE` on the main activity window. |
| Path Traversal & Unbounded SAF Imports | `app/src/main/java/com/tekkaro/quireleaf/core/storage/ScopedStorageManager.kt`, `SafDocumentHelper.kt` | 27, 20 | Temp prefixes and external content provider display names lacked strict canonical path confinement and stream size caps. | High | Fixed | Added canonical path prefix checks (`filesDir` / `pdfs` / `scans`), strict filename character sanitization, and a 50 MB import limit. |
| Predictable PDF Owner Key & CSPRNG Fallback | `src/utils/pdfEncrypt.ts`, `app/src/main/java/com/tekkaro/quireleaf/pdf/PdfSecurityEngine.kt` | 297, 34 | PDF owner keys were derived from the user password and web encryption included a non-cryptographic fallback. | Medium | Fixed | Replaced owner secret derivation with 32-byte cryptographically random keys (`crypto.getRandomValues` / `SecureRandom`) and removed the non-CSPRNG fallback. |
| Unvalidated LocalStorage Data & Imports | `src/utils/storage.ts`, `src/App.tsx` | 39, 120 | Saved signatures/preferences from `localStorage` and imported files lacked strict schema, MIME/magic-header, and size validation. | Medium | Fixed | Validated signature `data:image/*;base64` headers, enforced preference allowlists, capped uploads at 50 MB, verified `%PDF-` headers, and sanitized export filenames. |
| Unescaped HTML & Inline Handlers | `public/tekkaro-studio.html` | 767 | Portal cards and legal modals interpolated fields directly into `innerHTML` with inline `onclick` handlers. | Medium | Fixed | Added `escapeHtml()`, `safeHttpUrl()`, `safeAssetSrc()`, delegated event listeners, and a `Content-Security-Policy` meta header. |
| Missing Browser CSP & Release Obfuscation | `index.html`, `app/proguard-rules.pro` | 7, 1 | Web entry lacked a Content Security Policy and Android release builds lacked custom ProGuard log stripping and obfuscation rules. | Medium | Fixed | Added strict CSP + `no-referrer` policies in `index.html` and R8 obfuscation/log-stripping rules in `app/proguard-rules.pro`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Dependency Vulnerability Audit | `package.json`, `bun.lock` | `bun audit` verified 290 installed packages with zero known vulnerabilities. |
| Database Queries | `app/src/main/java/com/tekkaro/quireleaf/data/local/db/DocumentDao.kt` | All Room SQL queries use compile-time parameterized bindings. |
| File Sharing Boundary | `app/src/main/res/xml/file_paths.xml`, `ScopedStorageManager.kt` | `FileProvider` limits shared URIs strictly to app-scoped `pdfs/`, `scans/`, and cache paths. |
| No Embedded Secret Keys | `app/build.gradle.kts`, `src/types/quireleaf.ts` | Only Google AdMob Test IDs are present in source; release AdMob IDs load via Gradle properties. |

---

## PoC Verification

### Path Traversal & Oversized Stream Import Prevention

#### Summary
| Field | Value |
|---|---|
| Issue Type | Path Traversal & Unbounded File Copy |
| Impact | High |
| Affected File | `app/src/main/java/com/tekkaro/quireleaf/core/storage/ScopedStorageManager.kt:33`, `SafDocumentHelper.kt:20`, `src/App.tsx:122` |
| Test Scenario | Supplying `../../etc/passwd` as a document title/prefix or uploading a spoofed non-PDF file renamed to `evil.pdf` |

#### How It Was Fixed
Both Android and Web paths sanitize filenames to `[A-Za-z0-9._-]`, reject files exceeding 50 MB or missing `%PDF-` header bytes, and verify canonical paths stay strictly inside app-scoped directories.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `../../etc/passwd` enters `createPdfFile` / `sanitizeDownloadName` | Input enters sanitizer |
| 2 | Regex replaces `/` and strips leading `.` (`______etc_passwd.pdf`), and `requireConfined` checks `canonicalPath.startsWith("$basePath${File.separator}")` | Escaping directories is blocked |
| 3 | Spoofed `evil.pdf` enters `handleImportFiles` and fails `isPdfMagicHeader(buffer)` at `src/App.tsx:154` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Directory traversal sequences and spoofed/oversized imports are neutralized before storage or PDF parsing.

---

### Portal HTML Injection & Unsafe URL Prevention

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unescaped HTML Interpolation |
| Impact | Medium |
| Affected File | `public/tekkaro-studio.html:757` |
| Test Scenario | App entry or hash fragment containing `<img src=x onerror=alert(1)>` or `javascript:alert(1)` in `playStoreUrl` |

#### How It Was Fixed
All rendered strings pass through `escapeHtml()`, URLs must pass `safeHttpUrl()` (`https:` / `http:` only), inline `onclick` attributes were replaced with delegated listeners, and a `Content-Security-Policy` meta tag blocks `<object>` and unauthorized scripts.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Payload enters `renderApps()` or `openLegal()` | Routed through render helpers |
| 2 | `escapeHtml()` converts `<` and `>` to `&lt;` / `&gt;`; `safeHttpUrl()` rejects `javascript:` protocol | Script tags render as plain text; unsafe URLs omitted |
| 3 | Browser enforces `object-src 'none'; base-uri 'self'` CSP | **Handled Safely** |

#### Conclusion
**Fix Verified** - Untrusted HTML payloads and `javascript:` links cannot execute scripts in the portal or legal modals.
