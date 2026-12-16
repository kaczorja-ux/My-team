# My Teams: a free live sports page

Live scores load straight from ESPN (and MLB's winter league data for Águilas) each time you open the page. A free GitHub job pulls your RSS headlines every 30 minutes. No Claude and no cost.

## What's in here

- `index.html`: the page
- `sports.js`: your team list and the score code
- `feeds-list.json`: your headline feeds
- `update.mjs`: the script the GitHub job runs
- `.github/workflows/update.yml`: the 30-minute GitHub job

## Setup (about 15 minutes, easiest on a computer)

1. **Make a free GitHub account** at github.com/signup. Pick your username carefully, because it becomes part of your page's address.
2. **Make a repository.** Click the **+** at the top right, then **New repository**. Name it `my-teams`, choose **Public** (free Pages needs public), tick **Add a README file**, and click **Create repository**.
3. **Turn on Pages first.** In the repository, open **Settings**, then **Pages** in the left menu. Under **Build and deployment**, set **Source** to **GitHub Actions**. Nothing else to change there.
4. **Upload four files.** Go back to the **Code** tab, click **Add file**, then **Upload files**. Drag in `index.html`, `sports.js`, `feeds-list.json` and `update.mjs`. Click **Commit changes**.
5. **Add the job.** Click **Add file**, then **Create new file**. In the name box type `.github/workflows/update.yml` (each `/` makes a folder as you type). Paste in everything from the `update.yml` file. Click **Commit changes**, then **Commit changes** again.
6. **Watch it run.** Open the **Actions** tab. If GitHub asks, click the button to enable workflows. You'll see **Update sports page** running; it takes about a minute and finishes with a green check.
7. **Open your page.** The address is `https://YOUR-USERNAME.github.io/my-teams/`. It's also shown under **Settings → Pages** and on the finished run. Bookmark it, or on your phone use **Share → Add to Home Screen**.

To refresh headlines right away: **Actions → Update sports page → Run workflow**.

## Changing things

- **Feeds:** open `feeds-list.json` on GitHub, tap the pencil, edit, and **Commit changes**. The page rebuilds within a minute or two. The bottom of the page lists any feed that isn't loading.
- **Teams:** edit the `TEAMS` list at the top of `sports.js` the same way.

## Good to know

- The page is public to anyone with the link, but it only shows teams and headlines, and it asks search engines not to list it.
- GitHub pauses the 30-minute job if the repository has no changes for 60 days, and emails you. Re-enable it from the **Actions** tab. Live scores keep working while it's paused; only headlines stop updating.
- GitHub sometimes runs the 30-minute job a little late. That's normal.
- Barcelona shows La Liga games. Champions League and Copa del Rey games may not appear.
