# Safari packaging

**Status: documented, not verified.** This repository was built on Linux. The Safari
build output (`apps/extension/.output/safari-mv3`) is produced and its manifest is tested,
but converting, signing and running it needs macOS + Xcode, which were not available.
Treat everything below as the plan to follow and verify, not a record of something that was done.

## Prerequisites

* A Mac with Xcode (recent version) and the command-line tools.
* An Apple Developer Program membership (needed for signing and App Store distribution).
* The web app deployed on HTTPS, and `apps/extension/.env` filled in (see `.env.example`).

## 1. Build the web-extension bundle

```bash
cd apps/extension
pnpm build:safari      # -> .output/safari-mv3
```

## 2. Convert it to an Xcode project

Safari extensions are shipped inside a small macOS app. Apple's converter creates it:

```bash
xcrun safari-web-extension-converter .output/safari-mv3 \
  --project-location ./safari-app \
  --app-name "Job Application Agent" \
  --bundle-identifier com.yourcompany.jobagent \
  --macos-only --no-open
```

Open the generated project in Xcode, choose your Team under *Signing & Capabilities* for
both the app and the extension targets, then build and run.

## 3. Enable it while developing

1. Safari → Settings → Advanced → *Show features for web developers*.
2. Develop → *Allow Unsigned Extensions* (resets each time Safari quits).
3. Safari → Settings → Extensions → enable “Job Application Agent”.
4. Grant website access when prompted. Safari asks per site; our own web app origin and the
   Supabase origin must be allowed for pairing and API calls to work.

## 4. Things to verify (known areas of difference from Chrome)

* `browser.scripting.executeScript` with `allFrames` and `activeTab` from the popup.
* The non-persistent background script / service worker waking for `runtime.sendMessage`.
* `window.postMessage` pairing handoff from the web app to the content script.
* `storage.local` persistence of the session across Safari restarts.
* Per-site permission prompts: whether users must grant the web app origin manually.
* Unsupported APIs: we use only `storage`, `tabs.query`, `scripting`, `runtime.*`. Check
  Apple's compatibility table for each before shipping.

## 5. Distribution

Archive in Xcode → upload to App Store Connect → TestFlight → App Store review. Apple will
review the privacy policy and the data-handling answers; reuse the “what leaves the browser”
section in the root README.

## Out of scope for now

Safari on iOS/iPadOS has a different installation and capability model and is not targeted.

## References

* Apple: Safari Web Extensions — https://developer.apple.com/documentation/safariservices/safari_web_extensions
* Apple: Converting a web extension for Safari — https://developer.apple.com/documentation/safariservices/converting-a-web-extension-for-safari
