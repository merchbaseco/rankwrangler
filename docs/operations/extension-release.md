---
summary: The Chrome extension's fixed identity, its sign-in setup, and the live checks a preview can't cover.
read_when:
  - building, loading or releasing the Chrome extension
  - changing its manifest key, permissions, sign-in or callback
---

# Chrome extension release

```bash
bun run extension:build:chrome
```

Load `apps/extension/dist/` as an unpacked extension. Publishing to the Web Store is a separate step.

- **Never change the manifest key.** It fixes the extension's id, `hfoliiddbbblflnaakfggibiiphalbnc`, and
  Cloudflare and the API both trust that id. The build fails if it changes.
- **Cloudflare must allow this exact redirect** in the API application's Managed OAuth settings:
  `https://hfoliiddbbblflnaakfggibiiphalbnc.chromiumapp.org/oauth/callback`
- **Cloudflare rejects a `chrome-extension://` Origin,** so the build adds a rule that removes that header
  from sign-in requests. It needs the `declarativeNetRequestWithHostAccess` permission.

## Check it live

A preview can't prove permissions or sign-in. In a separate Chrome profile with the built extension:

1. The loaded id matches the one above.
2. Sign in from the popup, and a Product badge loads on Amazon.
3. Wait past the five-minute token life, and several requests at once still work.
4. Restart Chrome, and you are still signed in.
5. Sign out, and requests stop.
6. Refused access, the usage limit and a dropped network each show a clear message and don't retry forever.

Safari signs in differently: see [its guide](../../apps/extension/safari-extension/README.md).
