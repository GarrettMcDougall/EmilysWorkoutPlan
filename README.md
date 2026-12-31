# Block Log

A set-by-set workout log for a training block. It runs as a home screen app on an iPhone, works offline, and keeps all data on the phone. There is no account, server or analytics.

## Set up

1. Create a **public** GitHub repo with a neutral name such as `block-log` (free accounts need a public repo for Pages), and push these files.
2. In the repo, open **Settings > Pages**, choose **Deploy from a branch**, then `main` and `/ (root)`. Wait for the address to appear.
3. On the iPhone, open the address in **Safari**, then **Share > Add to Home Screen**. If you do not see Share, tap the **…** button first. If you see **Open as Web App**, leave it on.
4. Open the app **from its icon** and enter a best recent set for each main lift.

Logging is turned off in a normal browser tab, because Safari and the home screen app keep separate storage. To try the app on a computer, add `?preview=1` to the address.

## Each week

5. At the end of each week, tap **Back up everything** and save the file to iCloud Drive. Deleting the icon deletes the data.

The **Badges** tab is worked out from the log, so there is nothing extra to save or back up. The rules are in `js/badges.js` and the drawings in `js/badge-art.js`.

## After the last week

6. Tap **Share block log** and send the file to whoever writes the next block. Upload it to Claude, ask for the next block, and send back the file you get. Then tap **Load a new block** in the app. A new block never needs a code change.

## Updating the app

7. Raise `VERSION` at the top of `sw.js` before every push. Without that, phones keep the old version. The app then shows "Update ready", but never during a workout. Updates do not touch the log.

**Never commit a log or a backup file.** `.gitignore` covers their usual names.

The font is Playfair Display, under the licence in `fonts/LICENSE.txt`.
