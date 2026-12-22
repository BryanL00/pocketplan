# NetMonth

[Open NetMonth](https://bryanl00.github.io/NetMonth/) · A free, installable personal budget tracker for Malaysian ringgit and a US stock research calculator.

[Try the interactive preview](https://bryanl00.github.io/NetMonth/#preview) with temporary records. Formerly Pace. The new installation address is https://bryanl00.github.io/NetMonth/. Before removing any older Home Screen icon, export a JSON backup from that app. If the installed NetMonth ledger is empty, use **Settings → Restore backup** in the new app. Check the restored balance and transactions before removing the old icon.

## Install on iPhone

1. Open the [app](https://bryanl00.github.io/NetMonth/) in Safari while online.
2. Tap Share (it may be inside the More menu), then **Add to Home Screen**. Turn on **Open as Web App** if offered and tap **Add**. [Apple's instructions](https://support.apple.com/en-my/guide/iphone/iphea86e5236/ios)
3. Launch NetMonth from the new icon while online once to cache it for offline use. Enter records in that installed app. The Safari tab and the installed app can have separate data.
4. Tap the gear to **Preview with sample data**. Exit preview before adding real records.

## Set up your first month

1. On **Home**, swipe the balance card or tap the date to pick a month. Tap **Income**, enter take-home pay, choose a category and check the date. You can enter several paychecks.
2. Open **Budget → Adjust** to change the plan. For RM 5,000 income the default plan reserves RM 2,500 for needs, caps wants at RM 1,000 and aims to save RM 1,500. Change the percentages to fit bills and commitments. The setting applies to every month.
3. Enter purchases under **Needs** or **Wants**. Use **Custom category** to create more choices. Use **Savings** for money actually set aside. Don't also enter that transfer as an expense. NetMonth records money movements manually and never moves your funds.
4. **Home** shows monthly income minus spending and savings transfers. It does not carry forward bank balances. The allowance for wants is capped at both the unused wants budget and the money left after reserving outstanding needs and the savings shortfall. **Daily pace** divides the allowance for wants by the remaining days, including today, rounded down to the nearest sen. All entries in a month count, including future dates.
5. Search or filter **Activity**, then tap an entry to edit or delete it. The eye hides displayed ledger totals visually. It does not lock the app.
6. Use **Insights** to compare calendar weeks (Monday to Sunday), months or years. Tap a category to highlight it and see its transactions. Only needs and wants count as spending.
7. Under **Budget → Adjust**, drag either slider or enter exact percentages. Sliders reduce the other percentage when needed to stay within 100%. Close without saving to discard changes.

The default adapts the [CFPB 50/30/20 example](https://files.consumerfinance.gov/f/documents/cfpb_building_block_activities_analyzing-budgets_guide.pdf) by assigning ten more percentage points to saving and ten fewer to optional spending.

## Tools

- **Home → Scan receipt** reads a photo, image or pasted text on your device. Check the date (day first), merchant, RM amount and transaction type before saving. Crop to the relevant payment. Multiple amounts, foreign currencies, blurred images and unusual formats can yield errors. There is no bank login, email access or automatic bank feed.
- **Home → Bills** or **Activity → Subscriptions** creates weekly, monthly and annual schedules. Tap a due item and confirm to record the charge once. Short months use the last available day. Pausing or changing a schedule affects its projection across months. Already recorded payments remain in the ledger. Unconfirmed items do not reduce your budget. This is an in-app tracker, without push notifications or payments.
- **Budget → Goals** tracks a starting amount and Savings transactions linked to that goal. Targets can have dates. Progress includes every linked entry, even a future date. Edit a savings record to link or unlink it. Removing a goal leaves the ledger intact.
- **Invest → Portfolio** tracks US holdings in USD using manually entered share counts, average costs, quotes, quote dates and cash dividends. Returns are for open holdings and exclude taxes, fees, realized trades and FX changes. The portfolio does not create budget entries. Update prices manually.
- **Settings → Appearance** switches between automatic, light and dark display. Motion follows the device preference.

## Stock research

**Invest** compares three established US companies in different businesses. This is a static research list. Select a company and change its annual diluted earnings per share (EPS), assumed price-to-earnings ratio (P/E) and discount. Enter a recent quote in USD and the number of ringgit per US dollar to compare prices. Only the stock and exchange-rate links require an internet connection after installation.

The hypothetical entry price in USD per share is EPS × assumed P/E × (1 − discount / 100). The 20× and 15% defaults are illustrative choices, not evidence of fair value. Multiples and discounts apply across the list. EPS and quotes are per stock. Edits to this calculator last until reload. Check newer filings, stock splits, fees, FX spreads, company risks and your time horizon. There is no market feed or automatic trading.

| Company | Fiscal year ended | Diluted EPS (USD) |
| --- | --- | ---: |
| [Microsoft](https://www.microsoft.com/en-us/investor/earnings/fy-2026-q4/press-release-webcast) | June 2026 | 17.95 |
| [Apple](https://www.apple.com/newsroom/pdfs/fy2026q4/FY26_Q4_Consolidated_Financial_Statements.pdf) | September 2026 | 8.98 |
| [Procter & Gamble](https://www.pginvestor.com/news/news-details/2026/PG-Announces-Fourth-Quarter-and-Fiscal-Year-2026-Results/default.aspx) | June 2026 | 6.62 |

Read the SEC's [P/E definition](https://www.investor.gov/introduction-investing/investing-basics/glossary/price-earnings-pe-ratio) and [saving and investing guidance](https://www.investor.gov/build-wealth-over-time-through-saving-and-investing). A few stocks can be very risky. Consider emergency savings, expensive debt and broad diversification before taking investment risk.

## Keep records safe

NetMonth has no account, analytics, cloud database or subscription. It saves records to localStorage on your device. The code is public. The app does not upload your entries. By default records are unencrypted. Scripts served from the same origin may share web storage. Only use a deployment you trust. Do not record payment credentials or bank account numbers.

**Settings → Face ID & app lock** is optional. Create a long, unique recovery passphrase first. The app uses Web Crypto AES-GCM for local encryption and PBKDF2-SHA256 to derive the passphrase wrapping key. Select **Set up Face ID / passkey**, create a compatible platform passkey, then confirm it with your passphrase. This uses the [WebAuthn PRF extension](https://www.w3.org/TR/webauthn-3/#prf-extension). Your [device and passkey provider](https://developer.apple.com/documentation/updates/authenticationservices) determine compatibility and verification method. If passkey support is unavailable, continue using the recovery passphrase. The app locks on reopening, or when returning after a minute in the background. You can lock manually in settings. Keep your passphrase safe. There is no server reset.

**Exported backups are plain text even with the lock enabled.** Use **Settings → Export JSON backup** regularly and save the file privately. Clearing browser data, storage eviction, uninstalling or changing devices can cause loss. **Restore backup** replaces the current ledger, budget, subscriptions, goals and holdings after confirmation. There is no merge or sync. Never put backups in a public repository.

## Git and deployment, step by step

The live site uses [GitHub Pages from a public repository](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). No paid hosting, developer account, API keys or build service are required.

1. Git was initialized on main. The calculation code and tests were committed first, followed by the interface and offline files.
2. The new public repository was added as origin and main was pushed. In **Settings → Pages**, the publishing source is **Deploy from a branch → main → / (root)**.
3. For a new local checkout, run these commands in a terminal with Git and Node.js installed. If you already have the original working copy, open that folder and skip the clone.

```sh
git clone https://github.com/BryanL00/NetMonth.git
cd NetMonth
git pull --ff-only
node test.mjs
npx --yes http-server . -a 127.0.0.1 -p 8080 -c-1
```

4. Open http://localhost:8080/ in your browser. Use a local server because ES modules and service workers require a suitable origin. Stop it with Ctrl+C. There are no runtime npm dependencies.
5. After editing cached files, increment the cache version in sw.js. Test locally, inspect the diff and commit only the intended source files. For example, after updating the interface and styles run the following.

```sh
node test.mjs
git status --short
git diff
git add app.js style.css sw.js
git commit -m "Update the budget interface"
git push origin main
```

6. Check the Pages run in **Actions**. After deployment, open the app online, close all NetMonth tabs and windows and reopen it to activate an updated offline cache. Avoid clearing website data.

Icons from [Lucide](https://lucide.dev/) and DM Sans are bundled locally. See [Lucide license](Lucide-LICENSE.txt) and [DM Sans license](DM-Sans-LICENSE.txt).


Receipt scanning uses locally bundled [Tesseract.js](https://github.com/naptha/tesseract.js), its WebAssembly core and English trained data. See [third-party notices](ocr/NOTICE.txt). Allow the first online load to finish to cache approximately 7 MB of scanner resources.
